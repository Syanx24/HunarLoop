import { randomBytes } from "node:crypto";
import { mkdtempDisposableSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { afterEach, expect, it, vi } from "vitest";
import { GET, POST } from "@/app/api/account/route";
import { GET as wallet } from "@/app/api/account/credits/route";
import { GET as inbox } from "@/app/api/account/support/admin/route";
import { GET as contact } from "@/app/api/account/support/route";
import { changeAccount } from "./local-accounts";

vi.mock("server-only", () => ({}));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it("enforces the hosted boundary across login, session cookies, credits and guest support", async () => {
  const data = mkdtempDisposableSync(join(tmpdir(), "hl-deployment-"));
  const provider = vi.fn();
  try {
    vi.stubGlobal("fetch", provider);
    vi.stubEnv("HUNARLOOP_DATA_DIR", data.path);
    vi.stubEnv("HUNARLOOP_ORIGIN", undefined);
    vi.stubEnv("SARVAM_API_KEY", "");
    const login = { action: "login", email: "test@example.test", password: "offline-fixture" };
    const signup = { ...login, action: "signup", name: "Tester", role: "student",
      goal: "job", skill: "communication", language: "en" };
    const user = await changeAccount(signup);
    const host = "example.test";
    const secret = randomBytes(32).toString("hex");
    const origin = "https://" + host;
    vi.stubEnv("HUNARLOOP_ORIGIN", origin);
    vi.stubEnv("HUNARLOOP_PROXY_SECRET", secret);
    vi.stubEnv("HUNARLOOP_VERIFIED_IDS", user.profile!.accountId!);
    vi.stubEnv("HUNARLOOP_ADMIN_ID", "");
    function request(path = "", cookie = "", command?: object) {
      const body = JSON.stringify(command);
      return new NextRequest("http://127.0.0.1:3000/api/account" + path, {
        method: body ? "POST" : "GET", body, headers: {
          host, origin, cookie, "x-forwarded-proto": "https", "x-hunarloop-proxy": secret,
          "x-hunarloop-client": "192.0.2.10", "content-type": "application/json",
          "content-length": String(Buffer.byteLength(body ?? "")),
        },
      });
    }
    expect((await POST(request("", "", signup))).status).toBe(403);
    const blocked = request("", "", login);
    blocked.headers.set("origin", "https://other.example.test");
    expect((await POST(blocked)).status).toBe(403);
    const session = await POST(request("", "", login));
    expect(session.status).toBe(200);
    const cookie = session.headers.get("set-cookie")!;
    const guest = await contact(request("/support?contact=1"));
    expect(guest.status).toBe(200);
    for (const header of [cookie, guest.headers.get("set-cookie")!]) {
      expect(header).toMatch(/; Secure/i);
      expect(header).toMatch(/; HttpOnly/i);
      expect(header).toMatch(/SameSite=strict/i);
    }
    const auth = cookie.split(";")[0];
    expect(await (await wallet(request("/credits", auth))).json()).toMatchObject({
      wallet: { enabled: false, balance: 20 }, admin: false,
    });
    expect((await inbox(request("/support/admin", auth))).status).toBe(403);
    vi.stubEnv("HUNARLOOP_ADMIN_ID", user.profile!.accountId!);
    expect((await inbox(request("/support/admin", auth))).status).toBe(200);
    vi.stubEnv("HUNARLOOP_VERIFIED_IDS", "");
    expect(await (await GET(request("", auth))).json()).toEqual({ profile: null });
    expect((await inbox(request("/support/admin", auth))).status).toBe(403);
    expect(provider).not.toHaveBeenCalled();
  } finally {
    data.remove();
  }
}, 30_000);
