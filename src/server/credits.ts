import "server-only";
import { randomUUID } from "node:crypto";
import { mkdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { creditFeatures as features, minimumCredits as price, type CreditEntry, type CreditFeature, type CreditReport, type DebitFeature, type Wallet } from "@/lib/credits";
import { dataDirectory, hosted } from "./data-directory";
import { verifiedForSpend } from "./local-accounts";
import { isCreditAdmin } from "./admin-access";

export type SpendContext = { userId: string; feature: CreditFeature; requestId?: string };

export class CreditError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

const micros = 1_000_000;
const welcomeCredits = 20;
const topUpLimit = 10;
const requestLifetime = 24 * 60 * 60_000;
const holdDuration = 20 * 60_000;
// Each interview turn may use TTS, transcription and grading, plus bounded retries.
const maxCalls = { voice: 15, evaluation: 6, interview: 3 * price.interview + 6 };

type Tx = { db: DatabaseSync; now: number; day: string };
type Balance = { free: number; mock: number; judge: number; claimed: number; consumed: number };
type Hold = {
  account: string; request: string; feature: DebitFeature; status: "held" | "calling" | "done" | "reversed";
  free: number; mock: number; judge: number; until: number; calls: number; replay: number;
};

// India Standard Time is UTC+05:30 year-round, irrespective of the host timezone.
function indiaDay(now: number) {
  return new Date(now + 330 * 60_000).toISOString().slice(0, 10);
}

// All spending decisions are serialized across workers. Transactions never wait
// for a provider response, and pending reservations count at their full price.
function transaction<T>(work: (tx: Tx) => T, readOnly = false): T {
  let db: DatabaseSync | undefined;
  try {
    const dir = dataDirectory();
    if (!readOnly) mkdirSync(dir, { recursive: true, mode: 0o700 });
    db = new DatabaseSync(join(dir, "credits.sqlite"), { timeout: 2000, readOnly });
    if (readOnly) db.exec("BEGIN");
    else db.exec(`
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
      CREATE TABLE IF NOT EXISTS welcome_notices (
        account TEXT PRIMARY KEY, claimed_at INTEGER
      ) STRICT;
      CREATE TABLE IF NOT EXISTS topups (
        account TEXT NOT NULL, request TEXT NOT NULL,
        amount INTEGER NOT NULL CHECK(amount BETWEEN 1 AND 10),
        created INTEGER NOT NULL, expires INTEGER NOT NULL,
        status TEXT NOT NULL CHECK(status IN ('pending','approved','declined','expired')),
        reviewed_at INTEGER, reviewer TEXT,
        PRIMARY KEY(account,request)
      ) STRICT;
      CREATE UNIQUE INDEX IF NOT EXISTS one_pending_topup ON topups(account) WHERE status='pending';
      CREATE TABLE IF NOT EXISTS debits (
        account TEXT NOT NULL, request TEXT NOT NULL, feature TEXT NOT NULL,
        status TEXT NOT NULL, free INTEGER NOT NULL, mock INTEGER NOT NULL, judge INTEGER NOT NULL,
        until INTEGER NOT NULL, calls INTEGER NOT NULL DEFAULT 0, replay INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY(account,request)
      ) STRICT;
      CREATE TABLE IF NOT EXISTS interview_results (
        account TEXT NOT NULL, track TEXT NOT NULL, attempts INTEGER NOT NULL,
        score INTEGER NOT NULL CHECK(score BETWEEN 0 AND 100),
        PRIMARY KEY(account,track)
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
    const result = work({ db, now, day: indiaDay(now) });
    db.exec("COMMIT");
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
      (SELECT coalesce(sum(free+mock+judge),0) FROM debits WHERE account=? AND status IN ('calling','done')) consumed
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
  if (hold.status === "calling") {
    // These counters are settled answers, unlike legacy up-front holds.
    // Closing or expiring a call just releases the unused capacity.
    tx.db.prepare("UPDATE debits SET status=? WHERE account=? AND request=?")
      .run(free + mock + judge ? "done" : "reversed", account, request);
    return;
  }
  tx.db.prepare("UPDATE debits SET status='reversed' WHERE account=? AND request=?")
    .run(account, request);
  post(tx, account, "refund:" + request, "refund", free, mock, judge);
}

// Only an authenticated learner action opens a wallet. Existing grants and
// old daily entries stay in the ledger without issuing another signup grant.
function activate(tx: Tx, id: string) {
  accountId(id);
  const { db, now } = tx;
  if (!db.prepare("SELECT 1 FROM ledger WHERE account=? AND kind='signup'").get(id)) {
    post(tx, id, "signup", "signup", welcomeCredits);
    db.prepare("INSERT INTO welcome_notices(account) VALUES (?)").run(id);
  }
  const expired = db.prepare("SELECT * FROM debits WHERE account=? AND status IN ('held','calling') AND until<=?")
    .all(id, now) as Hold[];
  for (const hold of expired) reverse(tx, hold);
  db.prepare("UPDATE topups SET status='expired' WHERE account=? AND status='pending' AND expires<=?")
    .run(id, now);
}

export function claimWelcome(id: string): boolean {
  return transaction(tx => {
    activate(tx, id);
    return tx.db.prepare("UPDATE welcome_notices SET claimed_at=? WHERE account=? AND claimed_at IS NULL")
      .run(tx.now, id).changes === 1;
  });
}

function budget({ db, day }: Tx) {
  const row = db.prepare(`
    SELECT enabled,cap,(SELECT coalesce(sum(amount),0) FROM spend WHERE day=?) used
    FROM settings WHERE id=1
  `).get(day) as { enabled: number; cap: number; used: number };
  return { enabled: Boolean(row.enabled), cap: row.cap, left: row.cap - row.used };
}

// A read-only estimate for the whole request. Actual provider calls still
// reserve their cost atomically, including after a budget change.
export function spendBlockReason(amountMicros: number, id?: string) {
  try {
    if (hosted() && !verifiedForSpend(id)) return "paused" as const;
    return transaction(tx => {
      const { enabled, left } = budget(tx);
      if (!enabled) return "paused" as const;
      if (left < amountMicros) return "budget" as const;
    }, true);
  } catch {
    return "storage" as const;
  }
}

export function spendEnabled(id?: string): boolean {
  return !spendBlockReason(1, id);
}

function checkBudget(tx: Tx, id: string, amount = 1) {
  if (hosted() && (!id || !verifiedForSpend(id)))
    throw new CreditError(403, "disabled", "Paid practice is paused.");
  const { enabled, left } = budget(tx);
  if (!enabled) throw new CreditError(403, "disabled", "Paid practice is paused.");
  if (left < amount) throw new CreditError(429, "budget", "Today's API budget is unavailable.");
}

// Keep the displayed balance tied to completed questions, but exclude
// credits committed to an open call when checking another activity.
function spendable({ db, now }: Tx, id: string, total: number) {
  const reserved = db.prepare(`
    SELECT coalesce(sum((CASE feature WHEN 'interview' THEN ? ELSE ? END) - free - mock - judge), 0) AS amount
    FROM debits WHERE account=? AND status='calling' AND until>?
      AND NOT EXISTS (SELECT 1 FROM ledger WHERE account=debits.account AND event='earned:' || debits.request)
  `).get(price.interview, price.voice, id, now);
  return Math.max(0, total - Number(reserved?.amount));
}

function snapshot(tx: Tx, id: string, enabled: boolean, legacy = false): Wallet {
  const welcomePending = !legacy && !!tx.db.prepare(
    "SELECT 1 FROM welcome_notices WHERE account=? AND claimed_at IS NULL"
  ).get(id);
  const admin = isCreditAdmin(id);
  const pending = legacy || admin ? null : tx.db.prepare(`
    SELECT request AS requestId,amount,created AS createdAt,expires AS expiresAt
    FROM topups WHERE account=? AND status='pending' AND expires>?
  `).get(id, tx.now) as Wallet["pending"] | undefined;
  const { free, mock, judge, claimed, consumed } = balance(tx, id);
  const history = tx.db.prepare(`
    SELECT at,kind,free+mock+judge delta,
      CASE WHEN kind IN ('voice','interview') AND event GLOB 'voice:[1-6]:*'
        THEN CAST(substr(event,7,1) AS INTEGER) END AS question,
      sum(free+mock+judge) OVER (ORDER BY id) balance
    FROM ledger WHERE account=? AND free+mock+judge<>0 ORDER BY id DESC LIMIT 40
  `).all(id) as CreditEntry[];
  return {
    welcomePending, pending: pending ?? null,
    free, mock, judge, balance: free + mock + judge, spendable: spendable(tx, id, free + mock + judge),
    remaining: admin ? topUpLimit : Math.max(0, topUpLimit - claimed),
    history, consumed, enabled,
  };
}

function readWallet(tx: Tx, id: string) {
  const { enabled, left } = budget(tx);
  return snapshot(tx, id, enabled && left > 0 && (!hosted() || verifiedForSpend(id)));
}

export function wallet(id: string): Wallet {
  return transaction(tx => {
    activate(tx, id);
    return readWallet(tx, id);
  });
}

function checkAllowance(tx: Tx, id: string, amount: number) {
  if (balance(tx, id).claimed + amount > topUpLimit) {
    throw new CreditError(409, "limit", "This request exceeds your remaining credit allowance.");
  }
}

export function requestTopUp(id: string, amount: number, request: string): Wallet {
  requestId(request);
  if (!Number.isInteger(amount) || amount < 1 || amount > topUpLimit) badInput();
  return transaction(tx => {
    activate(tx, id);
    const { db, now } = tx;
    // Retries never create a fresh request or extend its deadline. Also
    // recognize IDs already redeemed under the old instant top-up flow.
    const admin = isCreditAdmin(id);
    const prior = db.prepare("SELECT amount,status FROM topups WHERE account=? AND request=?").get(id, request)
      ?? db.prepare("SELECT mock AS amount FROM ledger WHERE account=? AND event IN (?,?)")
        .get(id, "mock:" + request, "admin:" + request);
    if (prior) {
      if (prior.amount !== amount) badInput();
      if (!admin || prior.status !== "pending") return readWallet(tx, id);
    }
    if (admin) {
      // Promotion never grants credits on a read. An explicit claim either
      // redeems a matching pending request or supersedes it, never both.
      db.prepare(`UPDATE topups SET status=CASE WHEN request=? THEN 'approved' ELSE 'declined' END,
        reviewed_at=?,reviewer=? WHERE account=? AND status='pending'`).run(request, now, id, id);
      // Spend these through the normal top-up bucket. The distinct event
      // kind keeps admin grants out of the lifetime learner allowance.
      post(tx, id, "admin:" + request, "admin", 0, amount);
      return readWallet(tx, id);
    }
    if (db.prepare("SELECT 1 FROM topups WHERE account=? AND status='pending'").get(id))
      throw new CreditError(409, "pending", "A request is already pending.");
    checkAllowance(tx, id, amount);
    db.prepare(`INSERT INTO topups(account,request,amount,created,expires,status)
      VALUES (?,?,?,?,?,'pending')`).run(id, request, amount, now, now + requestLifetime);
    return readWallet(tx, id);
  });
}

export function reviewTopUp(id: string, request: string, action: "approve" | "decline", reviewer: string) {
  accountId(reviewer);
  accountId(id);
  requestId(request);
  if (action !== "approve" && action !== "decline") badInput();
  transaction(tx => {
    const { db, now } = tx;
    const row = db.prepare("SELECT status,amount,expires FROM topups WHERE account=? AND request=?")
      .get(id, request);
    if (!row) throw new CreditError(404, "missing", "Request not found.");
    const status = action === "approve" ? "approved" : "declined";
    if (row.status === status) return;
    if (isCreditAdmin(id) || row.status !== "pending" || Number(row.expires) <= now)
      throw new CreditError(409, "inactive", "This request is no longer pending.");
    if (action === "approve") {
      // Keep the original ledger bucket so past demo credits count towards
      // the same lifetime cap even after the learner has spent the balance.
      const amount = Number(row.amount);
      checkAllowance(tx, id, amount);
      post(tx, id, "mock:" + request, "mock", 0, amount);
    }
    db.prepare("UPDATE topups SET status=?,reviewed_at=?,reviewer=? WHERE account=? AND request=?")
      .run(status, now, reviewer, id, request);
  });
}

export function provisionJudge(id: string): void {
  accountId(id);
  transaction(tx => post(tx, id, "judge", "judge", 0, 0, 30));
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

export function beginDebit(id: string, request: string, feature: DebitFeature, earnedInterview = false): void {
  if (feature !== "voice" && feature !== "evaluation" && feature !== "interview") badInput();
  if (earnedInterview && feature !== "interview") badInput();
  transaction(tx => {
    activate(tx, id);
    if (findHold(tx, id, request))
      throw new CreditError(409, "duplicate", "This practice attempt has already started.");
    checkBudget(tx, id);
    const failures = tx.db.prepare(`
      SELECT count(DISTINCT s.request) total FROM spend s JOIN debits d
        ON d.account=s.account AND d.request=s.request
      WHERE s.account=? AND s.day=? AND s.amount>0 AND d.status='reversed'
    `).get(id, tx.day);
    if (Number(failures?.total) >= 3)
      throw new CreditError(429, "attempts", "Try guided practice or return tomorrow.");
    const funds = balance(tx, id);
    const cost = earnedInterview ? 0 : price[feature];
    if (spendable(tx, id, funds.free + funds.judge + funds.mock) < cost)
      throw new CreditError(402, "insufficient", "You need more LoopCredits for this activity.");
    if (feature === "voice" || feature === "interview") {
      tx.db.prepare("INSERT INTO debits(account,request,feature,status,free,mock,judge,until) VALUES (?,?,?,'calling',0,0,0,?)")
        .run(id, request, feature, tx.now + holdDuration);
      // Pin the price to this call, including retries. Zero-value events are
      // private bookkeeping and never appear in the learner's wallet history.
      if (earnedInterview) post(tx, id, "earned:" + request, "interview", 0);
      return;
    }
    const free = Math.min(cost, funds.free);
    const judge = Math.min(cost - free, funds.judge);
    const mock = cost - free - judge;
    tx.db.prepare(`INSERT INTO debits(account,request,feature,status,free,mock,judge,until)
      VALUES (?,?,?,'held',?,?,?,?)`).run(id, request, feature, free, mock, judge, tx.now + holdDuration);
    post(tx, id, "start:" + request, feature, -free, -mock, -judge);
  });
}

// Only the last score and attempt count persist. Transcripts, coaching and
// voice clips stay out of the database, including the admin ledger.
export function lastInterview(account: string, track: string) {
  return transaction(({ db }) => db.prepare(
    "SELECT score, attempts FROM interview_results WHERE account=? AND track=?"
  ).get(account, track) as { score: number; attempts: number } | undefined);
}

// Paid calls settle one credit per answer. Earned calls still record every
// turn for sequencing and deduplication, without moving any credits.
export function chargeVoiceQuestion(
  id: string, request: string, question: number,
  interview?: { track: string; score?: number },
): void {
  const feature = interview ? "interview" : "voice";
  const last = price[feature];
  if (!Number.isInteger(question) || question < 1 || question > last) badInput();
  transaction(tx => {
    const call = findHold(tx, id, request);
    if (!call || call.feature !== feature) inactive();
    const event = "voice:" + question + ":" + request;
    const recorded = tx.db.prepare("SELECT 1 FROM ledger WHERE account=? AND event=?");
    if (recorded.get(id, event)) return;
    if (call.status !== "calling" || call.until <= tx.now) inactive();
    const earned = interview && recorded.get(id, "earned:" + request);
    let free = 0, judge = 0, mock = 0;
    if (earned) {
      if (question > 1 && !recorded.get(id, "voice:" + (question - 1) + ":" + request)) inactive();
    } else {
      if (call.free + call.judge + call.mock !== question - 1) inactive();
      const funds = balance(tx, id);
      free = Number(funds.free > 0);
      judge = Number(!free && funds.judge > 0);
      mock = 1 - free - judge;
      if (mock > funds.mock) inactive();
    }
    post(tx, id, event, feature, -free, -mock, -judge);
    if (interview && question === last) {
      const { score, track } = interview;
      if (score === undefined || !Number.isInteger(score) || score < 0 || score > 100) badInput();
      tx.db.prepare(`INSERT INTO interview_results(account,track,attempts,score) VALUES (?,?,1,?)
        ON CONFLICT(account,track) DO UPDATE SET attempts=attempts+1, score=excluded.score`)
        .run(id, track, score);
    }
    tx.db.prepare("UPDATE debits SET free=free+?, judge=judge+?, mock=mock+?, status=?, until=? WHERE account=? AND request=?")
      .run(free, judge, mock, question === last ? "done" : "calling", tx.now + holdDuration, id, request);
  });
}

function isActive(hold: Hold) {
  return hold.status === (hold.feature === "evaluation" ? "held" : "calling");
}

function activeHold(tx: Tx, id: string, request: string, feature: DebitFeature) {
  const hold = findHold(tx, id, request);
  if (!hold || !isActive(hold) || hold.until <= tx.now || hold.feature !== feature) inactive();
  tx.db.prepare("UPDATE debits SET until=? WHERE account=? AND request=?")
    .run(tx.now + holdDuration, id, request);
  return hold;
}

export function requireDebit(id: string, request: string, feature: DebitFeature): void {
  transaction(tx => {
    activeHold(tx, id, request, feature);
    checkBudget(tx, id);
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
    if (hold?.status === "held" || hold?.status === "calling") reverse(tx, hold);
  });
}

function countProviderCall(tx: Tx, id: string, request: string, feature: DebitFeature) {
  const hold = findHold(tx, id, request);
  if (!hold || hold.feature !== feature || hold.until <= tx.now) inactive();
  if (hold.calls >= maxCalls[feature])
    throw new CreditError(429, "retry", "This attempt has reached the voice retry limit.");
  // One private reply can be synthesized right after the completed evaluation.
  const replay = feature === "evaluation" && hold.status === "done" && !hold.replay;
  if (!replay && !isActive(hold)) inactive();
  tx.db.prepare("UPDATE debits SET calls=calls+1,replay=?,until=? WHERE account=? AND request=?")
    .run(Number(replay), replay ? hold.until : tx.now + holdDuration, id, request);
}

function money(value: number) {
  if (!Number.isSafeInteger(value) || value < 0 || value > 1_000_000 * micros) badInput();
}

// Both stores permit only letters, digits, dots, underscores, colons and
// hyphens in a debit key. A slash reserves a separate namespace for services
// that use the provider budget without charging a learner's wallet.
const services = {
  dictate: { group: "voice", limit: 6 },
  translation: { group: "evaluation", limit: 30 },
} as const;

export function spendEntry({ userId, feature, requestId: request }: SpendContext, amountMicros: number) {
  accountId(userId);
  money(amountMicros);
  if (!amountMicros || !features.includes(feature)) badInput();
  if (feature === "dictate" || feature === "translation") {
    if (request !== undefined) badInput();
    return { kind: "service", group: services[feature].group, request: feature + "/" + randomUUID() } as const;
  }
  if (feature === "podcast") return { kind: "podcast", group: feature, request: null } as const;
  if (!request) badInput();
  return { kind: "debit", group: feature, request } as const;
}

// Use identical classification for both daily limits and usage reports.
export function spendFeatureSql(column: "request" | "request_id") {
  return `CASE
    WHEN feature='voice' AND ${column} LIKE 'dictate/%' THEN 'dictate'
    WHEN feature='evaluation' AND ${column} LIKE 'translation/%' THEN 'translation'
    ELSE feature END`;
}

export function checkServiceLimit(feature: CreditFeature, count: number) {
  if (feature !== "dictate" && feature !== "translation") badInput();
  if (!Number.isSafeInteger(count) || count < 0) throw new Error("Invalid service count");
  if (count >= services[feature].limit)
    throw new CreditError(429, "attempts", "Daily limit reached. Try again tomorrow.");
}

export function reserveSpend(context: SpendContext, amountMicros: number): string {
  const { userId: id, feature } = context;
  const entry = spendEntry(context, amountMicros);
  return transaction(tx => {
    checkBudget(tx, id, amountMicros);
    if (entry.kind === "debit") countProviderCall(tx, id, entry.request, entry.group);
    if (entry.kind === "service") {
      const row = tx.db.prepare(`SELECT count(*) AS calls FROM spend
        WHERE account=? AND day=? AND ${spendFeatureSql("request")}=?`).get(id, tx.day, feature);
      checkServiceLimit(feature, Number(row?.calls));
    }
    const reservation = randomUUID();
    tx.db.prepare("INSERT INTO spend(id,account,feature,request,day,amount) VALUES (?,?,?,?,?,?)")
      .run(reservation, id, entry.group, entry.request, tx.day, amountMicros);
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
  const uniqueIds = [...new Set(ids)];
  const adminIds = uniqueIds.filter(isCreditAdmin);
  // A first visit to /admin must not create a database or activate accounts.
  if (!statSync(join(dataDirectory(), "credits.sqlite"), { throwIfNoEntry: false })) {
    const empty = features.map(feature => ({ feature, spentToday: 0, spentMonth: 0 }));
    return {
      day: indiaDay(Date.now()), enabled: false, dailyLimit: 0, available: 0, consumed: 0,
      spentToday: 0, spentMonth: 0, savingsToday: 0, savingsMonth: 0, cacheHits: 0,
      users: [], requests: [], features: empty,
      adminUsage: adminIds.length ? { spentToday: 0, spentMonth: 0, claimed: 0, features: empty } : undefined,
    };
  }
  return transaction(tx => {
    const { day, db } = tx;
    const { enabled, cap, left } = budget(tx);
    const month = day.slice(0, 7) + "-01";
    const totals = db.prepare(`
      SELECT coalesce(sum(CASE WHEN day=? THEN amount END),0) today,coalesce(sum(amount),0) month
      FROM spend WHERE day BETWEEN ? AND ?
    `);
    const perAccount = db.prepare(totals.sourceSQL + " AND account=?");
    const perFeature = db.prepare(totals.sourceSQL + ` AND ${spendFeatureSql("request")}=?`);
    const amounts = (row: Record<string, unknown>) => ({
      spentToday: Number(row.today) / micros,
      spentMonth: Number(row.month) / micros,
    });
    const legacy = !db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='topups'").get();
    const active = db.prepare("SELECT 1 FROM ledger WHERE account=? AND kind='signup'");
    const users = uniqueIds.filter(id => active.get(id)).map(id => ({
      id, ...snapshot(tx, id, enabled && left > 0, legacy),
      ...amounts(perAccount.get(day, month, day, id)!),
    }));
    const requests = users.flatMap(({ id, pending }) => pending ? [{ id, ...pending }] : [])
      .sort((a, b) => a.createdAt - b.createdAt);
    const usage = features.map(feature => ({
      feature, ...amounts(perFeature.get(day, month, day, feature)!),
    }));
    // Budget-only services can incur API costs before an account opens a wallet.
    // Count the same spend rows as the global totals, including reservations.
    let adminUsage: CreditReport["adminUsage"];
    if (adminIds.length) {
      const inAdmins = " AND account IN (" + adminIds.map(() => "?").join(",") + ")";
      const byFeature = db.prepare(perFeature.sourceSQL + inAdmins);
      const claims = db.prepare(
        "SELECT coalesce(sum(mock),0) amount FROM ledger WHERE kind='admin'" + inAdmins,
      ).get(...adminIds);
      adminUsage = {
        ...amounts(db.prepare(totals.sourceSQL + inAdmins).get(day, month, day, ...adminIds)!),
        claimed: Number(claims?.amount),
        features: features.map(feature => ({
          feature, ...amounts(byFeature.get(day, month, day, feature, ...adminIds)!),
        })),
      };
    }
    const cache = db.prepare(`
      SELECT coalesce(sum(CASE WHEN day=? THEN amount END),0) today,
        coalesce(sum(amount),0) month, coalesce(sum(hits),0) hits
      FROM savings WHERE day BETWEEN ? AND ?
    `).get(day, month, day)!;
    return {
      day, enabled, dailyLimit: cap / micros, users, requests, features: usage, adminUsage,
      ...amounts(totals.get(day, month, day)!),
      savingsToday: Number(cache.today) / micros,
      savingsMonth: Number(cache.month) / micros,
      cacheHits: Number(cache.hits),
      available: users.reduce((n, u) => n + u.balance, 0),
      consumed: users.reduce((n, u) => n + u.consumed, 0),
    };
  }, true);
}
