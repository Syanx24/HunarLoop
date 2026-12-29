import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { request } from "./sarvam";
import { withSpend } from "./meter";
import { testDatabase } from "./test-database";
import { voiceTransaction } from "./pg-credits";
import {
  beginDebit, chargeVoiceQuestion, claimWelcome, configureCredits, creditReport, finishDebit,
  lastInterview, provisionJudge, recordSavings, requestTopUp, requireDebit, reserveSpend,
  reverseDebit, reviewTopUp, settleSpend, spendBlockReason, spendEnabled, wallet,
} from "./credit-store";

vi.mock("server-only", () => ({}));
vi.mock("./postgres", () => ({
  cloudEnabled: () => true,
  transaction: (...args: Parameters<typeof store.transaction>) => store.transaction(...args),
}));

const learner = "a".repeat(32);
const other = "b".repeat(32);
const admin = "c".repeat(32);
const podcast = { userId: learner, feature: "podcast" } as const;
let store: Awaited<ReturnType<typeof testDatabase>>;

beforeAll(async () => {
  store = await testDatabase();
  vi.stubEnv("HUNARLOOP_ADMIN_ID", admin);
}, 90_000);

beforeEach(async () => {
  await store.transaction(async db => {
    await db.query("truncate auth.users, spend, savings cascade");
    await db.query("update settings set enabled=false,cap_micros=0");
  });
  for (const id of [learner, other, admin]) await store.seedAccount(id);
});

afterAll(async () => {
  vi.unstubAllEnvs();
  await store?.close();
});

describe("Postgres LoopCredits", { timeout: 30_000 }, () => {
  it("activates wallets only for learner actions and deduplicates claims and judge grants", async () => {
    await provisionJudge(learner);
    await provisionJudge(learner);
    expect((await creditReport([learner, admin])).users).toEqual([]);
    expect(await wallet(learner)).toMatchObject({
      balance: 50, free: 20, judge: 30, remaining: 10, enabled: false, welcomePending: true, pending: null,
    });
    expect((await Promise.all([claimWelcome(learner), claimWelcome(learner)])).sort()).toEqual([false, true]);
    expect((await wallet(learner)).welcomePending).toBe(false);
    expect((await creditReport([learner, learner])).available).toBe(50);
  });

  it("combines admin spending and claims once per account without mixing wallets or learner costs", async () => {
    vi.stubEnv("HUNARLOOP_ADMIN_ID", `${admin}, ${other},${admin}`);
    try {
      await configureCredits(true, 1);
      await reserveSpend({ ...podcast, userId: admin }, 100_000);
      await reserveSpend({ ...podcast, userId: other }, 200_000);
      await reserveSpend(podcast, 400_000);
      const ids = [other, learner, admin, admin];
      expect(await creditReport(ids)).toMatchObject({ users: [], spentToday: 0.7, adminUsage: { spentToday: 0.3 } });
      await requestTopUp(admin, 2, randomUUID());
      await requestTopUp(other, 5, randomUUID());
      const report = await creditReport(ids);
      expect(report.adminUsage).toMatchObject({ claimed: 7, spentToday: 0.3, spentMonth: 0.3 });
      expect(report.adminUsage?.features.find(f => f.feature === "podcast")?.spentToday).toBe(0.3);
      expect(report.users.map(u => [u.id, u.balance, u.spentToday])).toEqual([[other, 25, 0.2], [admin, 22, 0.1]]);
    } finally {
      vi.stubEnv("HUNARLOOP_ADMIN_ID", admin);
    }
  });

  it("enforces account-scoped top-up idempotency, review authority, expiry and lifetime allowance", async () => {
    const request = randomUUID();
    const first = await requestTopUp(learner, 6, request);
    expect(first.balance).toBe(20);
    expect(first.pending).toMatchObject({ amount: 6, requestId: request });
    expect(first.pending!.expiresAt - first.pending!.createdAt).toBe(86_400_000);
    expect((await requestTopUp(learner, 6, request)).pending).toEqual(first.pending);
    await expect(requestTopUp(learner, 4, request)).rejects.toMatchObject({ code: "invalid" });
    await expect(requestTopUp(learner, 3, randomUUID())).rejects.toMatchObject({ code: "pending" });
    await expect(reviewTopUp(learner, request, "approve", other)).rejects.toMatchObject({ status: 403 });
    await reviewTopUp(learner, request, "approve", admin);
    await reviewTopUp(learner, request.toUpperCase(), "approve", admin);
    await expect(requestTopUp(learner, 5, randomUUID())).rejects.toMatchObject({ code: "limit" });
    const pending = randomUUID();
    await requestTopUp(learner, 4, pending);
    expect((await creditReport([learner])).requests).toMatchObject([{ id: learner, amount: 4 }]);
    await store.transaction(async db => {
      await db.query("update topups set created_at=now()-interval '2 days',expires_at=now()-interval '1 day' where status='pending'");
    });
    await expect(reviewTopUp(learner, pending, "approve", admin)).rejects.toMatchObject({ code: "inactive" });
    expect(await requestTopUp(learner, 4, pending)).toMatchObject({ pending: null, balance: 26, remaining: 4 });
    await requestTopUp(learner, 4, randomUUID());
    expect(await requestTopUp(admin, 10, request)).toMatchObject({ balance: 30, pending: null, remaining: 10 });
    expect((await requestTopUp(admin, 10, request.toUpperCase())).balance).toBe(30);
    await requestTopUp(admin, 10, randomUUID());
    expect((await creditReport([admin])).adminUsage?.claimed).toBe(20);
  });

  it("charges each successful answer once and releases remaining capacity on a failed call", async () => {
    await configureCredits(true, 1);
    const key = randomUUID();
    await beginDebit(learner, key, "voice");
    await expect(beginDebit(learner, key, "voice")).rejects.toMatchObject({ code: "duplicate" });
    await expect(requireDebit(other, key, "voice")).rejects.toMatchObject({ code: "inactive" });
    await requireDebit(learner, key, "voice");
    await expect(chargeVoiceQuestion(learner, key, 2)).rejects.toMatchObject({ code: "inactive" });
    await Promise.all([chargeVoiceQuestion(learner, key, 1), chargeVoiceQuestion(learner, key, 1)]);
    expect(await wallet(learner)).toMatchObject({ balance: 19, consumed: 1, spendable: 17 });
    await reverseDebit(learner, key);
    expect(await wallet(learner)).toMatchObject({ balance: 19, consumed: 1, spendable: 19 });
    await expect(chargeVoiceQuestion(learner, key, 2)).rejects.toMatchObject({ code: "inactive" });
    expect((await wallet(learner)).history[0]).toMatchObject({ balance: 19, delta: -1, kind: "voice", question: 1 });
  });

  it("rolls back invalid final scores and persists one interview result per completed call", async () => {
    await configureCredits(true, 1);
    const track = "dsa:cpp";
    for (const attempts of [1, 2]) {
      const key = randomUUID();
      await beginDebit(learner, key, "interview");
      for (let n = 1; n < 6; n++) await chargeVoiceQuestion(learner, key, n, { track });
      await expect(chargeVoiceQuestion(learner, key, 6, { track })).rejects.toMatchObject({ code: "invalid" });
      const score = 70 + attempts;
      await chargeVoiceQuestion(learner, key, 6, { track, score });
      await chargeVoiceQuestion(learner, key, 6, { track, score });
      expect(await lastInterview(learner, track)).toEqual({ attempts, score });
    }
    expect((await wallet(learner)).consumed).toBe(12);
  });

  it("keeps earned interview answers sequential, free and metered even with an empty wallet", async () => {
    const requestId = randomUUID();
    const context = { userId: learner, requestId, feature: "interview" } as const;
    const track = "sales:bn";
    const start = () => voiceTransaction(learner, requestId, (_, debit) => debit.begin("interview", true));
    await expect(start()).rejects.toMatchObject({ code: "disabled" });
    await configureCredits(true, 0.01);
    await expect(voiceTransaction(learner, requestId, (_, debit) => debit.begin("voice", true)))
      .rejects.toMatchObject({ code: "invalid" });
    for (let i = 0; i < 20; i++) {
      const id = randomUUID();
      await beginDebit(learner, id, "evaluation");
      await finishDebit(learner, id);
    }
    const before = await wallet(learner);
    expect(before.balance).toBe(0);
    await expect(beginDebit(learner, requestId, "interview")).rejects.toMatchObject({ code: "insufficient" });
    await start();
    await expect(start()).rejects.toMatchObject({ code: "duplicate" });
    const answer = (n: number, score?: number) =>
      voiceTransaction(learner, requestId, (_, debit) => debit.charge(n, { track, score }));
    await expect(answer(2)).rejects.toMatchObject({ code: "inactive" });
    await settleSpend(await reserveSpend(context, 9_000));
    await expect(reserveSpend(context, 1_001)).rejects.toMatchObject({ code: "budget" });
    await Promise.all([answer(1), answer(1)]);
    for (let n = 2; n <= 5; n++) await answer(n);
    await expect(answer(6)).rejects.toMatchObject({ code: "invalid" });
    await answer(6, 84);
    await answer(6, 56);
    expect(await lastInterview(learner, track)).toEqual({ attempts: 1, score: 84 });
    expect(await wallet(learner)).toEqual(before);
    expect((await creditReport([learner])).features.find(f => f.feature === "interview")?.spentToday).toBe(0.009);
  });

  it("isolates earned price by account and attempt while paid interviews reserve normally", async () => {
    await configureCredits(true, 1);
    const key = randomUUID();
    const track = "aiml:python";
    await voiceTransaction(learner, key, (_, debit) => debit.begin("interview", true));
    await beginDebit(learner, randomUUID(), "interview");
    await beginDebit(other, key, "interview");
    await chargeVoiceQuestion(learner, key, 1, { track });
    await chargeVoiceQuestion(other, key, 1, { track });
    expect(await wallet(learner)).toMatchObject({ balance: 20, spendable: 14, consumed: 0 });
    expect(await wallet(other)).toMatchObject({ balance: 19, spendable: 14, consumed: 1 });
    await reverseDebit(learner, key);
    await expect(chargeVoiceQuestion(learner, key, 2, { track })).rejects.toMatchObject({ code: "inactive" });
    expect((await wallet(learner)).history.map(e => e.kind)).toEqual(["signup"]);
  });

  it("separates dictation and translation from debit-backed costs under the same budget", async () => {
    const dictate = { userId: admin, feature: "dictate" } as const;
    const translation = { userId: admin, feature: "translation" } as const;
    await expect(reserveSpend(dictate, 1)).rejects.toMatchObject({ code: "disabled" });
    await configureCredits(true, 1);
    for (const service of [dictate, translation]) {
      await expect(reserveSpend({ ...service, requestId: randomUUID() }, 1)).rejects.toMatchObject({ code: "invalid" });
    }
    await settleSpend(await reserveSpend(dictate, 300_000), 100_000);
    await reserveSpend(translation, 200_000);
    await reserveSpend({ ...translation, userId: learner }, 300_000);
    await expect(reserveSpend(dictate, 400_001)).rejects.toMatchObject({ code: "budget" });
    expect(await creditReport([admin, learner])).toMatchObject({ users: [], available: 0, consumed: 0 });
    for (const feature of ["voice", "evaluation"] as const) {
      const requestId = feature === "voice" ? "dictate:legacy" : "translation:legacy";
      await beginDebit(admin, requestId, feature);
      await reserveSpend({ userId: admin, requestId, feature }, 50_000);
      await reverseDebit(admin, requestId);
    }
    const report = await creditReport([admin, learner]);
    expect(report).toMatchObject({ spentToday: 0.7, spentMonth: 0.7, adminUsage: { spentToday: 0.4 } });
    expect(report.features.map(row => row.spentToday)).toEqual([0.05, 0.05, 0, 0, 0.1, 0.5]);
    expect(report.adminUsage?.features.map(row => row.spentMonth)).toEqual([0.05, 0.05, 0, 0, 0.1, 0.2]);
  });

  it.each([["dictate", 6], ["translation", 30]] as const)(
    "counts concurrent and settled %s reservations per account until the next India day", async (feature, limit) => {
      const context = { userId: learner, feature };
      await configureCredits(true, 1);
      await settleSpend(await reserveSpend(context, 1));
      const results = await Promise.allSettled(Array.from({ length: limit }, () => reserveSpend(context, 1)));
      expect(results.filter(r => r.status === "fulfilled")).toHaveLength(limit - 1);
      expect(results.find(r => r.status === "rejected")).toMatchObject({ reason: { status: 429, code: "attempts" } });
      await reserveSpend({ ...context, userId: other }, 1);
      await reserveSpend({ ...context, feature: feature === "dictate" ? "translation" : "dictate" }, 1);
      expect(await creditReport([learner])).toMatchObject({ users: [], spentToday: (limit + 2) / 1_000_000 });
      await store.transaction(async db => { await db.query("update spend set day=day-1"); });
      await reserveSpend(context, 1);
      expect((await creditReport([learner])).spentToday).toBe(0.000001);
    },
  );

  it("counts in-flight reservations across accounts, preserves settled costs on refunds and respects the emergency stop", async () => {
    await expect(reserveSpend(podcast, 1)).rejects.toMatchObject({ code: "disabled" });
    await configureCredits(true, 0.25);
    const calls = await Promise.allSettled([learner, other].map(userId => reserveSpend({ ...podcast, userId }, 250_000)));
    expect(calls.filter(c => c.status === "fulfilled")).toHaveLength(1);
    expect(await spendBlockReason(1, learner)).toBe("budget");
    for (const call of calls) if (call.status === "fulfilled") {
      await settleSpend(call.value, 120_000);
      await settleSpend(call.value, 0);
    }
    expect(await spendEnabled(learner)).toBe(true);
    const key = randomUUID();
    await beginDebit(admin, key, "evaluation");
    const spend = await reserveSpend({ userId: admin, requestId: key, feature: "evaluation" }, 130_000);
    await settleSpend(spend);
    await reverseDebit(admin, key);
    await reverseDebit(admin, key);
    await recordSavings(90_000);
    await recordSavings(10_000);
    const report = await creditReport([learner, other, admin]);
    expect(report).toMatchObject({
      spentToday: 0.25, spentMonth: 0.25, consumed: 0, available: 20, dailyLimit: 0.25,
      savingsToday: 0.1, savingsMonth: 0.1, cacheHits: 2, adminUsage: { spentToday: 0.13, claimed: 0 },
    });
    expect(report.features.map(f => f.spentToday)).toEqual([0, 0.13, 0.12, 0, 0, 0]);
    expect((await wallet(admin)).history.map(e => e.kind)).toEqual(["refund", "evaluation", "signup"]);
    await configureCredits(false, 10);
    expect(await spendBlockReason(1, admin)).toBe("paused");
    await expect(reserveSpend(podcast, 1)).rejects.toMatchObject({ code: "disabled" });
  });

  it("allows one evaluation replay and returns an expired hold only once", async () => {
    await configureCredits(true, 1);
    const requestId = randomUUID();
    const context = { feature: "evaluation", userId: learner, requestId } as const;
    await beginDebit(learner, requestId, "evaluation");
    await reserveSpend(context, 100);
    await finishDebit(learner, requestId);
    await reserveSpend(context, 100);
    await expect(reserveSpend(context, 100)).rejects.toMatchObject({ code: "inactive" });
    await beginDebit(learner, randomUUID(), "evaluation");
    await store.transaction(async db => {
      await db.query("update debits set expires_at=now()-interval '1 minute'");
    });
    expect((await wallet(learner)).balance).toBe(19);
    expect((await wallet(learner)).balance).toBe(19);
  });

  it("reserves and settles a quote on the cloud path before returning a provider result", async () => {
    const key = randomUUID();
    const context = { userId: learner, feature: "evaluation", requestId: key } as const;
    const chat = () => withSpend(context, () => request("/v2/chat/completions", {
      model: "sarvam-105b-conversations", max_tokens: 400,
    }, z.unknown()));
    const send = vi.fn(async () => {
      expect((await creditReport([learner])).spentToday).toBeGreaterThan(0.01);
      return Response.json({ usage: { prompt_tokens: 80, completion_tokens: 20 } });
    });
    vi.stubGlobal("fetch", send);
    vi.stubEnv("SARVAM_API_KEY", "mock-only");
    try {
      await configureCredits(true, 1);
      await expect(chat()).rejects.toMatchObject({ code: "inactive" });
      expect(send).not.toHaveBeenCalled();
      await beginDebit(learner, key, "evaluation");
      await chat();
      expect((await creditReport([learner])).spentToday).toBeCloseTo(0.0013, 6);
      await configureCredits(false, 1);
      await expect(chat()).rejects.toMatchObject({ code: "disabled" });
      expect(send).toHaveBeenCalledTimes(1);
    } finally {
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
      vi.stubEnv("HUNARLOOP_ADMIN_ID", admin);
    }
  });

  it("limits failed paid retries on an Indian calendar day independently of a learner's balance", async () => {
    await configureCredits(true, 1);
    for (let i = 0; i < 3; i++) {
      const requestId = randomUUID();
      await beginDebit(learner, requestId, "voice");
      await reserveSpend({ userId: learner, requestId, feature: "voice" }, 10_000);
      await reverseDebit(learner, requestId);
    }
    await expect(beginDebit(learner, randomUUID(), "voice")).rejects.toMatchObject({ code: "attempts" });
    const report = await creditReport([learner]);
    expect(report).toMatchObject({ consumed: 0, available: 20, spentToday: 0.03 });
    await store.transaction(async db => {
      await db.query("update spend set day=day-1");
    });
    await beginDebit(learner, randomUUID(), "voice");
    expect((await creditReport([learner])).spentToday).toBe(0);
  });

  it("denies provider usage by blocked and unconfirmed accounts and fails closed on a missing budget", async () => {
    await configureCredits(true, 1);
    await store.transaction(async db => {
      await db.query("update accounts set blocked=true where account_id=$1", [learner]);
      await db.query("update auth.users set email_confirmed_at=null where id=(select auth_user_id from accounts where account_id=$1)", [other]);
    });
    for (const userId of [learner, other]) {
      await expect(wallet(userId)).rejects.toMatchObject({ status: 403 });
      await expect(reserveSpend({ ...podcast, userId }, 200)).rejects.toMatchObject({ status: 403 });
      await expect(reserveSpend({ userId, feature: "dictate" }, 200)).rejects.toMatchObject({ status: 403 });
      await expect(reserveSpend({ userId, feature: "translation" }, 200)).rejects.toMatchObject({ status: 403 });
    }
    await store.transaction(async db => { await db.query("delete from settings") });
    expect(await spendBlockReason(1, admin)).toBe("storage");
    await expect(reserveSpend({ ...podcast, userId: admin }, 1)).rejects.toMatchObject({ code: "storage" });
  });
});
