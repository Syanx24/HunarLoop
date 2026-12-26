import "server-only";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { CreditEntry, CreditFeature, CreditReport, DebitFeature, Wallet } from "@/lib/credits";
import { dataDirectory } from "./data-directory";

export type SpendContext = { userId: string; feature: CreditFeature; requestId?: string };

export class CreditError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

const micros = 1_000_000;
const holdDuration = 20 * 60_000;
const price = { voice: 3, evaluation: 1 };
const maxCalls = { voice: 15, evaluation: 6 };

type Tx = { db: DatabaseSync; now: number; day: string };
type Balance = { free: number; mock: number; judge: number; claimed: number; consumed: number };
type Hold = {
  account: string; request: string; feature: DebitFeature; status: "held" | "done" | "reversed";
  free: number; mock: number; judge: number; until: number; calls: number; replay: number;
};

// All spending decisions are serialized across workers. Transactions never wait
// for a provider response, and pending reservations count at their full price.
function transaction<T>(work: (tx: Tx) => T, readOnly = false): T {
  let db: DatabaseSync | undefined;
  try {
    const dir = dataDirectory();
    if (!readOnly) mkdirSync(dir, { recursive: true, mode: 0o700 });
    db = new DatabaseSync(join(dir, "credits.sqlite"), { timeout: 2000, readOnly });
    if (!readOnly) db.exec(`
      BEGIN IMMEDIATE;
      CREATE TABLE IF NOT EXISTS settings (
        id INTEGER PRIMARY KEY CHECK(id=1), enabled INTEGER NOT NULL, cap INTEGER NOT NULL
      ) STRICT;
      INSERT OR IGNORE INTO settings VALUES (1,0,0);
      CREATE TABLE IF NOT EXISTS ledger (
        id INTEGER PRIMARY KEY, account TEXT NOT NULL, event TEXT NOT NULL,
        at INTEGER NOT NULL, kind TEXT NOT NULL,
        free INTEGER NOT NULL, mock INTEGER NOT NULL, judge INTEGER NOT NULL,
        UNIQUE(account,event)
      ) STRICT;
      CREATE INDEX IF NOT EXISTS ledger_account ON ledger(account,id);
      CREATE TABLE IF NOT EXISTS debits (
        account TEXT NOT NULL, request TEXT NOT NULL, feature TEXT NOT NULL,
        status TEXT NOT NULL, free INTEGER NOT NULL, mock INTEGER NOT NULL, judge INTEGER NOT NULL,
        until INTEGER NOT NULL, calls INTEGER NOT NULL DEFAULT 0, replay INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY(account,request)
      ) STRICT;
      CREATE TABLE IF NOT EXISTS spend (
        id TEXT PRIMARY KEY, account TEXT NOT NULL, feature TEXT NOT NULL,
        request TEXT, day TEXT NOT NULL, amount INTEGER NOT NULL, settled INTEGER NOT NULL DEFAULT 0
      ) STRICT;
      CREATE INDEX IF NOT EXISTS spend_day ON spend(day);
      CREATE INDEX IF NOT EXISTS spend_account ON spend(account,day);
      CREATE TABLE IF NOT EXISTS savings (
        day TEXT PRIMARY KEY, amount INTEGER NOT NULL, hits INTEGER NOT NULL
      ) STRICT;
    `);
    const now = Date.now();
    // India Standard Time is UTC+05:30 year-round, irrespective of the host timezone.
    const day = new Date(now + 330 * 60_000).toISOString().slice(0, 10);
    const result = work({ db, now, day });
    if (!readOnly) db.exec("COMMIT");
    return result;
  } catch (error) {
    if (error instanceof CreditError) throw error;
    throw new CreditError(503, "storage", "LoopCredits are temporarily unavailable.");
  } finally {
    db?.close(); // An uncommitted transaction rolls back on close.
  }
}

function badInput(): never {
  throw new CreditError(400, "invalid", "Check the LoopCredits request.");
}

function accountId(id: string) {
  if (!id || typeof id !== "string" || id.length > 254 || !id.trim()) badInput();
}

function requestId(id: string) {
  if (typeof id !== "string" || !/^[a-zA-Z0-9._:-]{1,128}$/.test(id)) badInput();
}

function balance({ db }: Tx, id: string) {
  return db.prepare(`
    SELECT sum(free) free, sum(mock) mock, sum(judge) judge,
      sum(CASE WHEN kind='mock' THEN mock ELSE 0 END) claimed,
      (SELECT coalesce(sum(free+mock+judge),0) FROM debits WHERE account=? AND status='done') consumed
    FROM ledger WHERE account=?
  `).get(id, id) as Balance;
}

function post({ db, now }: Tx, id: string, event: string, kind: CreditEntry["kind"],
              free: number, mock = 0, judge = 0) {
  db.prepare(`INSERT INTO ledger(account,event,at,kind,free,mock,judge)
    VALUES (?,?,?,?,?,?,?) ON CONFLICT(account,event) DO NOTHING`)
    .run(id, event, now, kind, free, mock, judge);
}

function reverse(tx: Tx, hold: Hold) {
  const { account, request, free, mock, judge } = hold;
  tx.db.prepare("UPDATE debits SET status='reversed' WHERE account=? AND request=?")
    .run(account, request);
  post(tx, account, "refund:" + request, "refund", free, mock, judge);
}

// Local sign-in establishes account ownership. It does not verify an email.
// Admin listing may initialize existing accounts, but never grants activity refills.
function activate(tx: Tx, id: string, active = true) {
  accountId(id);
  const { db, day, now } = tx;
  const grants = db.prepare("SELECT event FROM ledger WHERE account=? AND kind='signup'").get(id);
  if (!grants) post(tx, id, "signup:" + day, "signup", 6);
  const held = db.prepare("SELECT * FROM debits WHERE account=? AND status='held'").all(id) as Hold[];
  let reservedFree = 0;
  for (const hold of held) {
    if (hold.until <= now) reverse(tx, hold);
    else reservedFree += hold.free;
  }
  if (!active || !grants || grants.event === "signup:" + day) return;
  const refill = Math.min(3, Math.max(0, 9 - balance(tx, id).free - reservedFree));
  // A zero entry still marks the day's refill as used when already at the cap.
  post(tx, id, "daily:" + day, "daily", refill);
}

function budget({ db, day }: Tx) {
  const row = db.prepare(`
    SELECT enabled,cap,(SELECT coalesce(sum(amount),0) FROM spend WHERE day=?) used
    FROM settings WHERE id=1
  `).get(day) as { enabled: number; cap: number; used: number };
  return { enabled: Boolean(row.enabled), cap: row.cap, left: row.cap - row.used };
}

export function spendEnabled(): boolean {
  try {
    return transaction(tx => {
      const { enabled, left } = budget(tx);
      return enabled && left > 0;
    }, true);
  } catch {
    return false;
  }
}

function checkBudget(tx: Tx, amount = 1) {
  const { enabled, left } = budget(tx);
  if (!enabled) throw new CreditError(403, "disabled", "Paid practice is paused.");
  if (left < amount) throw new CreditError(429, "budget", "Today's API budget is unavailable.");
}

function snapshot(tx: Tx, id: string, enabled: boolean): Wallet {
  const { free, mock, judge, claimed, consumed } = balance(tx, id);
  const history = tx.db.prepare(`
    SELECT at,kind,free+mock+judge delta,
      sum(free+mock+judge) OVER (ORDER BY id) balance
    FROM ledger WHERE account=? AND free+mock+judge<>0 ORDER BY id DESC LIMIT 40
  `).all(id) as CreditEntry[];
  return {
    free, mock, judge, balance: free + mock + judge, remaining: 10 - claimed,
    history, consumed, enabled,
  };
}

function readWallet(tx: Tx, id: string) {
  const { enabled, left } = budget(tx);
  return snapshot(tx, id, enabled && left > 0);
}

export function wallet(id: string): Wallet {
  return transaction(tx => {
    activate(tx, id);
    return readWallet(tx, id);
  });
}

export function mockPurchase(id: string, amount: number, request: string): Wallet {
  requestId(request);
  if (!Number.isInteger(amount) || amount < 1 || amount > 10) badInput();
  return transaction(tx => {
    activate(tx, id);
    const event = "mock:" + request;
    const prior = tx.db.prepare("SELECT mock FROM ledger WHERE account=? AND event=?").get(id, event);
    if (prior) {
      if (prior.mock !== amount) badInput();
    } else {
      if (balance(tx, id).claimed + amount > 10)
        throw new CreditError(409, "mock_limit", "Only 10 simulated credits are available per account.");
      post(tx, id, event, "mock", 0, amount);
    }
    return readWallet(tx, id);
  });
}

export function provisionJudge(id: string): void {
  transaction(tx => {
    activate(tx, id, false);
    post(tx, id, "judge", "judge", 0, 0, 30);
  });
}

export function configureCredits(enabled: boolean, dailyLimit: number): void {
  const paise = Math.round(dailyLimit * 100);
  if (typeof enabled !== "boolean" || !Number.isSafeInteger(paise) || paise < 0 ||
      paise > 100_000_000 || paise / 100 !== dailyLimit) badInput();
  transaction(({ db }) => {
    db.prepare("UPDATE settings SET enabled=?, cap=? WHERE id=1")
      .run(Number(enabled), paise * 10_000);
  });
}

function findHold(tx: Tx, id: string, request: string): Hold | undefined {
  accountId(id);
  requestId(request);
  return tx.db.prepare("SELECT * FROM debits WHERE account=? AND request=?")
    .get(id, request) as Hold | undefined;
}

function inactive(): never {
  throw new CreditError(409, "inactive", "This practice attempt is no longer active.");
}

export function beginDebit(id: string, request: string, feature: DebitFeature): void {
  if (feature !== "voice" && feature !== "evaluation") badInput();
  transaction(tx => {
    activate(tx, id);
    if (findHold(tx, id, request))
      throw new CreditError(409, "duplicate", "This practice attempt has already started.");
    checkBudget(tx);
    const failures = tx.db.prepare(`
      SELECT count(DISTINCT s.request) total FROM spend s JOIN debits d
        ON d.account=s.account AND d.request=s.request
      WHERE s.account=? AND s.day=? AND s.amount>0 AND d.status='reversed'
    `).get(id, tx.day);
    if (Number(failures?.total) >= 3)
      throw new CreditError(429, "attempts", "Try guided practice or return tomorrow.");
    const funds = balance(tx, id);
    const cost = price[feature];
    const free = Math.min(cost, funds.free);
    const judge = Math.min(cost - free, funds.judge);
    const mock = cost - free - judge;
    if (mock > funds.mock)
      throw new CreditError(402, "insufficient", "You need more LoopCredits for this activity.");
    tx.db.prepare(`INSERT INTO debits(account,request,feature,status,free,mock,judge,until)
      VALUES (?,?,?,'held',?,?,?,?)`).run(id, request, feature, free, mock, judge, tx.now + holdDuration);
    post(tx, id, "start:" + request, feature, -free, -mock, -judge);
  });
}

function activeHold(tx: Tx, id: string, request: string, feature: DebitFeature) {
  const hold = findHold(tx, id, request);
  if (!hold || hold.status !== "held" || hold.until <= tx.now || hold.feature !== feature) inactive();
  tx.db.prepare("UPDATE debits SET until=? WHERE account=? AND request=?")
    .run(tx.now + holdDuration, id, request);
  return hold;
}

export function requireDebit(id: string, request: string, feature: DebitFeature): void {
  transaction(tx => {
    activeHold(tx, id, request, feature);
    checkBudget(tx);
  });
}

export function finishDebit(id: string, request: string): void {
  transaction(tx => {
    const hold = findHold(tx, id, request);
    if (hold?.status === "done") return;
    if (!hold || hold.status !== "held" || hold.until <= tx.now) inactive();
    tx.db.prepare("UPDATE debits SET status='done', until=? WHERE account=? AND request=?")
      .run(tx.now + 5 * 60_000, id, request);
  });
}

export function reverseDebit(id: string, request: string): void {
  transaction(tx => {
    const hold = findHold(tx, id, request);
    if (hold?.status === "held") reverse(tx, hold);
  });
}

function countProviderCall(tx: Tx, id: string, request: string, feature: DebitFeature) {
  const hold = findHold(tx, id, request);
  if (!hold || hold.feature !== feature || hold.until <= tx.now) inactive();
  if (hold.calls >= maxCalls[feature])
    throw new CreditError(429, "retry", "This attempt has reached the voice retry limit.");
  // One private reply can be synthesized right after the completed evaluation.
  const replay = feature === "evaluation" && hold.status === "done" && !hold.replay;
  if (!replay && hold.status !== "held") inactive();
  tx.db.prepare("UPDATE debits SET calls=calls+1,replay=?,until=? WHERE account=? AND request=?")
    .run(Number(replay), replay ? hold.until : tx.now + holdDuration, id, request);
}

function money(value: number) {
  if (!Number.isSafeInteger(value) || value < 0 || value > 1_000_000 * micros) badInput();
}

export function reserveSpend(context: SpendContext, amountMicros: number): string {
  const { userId: id, feature, requestId: request } = context;
  accountId(id);
  money(amountMicros);
  if (!amountMicros || !["voice", "evaluation", "podcast"].includes(feature)) badInput();
  return transaction(tx => {
    checkBudget(tx, amountMicros);
    if (feature !== "podcast") {
      if (!request) badInput();
      countProviderCall(tx, id, request, feature);
    }
    const reservation = randomUUID();
    tx.db.prepare("INSERT INTO spend(id,account,feature,request,day,amount) VALUES (?,?,?,?,?,?)")
      .run(reservation, id, feature, feature === "podcast" ? null : request!, tx.day, amountMicros);
    return reservation;
  });
}

// If the provider's outcome is unknown or storage fails, the original full
// reservation stays charged. A learner refund never touches this table.
export function settleSpend(id: string, actualMicros?: number): void {
  if (actualMicros !== undefined) money(actualMicros);
  transaction(({ db }) => {
    db.prepare("UPDATE spend SET amount=coalesce(?,amount), settled=1 WHERE id=? AND settled=0")
      .run(actualMicros ?? null, id);
  });
}

export function recordSavings(amountMicros: number): void {
  money(amountMicros);
  transaction(({ db, day }) => {
    db.prepare(`INSERT INTO savings(day,amount,hits) VALUES (?,?,1)
      ON CONFLICT(day) DO UPDATE SET amount=amount+excluded.amount,hits=hits+1`)
      .run(day, amountMicros);
  });
}

export function creditReport(ids: string[]): CreditReport {
  return transaction(tx => {
    const { day, db } = tx;
    const { enabled, cap, left } = budget(tx);
    const month = day.slice(0, 7) + "-01";
    const totals = db.prepare(`
      SELECT coalesce(sum(CASE WHEN day=? THEN amount END),0) today,coalesce(sum(amount),0) month
      FROM spend WHERE day BETWEEN ? AND ?
    `);
    const perAccount = db.prepare(totals.sourceSQL + " AND account=?");
    const perFeature = db.prepare(totals.sourceSQL + " AND feature=?");
    const amounts = (row: Record<string, unknown>) => ({
      spentToday: Number(row.today) / micros,
      spentMonth: Number(row.month) / micros,
    });
    const users = [...new Set(ids)].map(id => {
      activate(tx, id, false);
      return {
        id, ...snapshot(tx, id, enabled && left > 0),
        ...amounts(perAccount.get(day, month, day, id)!),
      };
    });
    const features = (["voice", "evaluation", "podcast"] as const).map(feature => ({
      feature, ...amounts(perFeature.get(day, month, day, feature)!),
    }));
    const cache = db.prepare(`
      SELECT coalesce(sum(CASE WHEN day=? THEN amount END),0) today,
        coalesce(sum(amount),0) month, coalesce(sum(hits),0) hits
      FROM savings WHERE day BETWEEN ? AND ?
    `).get(day, month, day)!;
    return {
      day, enabled, dailyLimit: cap / micros, users, features,
      ...amounts(totals.get(day, month, day)!),
      savingsToday: Number(cache.today) / micros,
      savingsMonth: Number(cache.month) / micros,
      cacheHits: Number(cache.hits),
      available: users.reduce((n, u) => n + u.balance, 0),
      consumed: users.reduce((n, u) => n + u.consumed, 0),
    };
  });
}
