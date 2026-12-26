import { mkdtempSync, rmdirSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  beginDebit, configureCredits, creditReport, finishDebit, mockPurchase, provisionJudge,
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
  now = Date.parse("2026-06-29T18:29:59.000Z");
  vi.spyOn(Date, "now").mockImplementation(() => now);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  unlinkSync(join(dir, "credits.sqlite"));
  rmdirSync(dir);
});

describe("LoopCredits", { timeout: 20_000 }, () => {
  it("grants six once, refills once per active IST day and keeps demo credits separate", () => {
    expect(creditReport([user, user]).available).toBe(6);
    expect(wallet(user)).toMatchObject({ balance: 6, remaining: 10, enabled: false });
    provisionJudge(user);
    provisionJudge(user);
    mockPurchase(user, 6, "a");
    expect(mockPurchase(user, 6, "a")).toMatchObject({ balance: 42, remaining: 4 });
    expect(() => mockPurchase(user, 4, "a")).toThrow();
    expect(() => mockPurchase(user, 5, "b")).toThrow();
    expect(() => mockPurchase(user, 1.1, "b")).toThrow();
    now += 1000;
    expect(creditReport([user]).available).toBe(42);
    expect(mockPurchase(user, 4, "b")).toMatchObject({ free: 9, mock: 10, judge: 30, balance: 49 });
    now += 4 * day;
    expect(wallet(user).balance).toBe(49);
    configureCredits(true, 1);
    beginDebit(user, "a", "voice");
    finishDebit(user, "a");
    expect(wallet(user).balance).toBe(46);
    expect(wallet(user).history.map(e => e.kind)).toEqual(["voice", "mock", "daily", "mock", "judge", "signup"]);
    expect(() => mockPurchase(user, 1, "c")).toThrow();
    expect(wallet("second").balance).toBe(6);
  });

  it("allows only one of two competing final mock purchases and never resets the allowance", async () => {
    mockPurchase(user, 6, "first");
    const attempts = await Promise.allSettled(["one", "two"].map(async key => mockPurchase(user, 4, key)));
    expect(attempts.filter(a => a.status === "fulfilled")).toHaveLength(1);
    configureCredits(true, 1);
    for (const key of ["a", "b", "c"]) {
      beginDebit(user, key, "voice");
      finishDebit(user, key);
    }
    expect(wallet(user)).toMatchObject({ free: 0, mock: 7, consumed: 9, remaining: 0 });
    now += day;
    expect(() => mockPurchase(user, 1, "extra")).toThrow();
    expect(wallet(user)).toMatchObject({ free: 3, mock: 7, remaining: 0 });
  });

  it("handles outstanding, expired, reversed and completed holds without double spending", () => {
    configureCredits(true, 1);
    beginDebit(user, "live-1", "voice");
    expect(() => beginDebit(user, "live-1", "voice")).toThrow();
    expect(() => requireDebit("second", "live-1", "voice")).toThrow();
    expect(() => requireDebit(user, "live-1", "evaluation")).toThrow();
    beginDebit(user, "live-2", "voice");
    expect(() => beginDebit(user, "overflow", "evaluation")).toThrow();
    finishDebit(user, "live-2");
    finishDebit(user, "live-2");
    reverseDebit(user, "live-2");
    expect(wallet(user)).toMatchObject({ balance: 0, consumed: 3 });
    now += 1000;
    expect(wallet(user).free).toBe(3);
    requireDebit(user, "live-1", "voice");
    now += 21 * 60_000;
    expect(() => requireDebit(user, "live-1", "voice")).toThrow();
    expect(wallet(user)).toMatchObject({ balance: 6, consumed: 3 });
    reverseDebit(user, "live-1");
    expect(() => finishDebit(user, "live-1")).toThrow();
    expect(() => beginDebit(user, "live-1", "voice")).toThrow();
    expect(wallet(user).history[0]).toMatchObject({ kind: "refund", delta: 3, balance: 6 });
  });

  it("holds the global cap across users, preserves provider costs on refunds and supports an emergency stop", () => {
    expect(spendEnabled()).toBe(false);
    mockPurchase(user, 10, "extra");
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
    reserveSpend({ ...podcast, userId: "second" }, 130_000);
    expect(wallet(user)).toMatchObject({ balance: 16, consumed: 0, enabled: false });
    const report = creditReport([user, "second"]);
    expect(report.spentToday).toBe(0.25);
    expect(report.users.map(row => row.spentMonth)).toEqual([0.12, 0.13]);
    expect(report.features.map(row => row.spentToday)).toEqual([0.12, 0, 0.13]);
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
    expect(wallet(user).balance).toBe(6);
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
      consumed: 1, available: 5, cacheHits: 2, savingsToday: 0.3, spentToday: 0.25,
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
