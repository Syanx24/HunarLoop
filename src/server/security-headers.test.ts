import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import nextConfig from "../../next.config";
import { config, proxy } from "../proxy";

const local = "127.0.0.1:3000";
function page(headers: Record<string, string> = {}) {
  return proxy(new NextRequest("http://" + local + "/learn", {
    headers: { host: local, ...headers },
  }));
}

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("HUNARLOOP_ORIGIN", undefined);
  vi.stubEnv("HUNARLOOP_PROXY_SECRET", undefined);
  vi.stubEnv("HUNARLOOP_VERIFIED_IDS", undefined);
});
afterEach(() => { vi.unstubAllEnvs(); });

it("checks pages including prefetches without changing API or asset requests", () => {
  const matches = (url: string) =>
    unstable_doesMiddlewareMatch({ config, nextConfig, url, headers: { purpose: "prefetch" } });
  for (const path of ["/", "/login", "/signup", "/learn", "/practice", "/admin"]) {
    expect(matches(path), path).toBe(true);
  }
  for (const path of ["/api/account", "/api/account/credits/admin", "/api/practice",
    "/_next/static/app.js", "/_next/image", "/ride.svg", "/episodes/example.mp3"]) {
    expect(matches(path), path).toBe(false);
  }
});

it("uses a fresh CSP nonce for Next's renderer and the matching browser response", () => {
  const { headers } = page({ "x-nonce": "ignored", "content-security-policy": "default-src *" });
  const csp = headers.get("content-security-policy");
  const nonce = headers.get("x-middleware-request-x-nonce");
  expect(nonce).toMatch(/^[A-Za-z0-9+/]{24}$/);
  expect(headers.get("x-middleware-request-content-security-policy")).toBe(csp);
  expect(csp).toContain(`script-src 'self' 'nonce-${nonce}' 'strict-dynamic';`);
  expect(csp).toContain(`style-src 'self' 'nonce-${nonce}';`);
  expect(csp).toContain("style-src-attr 'unsafe-inline'");
  expect(csp).toContain("media-src 'self' blob:");
  expect(csp).toContain("connect-src 'self';");
  expect(csp).toContain("frame-ancestors 'none'");
  expect(csp).not.toMatch(/unsafe-eval|upgrade-insecure-requests/);
  expect(headers.has("strict-transport-security")).toBe(false);
  expect(headers.get("cache-control")).toContain("no-store");
  expect(page().headers.get("content-security-policy")).not.toBe(csp);
});

it("only relaxes the script and socket policy for local development", () => {
  vi.stubEnv("NODE_ENV", "development");
  const csp = page().headers.get("content-security-policy");
  expect(csp).toContain("'unsafe-eval'");
  expect(csp).toContain("connect-src 'self' ws://" + local);
  expect(page({ host: "untrusted.example" }).status).toBe(403);
});

it("authenticates hosted pages and strips private proxy headers before rendering", () => {
  const host = "learn.example";
  const client = "192.0.2.45";
  const secret = "ab".repeat(32);
  vi.stubEnv("HUNARLOOP_ORIGIN", "https://" + host);
  vi.stubEnv("HUNARLOOP_PROXY_SECRET", secret);
  const edge = { host, "x-forwarded-proto": "https", "x-hunarloop-client": client };
  expect(page(edge).status).toBe(403);
  const { headers } = page({ ...edge, "x-hunarloop-proxy": secret, "x-forwarded-for": client });
  expect(headers.get("strict-transport-security")).toBe("max-age=31536000");
  expect(headers.get("content-security-policy")).toContain("upgrade-insecure-requests");
  const values = JSON.stringify([...headers]);
  expect(values).not.toContain(secret);
  expect(values).not.toContain(client);
});

it("protects all paths while retaining practice and profile permissions", async () => {
  const [all] = await nextConfig.headers!();
  expect(all.source).toBe("/:path*");
  const headers = new Headers(all.headers.map(({ key, value }) => [key, value] as [string, string]));
  expect(headers.get("permissions-policy")).toContain("microphone=(self)");
  expect(headers.get("permissions-policy")).toContain("clipboard-write=(self)");
  expect(headers.get("x-content-type-options")).toBe("nosniff");
  expect(headers.get("x-frame-options")).toBe("DENY");
  expect(headers.get("referrer-policy")).toBe("same-origin");
  expect(headers.has("strict-transport-security")).toBe(false);
});
