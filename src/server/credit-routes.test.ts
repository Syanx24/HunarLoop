import { randomUUID } from "node:crypto";
import { existsSync, mkdtempSync, rmdirSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as credits from "@/app/api/account/credits/route";
import * as dashboard from "@/app/api/account/credits/admin/route";
import { changeAccount, creditAccounts, currentProfile } from "./local-accounts";
import { cookieName } from "./local-request";
import { beginDebit, finishDebit, reserveSpend, settleSpend } from "./credits";

vi.mock("server-only", () => ({}));

const host = "127.0.0.1:3137";
const origin = "http://" + host;
const configure = { action: "configure", enabled: true, dailyLimit: 0.75 };
const provider = vi.fn();
let dir: string;
let clock = Date.now();

beforeEach(() => {
  // Give each temporary account store an independent sign-in rate window.
  clock += 60_001;
  vi.spyOn(Date, "now").mockReturnValue(clock);
  dir = mkdtempSync(join(tmpdir(), "hl-credit-http-"));
  vi.stubEnv("HUNARLOOP_DATA_DIR", dir);
  vi.stubEnv("HUNARLOOP_ADMIN_ID", "");
  vi.stubEnv("SARVAM_API_KEY", "offline-only-secret");
  vi.stubGlobal("fetch", provider);
});

afterEach(() => {
  vi.restoreAllMocks();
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
    expect((await call(false, "", { action: "welcome" })).status).toBe(401);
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
    expect(await response.json()).toMatchObject({ id: learner.id, admin: false, wallet: { balance: 20, enabled: false, welcomePending: true } });
    const claims = await Promise.all([1, 2].map(async () => {
      const res = await call(false, learner.token, { action: "welcome" });
      return (await res.json()).showWelcome;
    }));
    expect(claims.sort()).toEqual([false, true]);
    expect((await call(false, learner.token, { action: "welcome", id: owner.id })).status).toBe(422);
    expect(await (await call(false, learner.token)).json()).toMatchObject({
      wallet: { balance: 20, welcomePending: false, history: [{ kind: "signup", delta: 20 }] },
    });
    await changeAccount({ action: "logout" }, owner.token);
    expect((await call(true, owner.token)).status).toBe(403);
  });

  it("grants repeated admin top-ups immediately while accounting for usage and enforcing the global budget", async () => {
    const owner = await register("tester");
    const learner = await register("regular");
    vi.stubEnv("HUNARLOOP_ADMIN_ID", owner.id);
    const first = { amount: 10, requestId: randomUUID() };
    for (const amount of [0, 11, 0.5]) {
      expect((await call(false, owner.token, { ...first, amount })).status).toBe(422);
    }
    expect((await call(false, owner.token, { ...first, id: learner.id })).status).toBe(422);
    const repeated = await Promise.all([call(false, owner.token, first), call(false, owner.token, first)]);
    for (const reply of repeated) {
      expect(await reply.json()).toMatchObject({
        admin: true, wallet: { balance: 30, pending: null, remaining: 10, enabled: false },
      });
    }
    expect((await call(false, owner.token, { ...first, amount: 8 })).status).toBe(400);
    const second = await call(false, owner.token, { amount: 4, requestId: randomUUID() });
    expect(await second.json()).toMatchObject({
      wallet: {
        balance: 34, spendable: 34, pending: null, remaining: 10,
        history: [{ kind: "admin", delta: 4 }, { kind: "admin", delta: 10 }, { kind: "signup" }],
      },
    });
    // Even the same request ID with a forged admin header is a learner request.
    const pending = await call(false, learner.token, first, { "x-admin-id": owner.id, "x-role": "admin" });
    expect(await pending.json()).toMatchObject({ admin: false, wallet: { balance: 20, pending: first } });
    const requestId = randomUUID();
    expect(() => beginDebit(owner.id, requestId, "evaluation")).toThrow(/paused/);
    expect((await call(true, owner.token, configure)).status).toBe(200);
    beginDebit(owner.id, requestId, "evaluation");
    settleSpend(reserveSpend({ feature: "evaluation", userId: owner.id, requestId }, 750_000), 750_000);
    finishDebit(owner.id, requestId);
    expect(() => reserveSpend({ feature: "podcast", userId: owner.id }, 1)).toThrow(/budget/);
    const { report } = await (await call(true, owner.token)).json();
    expect(report.requests).toMatchObject([{ id: learner.id, ...first }]);
    expect(report.users).toContainEqual(expect.objectContaining({
      id: owner.id, balance: 33, consumed: 1, spentToday: 0.75, spentMonth: 0.75, enabled: false,
    }));
    expect(report).toMatchObject({ available: 53, consumed: 1, spentToday: 0.75 });
  });

  it("queues requests until admin review and caps lifetime approvals across retries and logins", async () => {
    const owner = await register("manager");
    const { token, id } = await register("demo");
    vi.stubEnv("HUNARLOOP_ADMIN_ID", owner.id);
    expect(await (await call(true, owner.token)).json()).toMatchObject({
      report: { users: [], requests: [], available: 0, enabled: false },
    });
    expect(existsSync(join(dir, "credits.sqlite"))).toBe(false);
    const order = { requestId: randomUUID(), amount: 7 };
    const repeated = await Promise.all([call(false, token, order), call(false, token, order)]);
    for (const res of repeated) {
      expect(await res.json()).toMatchObject({
        wallet: { balance: 20, remaining: 10, mock: 0, pending: order },
      });
    }
    for (const amount of [0, -1, 1.5, 11]) {
      expect((await call(false, token, { requestId: randomUUID(), amount })).status).toBe(422);
    }
    expect((await call(false, token, { requestId: randomUUID(), amount: 3 })).status).toBe(409);
    const review = { action: "approve", id, requestId: order.requestId };
    expect((await call(true, token, review, { "x-admin-id": owner.id })).status).toBe(403);
    expect((await call(false, token, review)).status).toBe(422);
    expect((await call(true, owner.token, { ...review, id: owner.id })).status).toBe(404);
    expect((await call(true, owner.token, { ...review, amount: 10 })).status).toBe(422);
    expect((await call(true, owner.token, review, { origin: "https://unrelated.test" })).status).toBe(403);
    const pending = await (await call(true, owner.token)).json();
    expect(pending.report).toMatchObject({
      requests: [{ id, ...order }], users: [{ id, balance: 20 }], available: 20,
      accounts: [{ id: owner.id, admin: true }, { id, name: "demo", email: "demo@example.test" }],
    });
    const [request] = pending.report.requests;
    expect(request.expiresAt - request.createdAt).toBe(86_400_000);
    const approvals = await Promise.all([call(true, owner.token, review), call(true, owner.token, review)]);
    for (const res of approvals) {
      expect(await res.json()).toMatchObject({
        report: { requests: [], users: [{ id, balance: 27, pending: null, remaining: 3 }] },
      });
    }
    expect((await call(true, owner.token, { ...review, action: "decline" })).status).toBe(409);
    expect((await call(false, token, { requestId: randomUUID(), amount: 4 })).status).toBe(409);
    const final = await Promise.all([1, 2].map(() => call(false, token, { requestId: randomUUID(), amount: 3 })));
    expect(final.map(res => res.status).sort()).toEqual([200, 409]);
    const { wallet } = await final.find(res => res.ok)!.json();
    expect(wallet.balance).toBe(27);
    const decline = { ...review, action: "decline", requestId: wallet.pending.requestId };
    expect((await call(true, owner.token, decline)).status).toBe(200);
    expect((await call(true, owner.token, decline)).status).toBe(200);
    expect(await (await call(false, token)).json()).toMatchObject({
      wallet: { balance: 27, pending: null, remaining: 3 },
    });
    const requestId = randomUUID();
    expect((await call(false, token, { requestId, amount: 3 })).status).toBe(200);
    const login = await changeAccount({
      action: "login", email: "demo@example.test", password: "fictional test password",
    }, token);
    expect(await (await call(false, login.token!)).json()).toMatchObject({
      wallet: { balance: 27, pending: { requestId, amount: 3 } },
    });
    expect((await call(true, owner.token, { ...review, requestId })).status).toBe(200);
    expect((await call(false, login.token!, { requestId: randomUUID(), amount: 1 })).status).toBe(409);
    expect(await (await call(false, login.token!)).json()).toMatchObject({
      wallet: { remaining: 0, balance: 30, free: 20, mock: 10, pending: null },
    });
  });

  it("recognises both admins, protects them from peer blocks and revokes removed IDs", async () => {
    const owner = await register("owner");
    const peer = await register("peer");
    const learner = await register("learner");
    vi.stubEnv("HUNARLOOP_ADMIN_ID", ` ${owner.id}, ${peer.id} `);
    for (const [viewer, other] of [[owner, peer], [peer, owner]]) {
      expect(currentProfile(viewer.token)?.admin).toBe(true);
      const response = await call(true, viewer.token);
      expect(response.status).toBe(200);
      const { report } = await response.json();
      expect(report.accounts).toEqual(expect.arrayContaining([
        expect.objectContaining({ id: owner.id, admin: true }),
        expect.objectContaining({ id: peer.id, admin: true }),
        expect.objectContaining({ id: learner.id, admin: false }),
      ]));
      expect((await call(true, viewer.token, { action: "block", id: other.id })).status).toBe(403);
    }
    expect((await call(true, learner.token)).status).toBe(403);
    vi.stubEnv("HUNARLOOP_ADMIN_ID", `${owner.id}\r\n${peer.id}`);
    expect(currentProfile(peer.token)?.admin).toBe(true);
    vi.stubEnv("HUNARLOOP_ADMIN_ID", `${owner.id},,${peer.id}0,learner@example.test`);
    expect((await call(true, peer.token)).status).toBe(403);
    expect(currentProfile(peer.token)?.admin).toBeUndefined();
    expect((await call(true, owner.token)).status).toBe(200);
  });

  it("lists every registration privately and blocks sign-in across sessions without deleting progress", async () => {
    const owner = await register("operator");
    const learner = await register("student");
    vi.stubEnv("HUNARLOOP_ADMIN_ID", owner.id);
    const login = { action: "login", email: "student@example.test", password: "fictional test password" };
    const second = await changeAccount(login);
    const block = { action: "block", id: learner.id };
    const unblock = { action: "unblock", id: learner.id };
    const directory = await (await call(true, owner.token)).json();
    expect(directory.report.accounts).toEqual([
      { id: owner.id, name: "operator", email: "operator@example.test", admin: true, blocked: false },
      { id: learner.id, name: "student", email: login.email, admin: false, blocked: false },
    ]);
    expect(directory.report.users).toEqual([]);
    expect(existsSync(join(dir, "credits.sqlite"))).toBe(false);
    expect((await call(true, learner.token, block)).status).toBe(403);
    expect((await call(true, owner.token, { ...block, id: owner.id })).status).toBe(403);
    expect((await call(true, owner.token, { ...block, id: "0".repeat(32) })).status).toBe(404);
    expect((await call(true, owner.token, { ...block, email: login.email })).status).toBe(422);
    expect((await call(true, owner.token, block, { origin: "https://other.test" })).status).toBe(403);
    const activity = { action: "activity", skill: "communication", language: "en", step: 0, result: "pass" };
    const before = await changeAccount(activity, learner.token);
    const requestId = randomUUID();
    const response = await call(false, learner.token, { amount: 5, requestId });
    expect(await response.text()).not.toContain("@example.test");
    const blocked = await (await call(true, owner.token, block)).json();
    expect(blocked.report.accounts[1].blocked).toBe(true);
    expect(currentProfile(learner.token)).toBeNull();
    expect(currentProfile(second.token!)).toBeNull();
    expect(await (await call(false, learner.token)).json()).toEqual({ wallet: null });
    await expect(changeAccount(activity, learner.token)).rejects.toMatchObject({ status: 401 });
    await expect(changeAccount(login)).rejects.toMatchObject({ status: 403 });
    expect((await call(true, owner.token, { action: "approve", id: learner.id, requestId })).status).toBe(409);
    expect((await call(true, owner.token, { action: "judge", id: learner.id })).status).toBe(409);
    expect((await call(true, learner.token, unblock)).status).toBe(403);
    expect((await call(true, owner.token, unblock)).status).toBe(200);
    expect(currentProfile(learner.token)).toBeNull();
    expect(currentProfile(second.token!)).toBeNull();
    const again = await changeAccount(login);
    expect(again.profile).toEqual(before.profile);
    expect(await (await call(false, again.token!)).json()).toMatchObject({
      wallet: { balance: 20, pending: { amount: 5, requestId } },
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
      admin: false, wallet: { balance: 50, judge: 30, enabled: true },
    });
    const requestId = randomUUID();
    beginDebit(judge.id, requestId, "evaluation");
    settleSpend(reserveSpend({ feature: "evaluation", userId: judge.id, requestId }, 300_000), 220_000);
    finishDebit(judge.id, requestId);
    const response = await call(true, owner.token);
    expect(response.headers.get("cache-control")).toContain("no-store");
    const text = await response.text();
    for (const privateData of ["password_hash", "salt", "fictional test password", "offline-only-secret", judge.token, owner.token, requestId])
      expect(text).not.toContain(privateData);
    expect(JSON.parse(text)).toMatchObject({
      configured: true, report: {
        dailyLimit: 0.75, spentToday: 0.22, consumed: 1, available: 49,
        users: [{ id: judge.id, balance: 49, spentToday: 0.22 }],
      },
    });
    const stop = await call(true, owner.token, { ...configure, enabled: false });
    expect(stop.status).toBe(200);
    expect(() => reserveSpend({ userId: owner.id, feature: "podcast" }, 1)).toThrow();
    expect(await (await call(false, judge.token)).json()).toMatchObject({ wallet: { enabled: false } });
  });
});
