import { existsSync, mkdtempSync, rmdirSync, unlinkSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  beginDebit, chargeVoiceQuestion, claimWelcome, configureCredits, creditReport, finishDebit, provisionJudge,
  requestTopUp, reviewTopUp,
  recordSavings, requireDebit, reserveSpend, reverseDebit, settleSpend, spendEnabled, wallet,
} from "./credits";

vi.mock("server-only", () => ({}));

const user = "learner";
const voice = { userId: user, feature: "voice", requestId: "live-1" } as const;
const podcast = { userId: user, feature: "podcast" } as const;
let dir: string;
let now: number;
const day = 86_400_000;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "hl-credits-"));
  vi.stubEnv("HUNARLOOP_DATA_DIR", dir);
  vi.stubEnv("HUNARLOOP_ADMIN_ID", "");
  now = Date.parse("2026-06-29T18:29:59.000Z");
  vi.spyOn(Date, "now").mockImplementation(() => now);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  const file = join(dir, "credits.sqlite");
  if (existsSync(file)) unlinkSync(file);
  rmdirSync(dir);
});

describe("LoopCredits", { timeout: 20_000 }, () => {
  it("opens wallets only on learner access, announces 20 once and never refills at midnight", () => {
    expect(creditReport([user, user])).toMatchObject({ available: 0, users: [], requests: [] });
    expect(existsSync(join(dir, "credits.sqlite"))).toBe(false);
    configureCredits(false, 0);
    expect(creditReport([user, user])).toMatchObject({ available: 0, users: [], requests: [] });
    expect(wallet(user)).toMatchObject({
      free: 20, balance: 20, remaining: 10, enabled: false, welcomePending: true, pending: null,
    });
    expect(creditReport([user, user, "other"]).users).toHaveLength(1);
    expect(claimWelcome(user)).toBe(true);
    expect(claimWelcome(user)).toBe(false);
    expect(wallet(user).welcomePending).toBe(false);
    now += 1000;
    expect(wallet(user).balance).toBe(20);
    now += 10 * day;
    expect(wallet(user).history.map(entry => entry.kind)).toEqual(["signup"]);
    expect(claimWelcome("other")).toBe(true);
    expect(wallet("other")).toMatchObject({ free: 20, welcomePending: false });
  });

  it("persists pending requests, credits only approved amounts once and preserves separate judge grants", () => {
    provisionJudge(user);
    provisionJudge(user);
    expect(creditReport([user]).users).toHaveLength(0);
    const pending = { requestId: "a", amount: 6, createdAt: now, expiresAt: now + day };
    expect(requestTopUp(user, 6, "a")).toMatchObject({ balance: 50, remaining: 10, pending });
    now += 1000;
    expect(requestTopUp(user, 6, "a").pending).toEqual(pending);
    expect(creditReport([user]).requests).toEqual([{ id: user, ...pending }]);
    expect(() => requestTopUp(user, 4, "a")).toThrow();
    expect(() => requestTopUp(user, 4, "b")).toThrow();
    expect(() => requestTopUp(user, 1.1, "b")).toThrow();
    expect(() => reviewTopUp("other", "a", "approve", "admin")).toThrow();
    reviewTopUp(user, "a", "approve", "admin");
    reviewTopUp(user, "a", "approve", "admin");
    expect(() => reviewTopUp(user, "a", "decline", "admin")).toThrow();
    expect(requestTopUp(user, 6, "a")).toMatchObject({ balance: 56, remaining: 4, pending: null });
    expect(() => requestTopUp(user, 5, "b")).toThrow();
    requestTopUp(user, 4, "b");
    reviewTopUp(user, "b", "approve", "admin");
    expect(wallet(user)).toMatchObject({ free: 20, mock: 10, judge: 30, balance: 60, remaining: 0 });
    expect(wallet(user).history.map(entry => entry.kind)).toEqual(["mock", "mock", "signup", "judge"]);
    expect(creditReport([user]).requests).toEqual([]);
    expect(() => requestTopUp(user, 1, "c")).toThrow();
  });

  it("combines admin spending and claims once per account without mixing wallets or learner costs", () => {
    const first = "a".repeat(32), second = "b".repeat(32);
    vi.stubEnv("HUNARLOOP_ADMIN_ID", `${first}, ${second},${first}`);
    configureCredits(true, 1);
    reserveSpend({ ...podcast, userId: first }, 100_000);
    reserveSpend({ ...podcast, userId: second }, 200_000);
    reserveSpend(podcast, 400_000);
    const ids = [second, user, first, first];
    expect(creditReport(ids)).toMatchObject({ users: [], spentToday: 0.7, adminUsage: { spentToday: 0.3 } });
    requestTopUp(first, 2, "first");
    requestTopUp(second, 5, "second");
    const report = creditReport(ids);
    expect(report.adminUsage).toMatchObject({ claimed: 7, spentToday: 0.3, spentMonth: 0.3 });
    expect(report.adminUsage?.features.find(f => f.feature === "podcast")?.spentToday).toBe(0.3);
    expect(report.users.map(u => [u.id, u.balance, u.spentToday])).toEqual([[second, 25, 0.2], [first, 22, 0.1]]);
  });

  it("only redeems prior pending requests on explicit admin claims without changing learner allowances", () => {
    const user = "a".repeat(32);
    requestTopUp(user, 6, "approved");
    reviewTopUp(user, "approved", "approve", "operator");
    requestTopUp(user, 3, "before");
    vi.stubEnv("HUNARLOOP_ADMIN_ID", user);
    expect(wallet(user)).toMatchObject({ balance: 26, pending: null, remaining: 10 });
    expect(creditReport([user]).requests).toEqual([]);
    expect(() => reviewTopUp(user, "before", "approve", user)).toThrow();
    expect(() => requestTopUp(user, 4, "before")).toThrow();
    expect(requestTopUp(user, 3, "before").balance).toBe(29);
    expect(requestTopUp(user, 3, "before").balance).toBe(29);
    expect(requestTopUp(user, 10, "direct").balance).toBe(39);

    vi.stubEnv("HUNARLOOP_ADMIN_ID", "");
    expect(requestTopUp(user, 10, "direct")).toMatchObject({ balance: 39, remaining: 4, pending: null });
    expect(() => requestTopUp(user, 5, "over")).toThrow();
    expect(requestTopUp(user, 4, "superseded").pending?.amount).toBe(4);
    vi.stubEnv("HUNARLOOP_ADMIN_ID", user);
    expect(requestTopUp(user, 2, "new").balance).toBe(41);
    expect(requestTopUp(user, 4, "superseded").balance).toBe(41);
    vi.stubEnv("HUNARLOOP_ADMIN_ID", "");
    expect(wallet(user)).toMatchObject({ balance: 41, remaining: 4, pending: null });
    expect(() => reviewTopUp(user, "superseded", "approve", "operator")).toThrow();
  });

  it("allows a new request after a decline or 24 hours and rejects stale decisions", () => {
    requestTopUp(user, 10, "a");
    reviewTopUp(user, "a", "decline", "admin");
    reviewTopUp(user, "a", "decline", "admin");
    expect(() => reviewTopUp(user, "a", "approve", "admin")).toThrow();
    expect(requestTopUp(user, 10, "a")).toMatchObject({ pending: null, balance: 20, remaining: 10 });
    const second = requestTopUp(user, 9, "b");
    now += day - 1;
    expect(wallet(user).pending).toEqual(second.pending);
    now++;
    expect(creditReport([user]).requests).toHaveLength(0);
    expect(() => reviewTopUp(user, "b", "approve", "admin")).toThrow();
    expect(wallet(user).pending).toBeNull();
    expect(requestTopUp(user, 9, "b").pending).toBeNull();
    expect(requestTopUp(user, 2, "c").pending?.amount).toBe(2);
    expect(() => reviewTopUp(user, "b", "decline", "admin")).toThrow();
    reviewTopUp(user, "c", "approve", "admin");
    expect(wallet(user)).toMatchObject({ balance: 22, remaining: 8 });
  });

  it("honours historical signup, daily and mock entries after migration", () => {
    configureCredits(false, 0);
    const db = new DatabaseSync(join(dir, "credits.sqlite"));
    try {
      db.exec(`
        DROP TABLE topups;
        DROP TABLE welcome_notices;
        INSERT INTO ledger(account,event,at,kind,free,mock,judge)
        VALUES ('learner','signup:2025-01-01',1,'signup',6,0,0),
               ('learner','daily:2025-01-02',2,'daily',3,0,0),
               ('learner','mock:previous',3,'mock',0,7,0);
      `);
    } finally {
      db.close();
    }
    expect(creditReport([user])).toMatchObject({ available: 16, requests: [] });
    expect(claimWelcome(user)).toBe(false);
    expect(wallet(user)).toMatchObject({ balance: 16, free: 9, remaining: 3, pending: null });
    expect(requestTopUp(user, 7, "previous").pending).toBeNull();
    expect(() => requestTopUp(user, 4, "extra")).toThrow();
    requestTopUp(user, 3, "extra");
    reviewTopUp(user, "extra", "approve", "admin");
    expect(wallet(user)).toMatchObject({ balance: 19, mock: 10, remaining: 0 });
  });

  it("limits competing requests and never resets the allowance after spending", async () => {
    requestTopUp(user, 6, "first");
    reviewTopUp(user, "first", "approve", "admin");
    const attempts = await Promise.allSettled(["one", "two"].map(async key => requestTopUp(user, 4, key)));
    expect(attempts.filter(a => a.status === "fulfilled")).toHaveLength(1);
    reviewTopUp(user, wallet(user).pending!.requestId, "approve", "admin");
    configureCredits(true, 1);
    for (let i = 0; i < 8; i++) {
      beginDebit(user, String(i), "voice");
      for (let question = 1; question <= 3; question++) chargeVoiceQuestion(user, String(i), question);
    }
    expect(wallet(user)).toMatchObject({ free: 0, mock: 6, consumed: 24, remaining: 0 });
    now += day;
    expect(() => requestTopUp(user, 1, "extra")).toThrow();
    expect(wallet(user)).toMatchObject({ free: 0, mock: 6, remaining: 0 });
  });

  it("requires three unreserved credits for a call and one for feedback, charging only answered questions", () => {
    configureCredits(true, 1);
    for (let i = 0; i < 17; i++) {
      beginDebit(user, "used-" + i, "evaluation");
      finishDebit(user, "used-" + i);
    }
    expect(wallet(user)).toMatchObject({ balance: 3, spendable: 3 });
    beginDebit(user, "active", "voice");
    expect(wallet(user)).toMatchObject({ balance: 3, spendable: 0 });
    expect(() => beginDebit(user, "parallel", "evaluation")).toThrow(/more LoopCredits/);
    chargeVoiceQuestion(user, "active", 1);
    expect(wallet(user)).toMatchObject({ balance: 2, spendable: 0 });
    reverseDebit(user, "active");
    for (const amount of [2, 1, 0]) {
      expect(wallet(user)).toMatchObject({ balance: amount, spendable: amount });
      expect(() => beginDebit(user, "call-" + amount, "voice")).toThrow(/more LoopCredits/);
      if (amount > 0) {
        beginDebit(user, "feedback-" + amount, "evaluation");
        finishDebit(user, "feedback-" + amount);
      }
    }
    expect(() => beginDebit(user, "empty", "evaluation")).toThrow(/more LoopCredits/);
    expect(wallet(user)).toMatchObject({ balance: 0, spendable: 0, consumed: 20 });
  });

  it("handles outstanding, expired, reversed and completed holds without double spending", () => {
    configureCredits(true, 1);
    beginDebit(user, "live-1", "voice");
    expect(() => beginDebit(user, "live-1", "voice")).toThrow();
    expect(() => requireDebit("second", "live-1", "voice")).toThrow();
    expect(() => requireDebit(user, "live-1", "evaluation")).toThrow();
    beginDebit(user, "live-2", "voice");
    for (let i = 0; i < 14; i++) beginDebit(user, "hold-" + i, "evaluation");
    expect(() => beginDebit(user, "overflow", "evaluation")).toThrow();
    for (let i = 0; i < 14; i++) reverseDebit(user, "hold-" + i);
    expect(() => chargeVoiceQuestion(user, "live-2", 2)).toThrow();
    expect(() => chargeVoiceQuestion(user, "live-2", 0)).toThrow();
    expect(() => chargeVoiceQuestion(user, "live-2", 4)).toThrow();
    expect(() => chargeVoiceQuestion("second", "live-1", 1)).toThrow();
    expect(() => finishDebit(user, "live-1")).toThrow();
    for (const n of [1, 2, 3]) {
      chargeVoiceQuestion(user, "live-2", n);
      chargeVoiceQuestion(user, "live-2", n);
      expect(wallet(user)).toMatchObject({ balance: 20 - n, consumed: n });
    }
    reverseDebit(user, "live-2");
    expect(wallet(user)).toMatchObject({ balance: 17, consumed: 3 });
    chargeVoiceQuestion(user, "live-1", 1);
    expect(creditReport([user])).toMatchObject({ available: 16, consumed: 4 });
    now += 1000;
    expect(wallet(user).free).toBe(16);
    requireDebit(user, "live-1", "voice");
    now += 21 * 60_000;
    expect(() => requireDebit(user, "live-1", "voice")).toThrow();
    expect(wallet(user)).toMatchObject({ balance: 16, consumed: 4 });
    expect(() => chargeVoiceQuestion(user, "live-1", 2)).toThrow();
    reverseDebit(user, "live-1");
    expect(() => beginDebit(user, "live-1", "voice")).toThrow();
    expect(wallet(user).history[0]).toMatchObject({ kind: "voice", question: 1, delta: -1, balance: 16 });
    expect(wallet(user).history.filter(e => e.kind === "voice").map(e => e.question)).toEqual([1, 3, 2, 1]);
  });

  it("separates dictation and translation from debit-backed costs under the same budget", () => {
    const id = "a".repeat(32);
    vi.stubEnv("HUNARLOOP_ADMIN_ID", id);
    const dictate = { userId: id, feature: "dictate" } as const;
    const translation = { userId: id, feature: "translation" } as const;
    expect(() => reserveSpend(dictate, 1)).toThrow(expect.objectContaining({ code: "disabled" }));
    configureCredits(true, 1);
    for (const service of [dictate, translation]) {
      expect(() => reserveSpend({ ...service, requestId: "client" }, 1)).toThrow(expect.objectContaining({ code: "invalid" }));
    }
    settleSpend(reserveSpend(dictate, 300_000), 100_000);
    reserveSpend(translation, 200_000);
    reserveSpend({ ...translation, userId: user }, 300_000);
    expect(() => reserveSpend(dictate, 400_001)).toThrow(expect.objectContaining({ code: "budget" }));
    expect(creditReport([id, user])).toMatchObject({ users: [], available: 0, consumed: 0 });
    // Older debit keys may contain colons and remain ordinary calls.
    for (const feature of ["voice", "evaluation"] as const) {
      const requestId = feature === "voice" ? "dictate:legacy" : "translation:legacy";
      beginDebit(id, requestId, feature);
      reserveSpend({ userId: id, requestId, feature }, 50_000);
      reverseDebit(id, requestId);
    }
    const report = creditReport([id, user]);
    expect(report).toMatchObject({ spentToday: 0.7, spentMonth: 0.7, adminUsage: { spentToday: 0.4 } });
    expect(report.features.map(row => row.spentToday)).toEqual([0.05, 0.05, 0, 0, 0.1, 0.5]);
    expect(report.adminUsage?.features.map(row => row.spentMonth)).toEqual([0.05, 0.05, 0, 0, 0.1, 0.2]);
  });

  it.each([["dictate", 6], ["translation", 30]] as const)(
    "counts simultaneous and settled %s reservations per account until midnight in India", async (feature, limit) => {
      const context = { userId: user, feature };
      configureCredits(true, 1);
      settleSpend(reserveSpend(context, 1));
      const results = await Promise.allSettled(Array.from({ length: limit }, async () => reserveSpend(context, 1)));
      expect(results.filter(r => r.status === "fulfilled")).toHaveLength(limit - 1);
      expect(results.find(r => r.status === "rejected")).toMatchObject({ reason: { status: 429, code: "attempts" } });
      reserveSpend({ ...context, userId: "another" }, 1);
      reserveSpend({ ...context, feature: feature === "dictate" ? "translation" : "dictate" }, 1);
      expect(creditReport([user])).toMatchObject({ users: [], spentToday: (limit + 2) / 1_000_000 });
      now += 1000;
      reserveSpend(context, 1);
      expect(creditReport([user]).spentToday).toBe(0.000001);
    },
  );

  it("holds the global cap across users, preserves provider costs on refunds and supports an emergency stop", () => {
    expect(spendEnabled()).toBe(false);
    requestTopUp(user, 10, "extra");
    reviewTopUp(user, "extra", "approve", "admin");
    expect(() => beginDebit(user, "live-1", "voice")).toThrow();
    expect(() => reserveSpend(podcast, 1)).toThrow();
    expect(() => configureCredits(true, -1)).toThrow();
    expect(() => configureCredits(true, 0.001)).toThrow();
    configureCredits(true, 0.25);
    beginDebit(user, "live-1", "voice");
    const call = reserveSpend(voice, 250_000);
    expect(spendEnabled()).toBe(false);
    expect(() => reserveSpend({ ...podcast, userId: "second" }, 1)).toThrow();
    settleSpend(call, 120_000);
    settleSpend(call, 0);
    expect(spendEnabled()).toBe(true);
    configureCredits(false, 0.25);
    expect(() => requireDebit(user, "live-1", "voice")).toThrow();
    expect(() => reserveSpend(voice, 1)).toThrow();
    reverseDebit(user, "live-1");
    configureCredits(true, 0.25);
    expect(() => reserveSpend(voice, 1)).toThrow();
    wallet("second");
    reserveSpend({ ...podcast, userId: "second" }, 130_000);
    expect(wallet(user)).toMatchObject({ balance: 30, consumed: 0, enabled: false });
    const report = creditReport([user, "second"]);
    expect(report.spentToday).toBe(0.25);
    expect(report.users.map(row => row.spentMonth)).toEqual([0.12, 0.13]);
    expect(report.features.map(row => row.spentToday)).toEqual([0.12, 0, 0.13, 0, 0, 0]);
    now += 1000;
    expect(spendEnabled()).toBe(true);
    expect(creditReport([])).toMatchObject({ day: "2026-06-30", spentToday: 0, spentMonth: 0.25 });
    now += day;
    expect(creditReport([])).toMatchObject({ day: "2026-07-01", spentToday: 0, spentMonth: 0 });
  });

  it("bounds retries and abandonment independently of account balance", () => {
    configureCredits(true, 10);
    for (let i = 0; i < 8; i++) {
      beginDebit(user, String(i), "voice");
      if (i >= 5) {
        for (let j = 0; j < 15; j++) reserveSpend({ ...voice, requestId: String(i) }, 1000);
        expect(() => reserveSpend({ ...voice, requestId: String(i) }, 1)).toThrow();
      }
      reverseDebit(user, String(i));
    }
    expect(wallet(user).balance).toBe(20);
    expect(() => beginDebit(user, "blocked", "voice")).toThrow();
    now += 1000;
    beginDebit(user, "next", "voice");
  });

  it("counts a single post-assessment voice reply, separate from podcast cache savings", () => {
    configureCredits(true, 1);
    const evaluation = { ...voice, feature: "evaluation" } as const;
    beginDebit(user, "live-1", "evaluation");
    expect(() => reserveSpend(voice, 1)).toThrow();
    settleSpend(reserveSpend(evaluation, 50_000));
    finishDebit(user, "live-1");
    reserveSpend(evaluation, 200_000);
    expect(() => reserveSpend(evaluation, 100_000)).toThrow();
    recordSavings(230_000);
    recordSavings(70_000);
    expect(creditReport([user])).toMatchObject({
      consumed: 1, available: 19, cacheHits: 2, savingsToday: 0.3, spentToday: 0.25,
    });
    now += 1000;
    expect(creditReport([user])).toMatchObject({ savingsToday: 0, savingsMonth: 0.3 });
  });

  it("fails closed when the persistent store is inaccessible", () => {
    configureCredits(true, 10);
    vi.stubEnv("HUNARLOOP_DATA_DIR", join(dir, "credits.sqlite", "invalid"));
    expect(spendEnabled()).toBe(false);
    expect(() => reserveSpend(podcast, 200)).toThrow(/unavailable/);
    expect(() => beginDebit(user, "first", "voice")).toThrow(/unavailable/);
  });
});
