import { randomUUID } from "node:crypto";
import { existsSync, mkdtempSync, rmdirSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as credits from "@/app/api/account/credits/route";
import * as dashboard from "@/app/api/account/credits/admin/route";
import { changeAccount, creditAccounts } from "./local-accounts";
import { cookieName } from "./local-request";
import { beginDebit, finishDebit, reserveSpend, settleSpend } from "./credits";

vi.mock("server-only", () => ({}));

const host = "127.0.0.1:3137";
const origin = "http://" + host;
const configure = { action: "configure", enabled: true, dailyLimit: 0.75 };
const provider = vi.fn();
let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "hl-credit-http-"));
  vi.stubEnv("HUNARLOOP_DATA_DIR", dir);
  vi.stubEnv("HUNARLOOP_ADMIN_ID", "");
  vi.stubEnv("SARVAM_API_KEY", "offline-only-secret");
  vi.stubGlobal("fetch", provider);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  for (const name of ["accounts.sqlite", "credits.sqlite"]) {
    const file = join(dir, name);
    if (existsSync(file)) unlinkSync(file);
  }
  rmdirSync(dir);
  expect(provider).not.toHaveBeenCalled();
});

async function register(name: string) {
  const email = name + "@example.test";
  const account = await changeAccount({
    action: "signup", name, email, password: "fictional test password",
    role: "student", goal: "job", skill: "communication", language: "en",
  });
  return { token: account.token!, id: creditAccounts(email)[0] };
}

function call(admin: boolean, token = "", payload?: object, extra: Record<string, string> = {}) {
  const base = origin + "/api/account/credits";
  const body = JSON.stringify(payload);
  const endpoint = admin ? dashboard : credits;
  const method = body ? "POST" : "GET";
  return endpoint[method](new NextRequest(admin ? base + "/admin" : base, {
    method, body,
    headers: {
      host, origin, cookie: cookieName + "=" + token,
      "content-type": "application/json", "content-length": String(Buffer.byteLength(body ?? "")),
      ...extra,
    },
  }));
}

// Real account creation performs scrypt alongside the rest of the offline suite.
describe("LoopCredits HTTP access", { timeout: 30_000 }, () => {
  it("keeps guests on free practice, ignores forged roles and revokes access with the login", async () => {
    expect(await (await call(false)).json()).toEqual({ wallet: null });
    expect((await call(false, "", { requestId: randomUUID(), amount: 1 })).status).toBe(401);
    expect((await call(true)).status).toBe(403);
    const owner = await register("owner");
    const learner = await register("learner");
    expect((await call(true, owner.token)).status).toBe(403);
    vi.stubEnv("HUNARLOOP_ADMIN_ID", owner.id);
    const forged = { "x-admin-id": owner.id, "x-role": "admin" };
    expect((await call(true, learner.token, undefined, forged)).status).toBe(403);
    expect((await call(true, learner.token, configure, forged)).status).toBe(403);
    expect((await call(true, owner.id, configure)).status).toBe(403);
    expect((await call(true, owner.token, configure, { origin: "https://unrelated.test" })).status).toBe(403);
    expect((await call(false, learner.token, {
      amount: 10, requestId: randomUUID(), id: owner.id, admin: true,
    })).status).toBe(422);
    const response = await call(false, learner.token);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(await response.json()).toMatchObject({ id: learner.id, admin: false, wallet: { balance: 6, enabled: false } });
    await changeAccount({ action: "logout" }, owner.token);
    expect((await call(true, owner.token)).status).toBe(403);
  });

  it("enforces the ten-credit lifetime total, even on racing retries and a fresh login", async () => {
    const { token } = await register("demo");
    const order = { requestId: randomUUID(), amount: 7 };
    const repeated = await Promise.all([call(false, token, order), call(false, token, order)]);
    for (const res of repeated) {
      expect(await res.json()).toMatchObject({ wallet: { balance: 13, remaining: 3 } });
    }
    for (const amount of [0, -1, 1.5, 11]) {
      expect((await call(false, token, { requestId: randomUUID(), amount })).status).toBe(422);
    }
    const final = await Promise.all([1, 2].map(() => call(false, token, { requestId: randomUUID(), amount: 3 })));
    expect(final.map(res => res.status).sort()).toEqual([200, 409]);
    const login = await changeAccount({
      action: "login", email: "demo@example.test", password: "fictional test password",
    }, token);
    expect((await call(false, login.token!, { requestId: randomUUID(), amount: 1 })).status).toBe(409);
    expect(await (await call(false, login.token!)).json()).toMatchObject({
      wallet: { remaining: 0, balance: 16, free: 6, mock: 10 },
    });
  });

  it("lets the designated admin grant judges once, audit spend privately and switch paid calls off", async () => {
    const owner = await register("admin");
    const judge = await register("judge");
    vi.stubEnv("HUNARLOOP_ADMIN_ID", owner.id);
    expect((await call(true, owner.token, { ...configure, dailyLimit: 0 })).status).toBe(422);
    expect((await call(true, owner.token, { action: "judge", id: "0".repeat(32) })).status).toBe(404);
    expect((await call(true, owner.token, configure)).status).toBe(200);
    const grant = { action: "judge", id: judge.id };
    await call(true, owner.token, grant);
    await call(true, owner.token, grant);
    expect(await (await call(false, judge.token)).json()).toMatchObject({
      admin: false, wallet: { balance: 36, judge: 30, enabled: true },
    });
    const requestId = randomUUID();
    beginDebit(judge.id, requestId, "evaluation");
    settleSpend(reserveSpend({ feature: "evaluation", userId: judge.id, requestId }, 300_000), 220_000);
    finishDebit(judge.id, requestId);
    const response = await call(true, owner.token);
    expect(response.headers.get("cache-control")).toContain("no-store");
    const text = await response.text();
    for (const privateData of ["@example.test", "offline-only-secret", judge.token, owner.token, requestId])
      expect(text).not.toContain(privateData);
    expect(JSON.parse(text)).toMatchObject({
      configured: true, report: {
        dailyLimit: 0.75, spentToday: 0.22, consumed: 1, available: 41,
        users: [{ id: owner.id, balance: 6 }, { id: judge.id, balance: 35, spentToday: 0.22 }],
      },
    });
    const stop = await call(true, owner.token, { ...configure, enabled: false });
    expect(stop.status).toBe(200);
    expect(() => reserveSpend({ userId: owner.id, feature: "podcast" }, 1)).toThrow();
    expect(await (await call(false, judge.token)).json()).toMatchObject({ wallet: { enabled: false } });
  });
});
