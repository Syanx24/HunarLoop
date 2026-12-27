import { randomBytes } from "node:crypto";
import { NextRequest } from "next/server";
import { afterEach, expect, it, vi } from "vitest";
import { guard, readForm, readJson, secureCookie } from "./local-request";
import { sameOrigin, trustedHost } from "./origin";

vi.mock("server-only", () => ({}));

const host = "learn.example.test";
const origin = "https://" + host;
const key = randomBytes(32).toString("hex");
function deployment() {
  vi.stubEnv("HUNARLOOP_ORIGIN", origin);
  vi.stubEnv("HUNARLOOP_PROXY_SECRET", key);
}
function request(extra: Record<string, string> = {}, method = "POST") {
  return new NextRequest("http://127.0.0.1:3000/api/account", {
    method,
    headers: {
      host, origin, "x-forwarded-proto": "https", "x-forwarded-host": host,
      "x-hunarloop-client": "192.0.2.1", "x-hunarloop-proxy": key, ...extra,
    },
  });
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

it("keeps a loopback default and fails closed on partial or invalid configuration", () => {
  const local = new NextRequest("http://localhost:3000/api/account", {
    headers: { host: "localhost:3000" },
  });
  expect(sameOrigin(local)).toBe(true);
  expect(secureCookie(local)).toBe(false);
  expect(trustedHost(request())).toBe(false);
  local.headers.set("x-forwarded-for", "192.0.2.3");
  expect(trustedHost(local)).toBe(false);
  local.headers.delete("x-forwarded-for");
  vi.stubEnv("HUNARLOOP_PROXY_SECRET", key);
  expect(trustedHost(local)).toBe(false);
  for (const value of ["", "invalid", "http://" + host, origin + "/path", origin + "?x", origin + "#x"]) {
    vi.stubEnv("HUNARLOOP_ORIGIN", value);
    expect(trustedHost(local)).toBe(false);
    expect(trustedHost(request())).toBe(false);
  }
  vi.stubEnv("HUNARLOOP_ORIGIN", origin);
  vi.stubEnv("HUNARLOOP_PROXY_SECRET", "");
  expect(trustedHost(request())).toBe(false);
});

it("requires a fixed origin, authenticated edge and HTTPS even with an HTTP upstream", () => {
  deployment();
  const valid = request();
  expect(sameOrigin(valid)).toBe(true);
  expect(secureCookie(valid)).toBe(true);
  for (const [name, value] of Object.entries({
    host: "other.example.test", origin: "null", "sec-fetch-site": "same-site",
    "x-forwarded-host": "other.example.test", "x-forwarded-proto": "http",
    "x-hunarloop-proxy": randomBytes(32).toString("hex"), "x-hunarloop-client": "not-an-ip",
    forwarded: "proto=https",
  })) expect(guard(request({ [name]: value }), "account")?.status).toBe(403);

  for (const field of ["host", "origin", "x-hunarloop-proxy", "x-hunarloop-client", "x-forwarded-proto"]) {
    const missing = request();
    missing.headers.delete(field);
    expect(sameOrigin(missing)).toBe(false);
  }
  const get = request({}, "GET");
  get.headers.delete("origin");
  expect(sameOrigin(get)).toBe(true);
  get.headers.set("sec-fetch-site", "cross-site");
  expect(sameOrigin(get)).toBe(false);
});

it("limits auth, support and metered requests separately without trusting a forwarded IP list", () => {
  deployment();
  vi.useFakeTimers({ toFake: ["Date"] });
  for (const group of ["auth", "support", "contact", "podcast", "voice", "evaluation"] as const) {
    const req = request();
    expect(guard(req, group)).toBeNull();
    for (let i = 0; i < 99; i++) {
      req.headers.set("x-forwarded-for", "192.0.2." + i);
      if (guard(req, group)) break;
    }
    expect(guard(req, group)?.status).toBe(429);
    expect(guard(request({ "x-hunarloop-client": "2001:db8::1" }), group)).toBeNull();
    vi.advanceTimersByTime(60_001);
    expect(guard(req, group)).toBeNull();
  }
});

it("checks actual request bytes and rejects compressed payloads and duplicate form fields", async () => {
  const body = JSON.stringify({ text: "বাংলা" });
  const size = Buffer.byteLength(body);
  const json = (n: number) => new NextRequest(origin, {
    method: "POST", headers: { "content-length": String(n) }, body,
  });
  await expect(readJson(json(size), size)).resolves.toEqual({ text: "বাংলা" });
  await expect(readJson(json(size), size - 1)).rejects.toThrow();
  await expect(readJson(json(size - 1), 512)).rejects.toThrow();
  await expect(readJson(json(size + 1), 512)).rejects.toThrow();
  const encoded = json(size);
  encoded.headers.set("content-encoding", "gzip");
  await expect(readJson(encoded, 512)).rejects.toThrow();
  const fields = new FormData();
  fields.append("language", "en");
  fields.append("language", "ta");
  const form = new NextRequest(origin, { method: "POST", body: fields });
  form.headers.set("content-length", String((await form.clone().arrayBuffer()).byteLength));
  await expect(readForm(form, 8192)).rejects.toThrow("Duplicate");
});
