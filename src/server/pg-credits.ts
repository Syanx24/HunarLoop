import "server-only";

import { creditFeatures as features, minimumCredits as price, type CreditEntry, type CreditFeature, type CreditReport, type DebitFeature, type Wallet } from "@/lib/credits";
import { isCreditAdmin } from "./admin-access";
import { checkServiceLimit, CreditError, spendEntry, spendFeatureSql, type SpendContext } from "./credits";
import { transaction, type Db } from "./postgres";

const micros = 1_000_000;
const maxCalls = { voice: 15, evaluation: 6, interview: 3 * price.interview + 6 };
const topUpLimit = 10;

function invalid(): never {
  throw new CreditError(400, "invalid", "Check the LoopCredits request.");
}

function inactive(): never {
  throw new CreditError(409, "inactive", "This practice attempt is no longer active.");
}

function disabled(): never {
  throw new CreditError(403, "disabled", "Paid practice is paused.");
}

function money(value: number) {
  if (!Number.isSafeInteger(value) || value < 0 || value > 1_000_000 * micros) invalid();
}

function debitKey(key: string) {
  if (typeof key !== "string" || !/^[a-zA-Z0-9._:-]{1,128}$/.test(key)) invalid();
}

// PostgreSQL uuid keys are case-insensitive. Canonicalize before also using them
// in the text ledger, so an alternate spelling cannot repeat an approved grant.
function topUpKey(key: string) {
  if (typeof key !== "string" || !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(key)) invalid();
  return key.toLowerCase();
}

async function billing<T>(run: (db: Db) => Promise<T>): Promise<T> {
  try {
    return await transaction(run);
  } catch (e) {
    if (e instanceof CreditError) throw e;
    throw new CreditError(503, "storage", "LoopCredits are temporarily unavailable.");
  }
}

// Serialize wallet changes per owner. A provider reservation always locks the
// account before settings. No transaction ever spans a call to an AI service.
async function lockAccount(db: Db, id: string, allowBlocked = false) {
  const { rows } = await db.query<{ blocked: boolean }>(`
    select a.blocked from accounts a join auth.users u on u.id=a.auth_user_id
    where a.account_id=$1 and u.email_confirmed_at is not null and u.deleted_at is null
      and (u.banned_until is null or u.banned_until<=clock_timestamp())
    for no key update of a`, [id]);
  if (!rows[0] || (rows[0].blocked && !allowBlocked)) disabled();
}

function account<T>(id: string, run: (db: Db) => Promise<T>) {
  return billing(async db => {
    await lockAccount(db, id);
    return run(db);
  });
}

// Use a new statement AFTER acquiring the settings lock under READ COMMITTED.
// This includes the previous worker's committed reservation, even when unsettled.
async function budget(db: Db, lock = false) {
  if (lock) await db.query("select id from settings where id=1 for update");
  const { rows: [row] } = await db.query<{ enabled: boolean; cap: string; used: string; day: string }>(`
    with boundary as (select (clock_timestamp() at time zone 'Asia/Kolkata')::date as day)
    select enabled,cap_micros as cap,b.day::text as day,
      (select coalesce(sum(amount_micros),0) from spend s where s.day=b.day) as used
    from settings cross join boundary b where id=1`);
  if (!row) throw new Error("Missing budget settings");
  const cap = Number(row.cap);
  const used = Number(row.used);
  money(cap);
  if (!Number.isSafeInteger(used) || used < 0) throw new Error("Invalid spend total");
  return { day: row.day, enabled: row.enabled, cap, left: cap - used };
}

async function checkBudget(db: Db, reservation?: number) {
  const value = await budget(db, reservation !== undefined);
  if (!value.enabled) disabled();
  if (value.left < (reservation ?? 1)) {
    throw new CreditError(429, "budget", "Today's API budget is unavailable.");
  }
  return value.day;
}

export async function spendBlockReason(amountMicros: number, id?: string) {
  if (!id) return "paused" as const;
  try {
    return await account(id, async db => {
      money(amountMicros);
      const { enabled, left } = await budget(db);
      if (!enabled) return "paused" as const;
      if (left < amountMicros) return "budget" as const;
    });
  } catch (e) {
    return e instanceof CreditError && e.code === "disabled" ? "paused" as const : "storage" as const;
  }
}

export async function spendEnabled(id?: string) {
  return !(await spendBlockReason(1, id));
}

async function activate(db: Db, id: string) {
  // Grant once and only open a notice for a newly issued grant. Release expired
  // calls without returning settled answers. Only evaluations have upfront holds.
  await db.query(`
    with grant_row as (
      insert into ledger(account_id,event,kind,free) values ($1,'signup','signup',20)
      on conflict do nothing returning account_id
    ), expired as (
      update debits set status=case when status='calling' and free+judge+mock>0 then 'done' else 'reversed' end
      where account_id=$1 and status in ('held','calling') and expires_at<=clock_timestamp()
      returning account_id,request_id,feature,free,judge,mock
    ), refunds as (
      insert into ledger(account_id,event,kind,free,judge,mock)
      select account_id,'refund:'||request_id,'refund',free,judge,mock from expired where feature='evaluation'
    ), stale as (
      update topups set status='expired' where account_id=$1 and status='pending' and expires_at<=clock_timestamp()
    )
    insert into welcome_notices(account_id) select account_id from grant_row`, [id]);
}

export function claimWelcome(id: string) {
  return account(id, async db => {
    await activate(db, id);
    return (await db.query("update welcome_notices set claimed_at=clock_timestamp() where account_id=$1 and claimed_at is null", [id])).rowCount === 1;
  });
}

type Balance = { free: number; judge: number; mock: number; claimed: number; consumed: number; reserved: number };
type Snapshot = Balance & {
  id: string; blocked: boolean; welcome: boolean; history: CreditEntry[];
  pending: string | null; amount: number; created_at: Date; expires_at: Date;
};

// These correlated aggregates use the ledger and debit account indexes. The same
// query returns all requested admin snapshots without per-user network calls.
const balances = `
  join lateral (
    select sum(free)::int as free,sum(mock)::int as mock,sum(judge)::int as judge,
      sum(case when kind='mock' then mock else 0 end)::int as claimed
    from ledger where account_id=a.account_id having bool_or(kind='signup')
  ) b on true
  join lateral (
    select coalesce(sum(free+mock+judge),0)::int as consumed,
      coalesce(sum((case feature when 'interview' then $2::int else $3::int end)-free-mock-judge)
        filter (where status='calling' and expires_at>statement_timestamp()
          and not exists(select 1 from ledger l where l.account_id=debits.account_id
            and l.event='earned:'||debits.request_id)),0)::int as reserved
    from debits where account_id=a.account_id and status in ('calling','done')
  ) d on true`;

async function balance(db: Db, id: string) {
  const { rows: [row] } = await db.query<Balance>(
    "select b.*,d.* from accounts a " + balances + " where a.account_id=$1",
    [id, price.interview, price.voice]);
  if (!row) inactive();
  return row;
}

async function snapshots(db: Db, ids: string[], enabled: boolean) {
  const { rows } = await db.query<Snapshot>(`
    select a.account_id as id,a.blocked,b.*,d.*,t.request_id as pending,t.amount,t.created_at,t.expires_at,
      exists(select 1 from welcome_notices where account_id=a.account_id and claimed_at is null) as welcome,
      (select json_agg(h) from (
        select floor(extract(epoch from at_time)*1000)::bigint as "at",kind,free+mock+judge as delta,
          case when kind in ('voice','interview') and event ~ '^voice:[1-6]:' then substring(event,7,1)::int end as question,
          sum(free+mock+judge) over(order by id) as balance
        from ledger where account_id=a.account_id and free+mock+judge<>0 order by id desc limit 40
      ) h) as history
    from accounts a ${balances}
    left join topups t on t.account_id=a.account_id and t.status='pending' and t.expires_at>statement_timestamp()
    where a.account_id=any($1::text[])`, [ids, price.interview, price.voice]);
  const wallets = new Map<string, Wallet>();
  for (const row of rows) {
    const { id, free, mock, judge, consumed } = row;
    const total = free + mock + judge;
    const admin = isCreditAdmin(id);
    wallets.set(id, {
      free, mock, judge, consumed, balance: total, spendable: Math.max(0, total - row.reserved),
      remaining: admin ? topUpLimit : Math.max(0, topUpLimit - row.claimed),
      welcomePending: row.welcome, enabled: enabled && !row.blocked, history: row.history ?? [],
      pending: !row.pending || admin ? null : {
        requestId: row.pending, amount: row.amount, createdAt: row.created_at.getTime(), expiresAt: row.expires_at.getTime(),
      },
    });
  }
  return wallets;
}

async function readWallet(db: Db, id: string) {
  const { enabled, left } = await budget(db);
  const wallet = (await snapshots(db, [id], enabled && left > 0)).get(id);
  if (!wallet) inactive();
  return wallet;
}

export function wallet(id: string) {
  return account(id, async db => {
    await activate(db, id);
    return readWallet(db, id);
  });
}

async function allowance(db: Db, id: string, amount: number) {
  if ((await balance(db, id)).claimed + amount > topUpLimit) {
    throw new CreditError(409, "limit", "This request exceeds your remaining credit allowance.");
  }
}

export async function requestTopUp(id: string, amount: number, request: string) {
  const key = topUpKey(request);
  if (!Number.isInteger(amount) || amount < 1 || amount > topUpLimit) invalid();
  return account(id, async db => {
    await activate(db, id);
    const admin = isCreditAdmin(id);
    const { rows: [prior] } = await db.query<{ amount: number; status: string }>(`
      select amount,status from topups where account_id=$1 and request_id=$2::uuid
      union all
      select mock,'claimed' from ledger where account_id=$1 and event in ($3,$4)`,
      [id, key, "mock:" + key, "admin:" + key]);
    if (prior) {
      if (prior.amount !== amount) invalid();
      if (!admin || prior.status !== "pending") return readWallet(db, id);
    }
    if (admin) {
      await db.query(`
        update topups set status=case when request_id=$2 then 'approved' else 'declined' end,
          reviewed_at=clock_timestamp(),reviewer=$1
        where account_id=$1 and status='pending'`, [id, key]);
      await db.query("insert into ledger(account_id,event,kind,mock) values ($1,$2,'admin',$3)", [id, "admin:" + key, amount]);
    } else {
      const pending = await db.query("select 1 from topups where account_id=$1 and status='pending'", [id]);
      if (pending.rows.length) throw new CreditError(409, "pending", "A request is already pending.");
      await allowance(db, id, amount);
      await db.query("insert into topups(account_id,request_id,amount) values ($1,$2,$3)", [id, key, amount]);
    }
    return readWallet(db, id);
  });
}

export async function reviewTopUp(id: string, request: string, action: "approve" | "decline", reviewer: string) {
  const key = topUpKey(request);
  if (!isCreditAdmin(reviewer)) disabled();
  if (action !== "approve" && action !== "decline") invalid();
  return account(reviewer, async db => {
    if (isCreditAdmin(id)) inactive();
    await lockAccount(db, id, action === "decline");
    const status = action === "approve" ? "approved" : "declined";
    const { rows: [row] } = await db.query<{ amount: number; status: string }>(`
      select amount,status from topups where account_id=$1 and request_id=$2`, [id, key]);
    if (!row) throw new CreditError(404, "missing", "Request not found.");
    if (row.status === status) return;
    if (action === "approve") await allowance(db, id, row.amount);
    const decision = await db.query(`
      update topups set reviewed_at=clock_timestamp(), reviewer=$3, status=$4
      where account_id=$1 and request_id=$2 and status='pending' and expires_at>clock_timestamp()`,
      [id, key, reviewer, status]);
    if (decision.rowCount !== 1) inactive();
    if (action === "approve") {
      await db.query("insert into ledger(account_id,event,kind,mock) values ($1,$2,'mock',$3)", [id, "mock:" + key, row.amount]);
    }
  });
}

export function provisionJudge(id: string) {
  return account(id, async db => {
    await db.query(`insert into ledger(account_id,event,kind,judge) values ($1,'judge','judge',30)
      on conflict (account_id,event) do nothing`, [id]);
  });
}

export async function configureCredits(enabled: boolean, dailyLimit: number) {
  const paise = Math.round(dailyLimit * 100);
  if (typeof enabled !== "boolean" || !Number.isSafeInteger(paise) || paise < 0 ||
    paise > 100_000_000 || paise / 100 !== dailyLimit) invalid();
  return billing(async db => {
    const result = await db.query("update settings set enabled=$1,cap_micros=$2 where id=1", [enabled, paise * 10_000]);
    if (result.rowCount !== 1) throw new Error("Missing budget settings");
  });
}

type Hold = {
  feature: DebitFeature; status: "calling" | "held" | "reversed" | "done";
  active: boolean; calls: number; replay: boolean; charged: number;
};

async function hold(db: Db, id: string, request: string) {
  debitKey(request);
  const { rows } = await db.query<Hold>(`
    select feature,status,calls,replay,expires_at>clock_timestamp() as active,free+mock+judge as charged
    from debits where account_id=$1 and request_id=$2`, [id, request]);
  return rows[0] as Hold | undefined;
}

function allocate(funds: Balance, cost: number) {
  const free = Math.min(cost, funds.free);
  const judge = Math.min(cost - free, funds.judge);
  const mock = cost - free - judge;
  if (mock > funds.mock || free < 0 || judge < 0) inactive();
  return { free, mock, judge };
}

export async function beginDebit(id: string, request: string, feature: DebitFeature, earnedInterview = false) {
  if (feature !== "voice" && feature !== "interview" && feature !== "evaluation") invalid();
  return account(id, db => beginDebitTx(db, id, request, feature, earnedInterview));
}

async function beginDebitTx(db: Db, id: string, request: string, feature: DebitFeature, earnedInterview = false) {
  if (earnedInterview && feature !== "interview") invalid();
  await activate(db, id);
  if (await hold(db, id, request)) {
    throw new CreditError(409, "duplicate", "This practice attempt has already started.");
  }
  const day = await checkBudget(db);
  const { rows: [failed] } = await db.query<{ attempts: number }>(`
    select count(distinct s.request_id)::int as attempts from spend s
    join debits d using (account_id,request_id)
    where s.account_id=$1 and s.day=$2 and s.amount_micros>0 and d.status='reversed'`, [id, day]);
  if (failed.attempts >= 3) throw new CreditError(429, "attempts", "Try guided practice or return tomorrow.");
  const funds = await balance(db, id);
  if (!earnedInterview && funds.free + funds.mock + funds.judge - funds.reserved < price[feature]) {
    throw new CreditError(402, "insufficient", "You need more LoopCredits for this activity.");
  }
  const upfront = feature === "evaluation";
  const { free, mock, judge } = allocate(funds, upfront ? price[feature] : 0);
  await db.query(`
    insert into debits(account_id,request_id,feature,status,free,mock,judge,expires_at)
    values ($1,$2,$3,$4,$5,$6,$7,clock_timestamp()+interval '20 minutes')`,
    [id, request, feature, upfront ? "held" : "calling", free, mock, judge]);
  // Freeze the server's earned price at start, including across worker changes.
  // Zero-value entries stay out of wallet history and never reserve credits.
  if (earnedInterview) {
    await db.query("insert into ledger(account_id,event,kind) values ($1,$2,'interview')", [id, "earned:" + request]);
  } else if (upfront) {
    await db.query(`
      insert into ledger(account_id,event,kind,free,mock,judge) values ($1,$2,$3,$4,$5,$6)`,
      [id, "start:" + request, feature, -free, -mock, -judge]);
  }
}

export function lastInterview(id: string, track: string) {
  return account(id, async db => {
    const { rows } = await db.query<{ score: number; attempts: number }>(
      "select score,attempts from interview_results where account_id=$1 and track=$2", [id, track]);
    return rows.at(0);
  });
}

export async function chargeVoiceQuestion(
  id: string, request: string, question: number, interview?: { track: string; score?: number },
) {
  return account(id, db => chargeVoiceQuestionTx(db, id, request, question, interview));
}

async function chargeVoiceQuestionTx(
  db: Db,
  id: string, request: string, question: number, interview?: { track: string; score?: number },
) {
  const feature = interview ? "interview" : "voice";
  const last = price[feature];
  if (!Number.isInteger(question) || question < 1 || question > last) invalid();
  const attempt = await hold(db, id, request);
  if (!attempt || attempt.feature !== feature) inactive();
  const event = "voice:" + question + ":" + request;
  // Earned answers have no monetary counter. Read the exact event keys for
  // this request under the same account lock used for committing the turn.
  let earned = false;
  let answered = attempt.charged;
  if (interview && !answered) {
    const marker = "earned:" + request;
    const turns = Array.from({ length: last }, (_, i) => "voice:" + (i + 1) + ":" + request);
    const { rows } = await db.query<{ event: string }>(
      "select event from ledger where account_id=$1 and event=any($2::text[])", [id, [marker, ...turns]]);
    earned = rows.some(row => row.event === marker);
    if (earned) answered = rows.length - 1;
  }
  // Only already committed, sequential turns can be retried at no cost.
  if (answered >= question) return;
  if (attempt.status !== "calling" || !attempt.active || answered !== question - 1) inactive();
  const { free, mock, judge } = earned ? { free: 0, mock: 0, judge: 0 } : allocate(await balance(db, id), 1);
  await db.query(`insert into ledger(account_id,event,kind,free,mock,judge)
    values ($1,$2,$3,$4,$5,$6)`, [id, event, feature, -free, -mock, -judge]);
  if (interview && question === last) {
    const { track, score } = interview;
    if (score === undefined || !Number.isInteger(score) || score < 0 || score > 100 || !track) invalid();
    await db.query(`insert into interview_results(account_id,track,attempts,score) values ($1,$2,1,$3)
      on conflict(account_id,track) do update set attempts=interview_results.attempts+1, score=excluded.score`,
      [id, track, score]);
  }
  await db.query(`update debits set free=free+$3,mock=mock+$4,judge=judge+$5,status=$6,
    expires_at=clock_timestamp()+interval '20 minutes' where account_id=$1 and request_id=$2`,
    [id, request, free, mock, judge, question === last ? "done" : "calling"]);
}

// Serialize call starts and turn commits with wallet changes. The roleplay
// callback may throw its own safe 409/410 error, which must reach its route.
export function voiceTransaction<T>(id: string, request: string, run: (db: Db, debit: {
  begin(feature: "voice" | "interview", earnedInterview?: boolean): Promise<void>;
  charge(question: number, interview?: { track: string; score?: number }): Promise<void>;
  reverse(): Promise<void>;
}) => Promise<T>) {
  return transaction(async db => {
    await lockAccount(db, id);
    return run(db, {
      begin: (feature, earnedInterview) => beginDebitTx(db, id, request, feature, earnedInterview),
      charge: (question, interview) => chargeVoiceQuestionTx(db, id, request, question, interview),
      reverse: () => reverseDebitTx(db, id, request),
    });
  });
}

export function requireDebit(id: string, request: string, feature: DebitFeature) {
  return account(id, db => requireDebitTx(db, id, request, feature));
}

async function requireDebitTx(db: Db, id: string, request: string, feature: DebitFeature) {
  const result = await db.query(`
    update debits set expires_at=clock_timestamp()+interval '20 minutes'
    where account_id=$1 and request_id=$2 and feature=$3 and status=$4 and expires_at>clock_timestamp()`,
    [id, request, feature, feature === "evaluation" ? "held" : "calling"]);
  if (result.rowCount !== 1) inactive();
  await checkBudget(db);
}

export function finishDebit(id: string, request: string) {
  return account(id, db => finishDebitTx(db, id, request));
}

async function finishDebitTx(db: Db, id: string, request: string) {
  const attempt = await hold(db, id, request);
  if (attempt?.status === "done") return;
  if (attempt?.status !== "held" || !attempt.active) inactive();
  await db.query(`update debits set status='done', expires_at=clock_timestamp()+interval '5 minutes'
    where account_id=$1 and request_id=$2`, [id, request]);
}

export function reverseDebit(id: string, request: string) {
  // A blocked account can still release a failed hold. Provider costs are retained.
  return billing(async db => {
    await lockAccount(db, id, true);
    return reverseDebitTx(db, id, request);
  });
}

async function reverseDebitTx(db: Db, id: string, request: string) {
  await db.query(`
    with closed as (
      update debits set status=case when status='calling' and free+mock+judge>0 then 'done' else 'reversed' end
      where account_id=$1 and request_id=$2 and status in ('held','calling')
      returning account_id,request_id,feature,free,judge,mock
    )
    insert into ledger(account_id,event,kind,free,judge,mock)
    select account_id,'refund:'||request_id,'refund',free,judge,mock from closed where feature='evaluation'`,
    [id, request]);
}

// Keep a step's lease, cached feedback and credit state in one transaction.
// The supplied operations are scoped to the locked account and request.
export function evaluationTransaction<T>(id: string, request: string, run: (db: Db, debit: {
  begin(): Promise<void>;
  require(): Promise<void>;
  finish(): Promise<void>;
  reverse(): Promise<void>;
}) => Promise<T>) {
  return account(id, db => run(db, {
    begin: () => beginDebitTx(db, id, request, "evaluation"),
    require: () => requireDebitTx(db, id, request, "evaluation"),
    finish: () => finishDebitTx(db, id, request),
    reverse: () => reverseDebitTx(db, id, request),
  }));
}

async function countCall(db: Db, id: string, request: string, feature: DebitFeature) {
  const attempt = await hold(db, id, request);
  if (!attempt || attempt.feature !== feature || !attempt.active) inactive();
  if (attempt.calls >= maxCalls[feature]) throw new CreditError(429, "retry", "This attempt has reached the voice retry limit.");
  const replay = feature === "evaluation" && attempt.status === "done" && !attempt.replay;
  if (!replay && attempt.status !== (feature === "evaluation" ? "held" : "calling")) inactive();
  await db.query(`update debits set calls=calls+1, replay=$3,
    expires_at=case when $3 then expires_at else clock_timestamp()+interval '20 minutes' end
    where account_id=$1 and request_id=$2`, [id, request, replay]);
}

export async function reserveSpend(context: SpendContext, amountMicros: number) {
  const { userId: id, feature } = context;
  const entry = spendEntry(context, amountMicros);
  return account(id, async db => {
    if (entry.kind === "debit") await countCall(db, id, entry.request, entry.group);
    // If this check fails, transaction rollback also restores retry capacity.
    const day = await checkBudget(db, amountMicros);
    if (entry.kind === "service") {
      const { rows: [row] } = await db.query<{ calls: number }>(`
        select count(*)::int as calls from spend
        where account_id=$1 and day=$2 and ${spendFeatureSql("request_id")}=$3`, [id, day, feature]);
      checkServiceLimit(feature, row.calls);
    }
    const { rows: [reservation] } = await db.query<{ id: string }>(`
      insert into spend(account_id,feature,request_id,day,amount_micros) values ($1,$2,$3,$4,$5) returning id`,
      [id, entry.group, entry.request, day, amountMicros]);
    return reservation.id;
  });
}

export async function settleSpend(id: string, actualMicros?: number) {
  if (actualMicros !== undefined) money(actualMicros);
  return billing(async db => {
    // Never re-open a settled reservation. Failed/unknown calls keep the full quote.
    await db.query("select id from settings where id=1 for update");
    await db.query(`update spend set amount_micros=coalesce($2,amount_micros), settled=true
      where id=$1 and not settled`, [id, actualMicros ?? null]);
  });
}

export async function recordSavings(amountMicros: number) {
  money(amountMicros);
  return billing(async db => {
    await db.query(`
      insert into savings(day,amount_micros,hits) values ((clock_timestamp() at time zone 'Asia/Kolkata')::date,$1,1)
      on conflict(day) do update set amount_micros=savings.amount_micros+excluded.amount_micros,hits=savings.hits+1`,
      [amountMicros]);
  });
}

type Totals = { today: number; month: number };
function spent(row?: Totals) {
  return { spentToday: (row?.today ?? 0) / micros, spentMonth: (row?.month ?? 0) / micros };
}

function add(totals: Map<string, Totals>, key: string, today: number, month: number) {
  const prev = totals.get(key);
  totals.set(key, { today: (prev?.today ?? 0) + today, month: (prev?.month ?? 0) + month });
}

export function creditReport(ids: string[]): Promise<CreditReport> {
  return billing(async db => {
    const { day, enabled, cap, left } = await budget(db);
    const month = day.slice(0, 7) + "-01";
    const uniqueIds = [...new Set(ids)];
    const adminIds = new Set(uniqueIds.filter(isCreditAdmin));
    const { rows } = await db.query<{ account_id: string | null; feature: CreditFeature; today: string; month: string }>(`
      select account_id,${spendFeatureSql("request_id")} as feature,
        coalesce(sum(amount_micros) filter (where day=$1),0) as today,sum(amount_micros) as month
      from spend where day between $2 and $1 group by 1,2`, [day, month]);
    const totals = new Map<string, Totals>();
    for (const row of rows) {
      const today = Number(row.today), monthly = Number(row.month);
      add(totals, "all", today, monthly);
      add(totals, row.feature, today, monthly);
      if (row.account_id) add(totals, row.account_id, today, monthly);
      if (row.account_id && adminIds.has(row.account_id)) {
        add(totals, "admin", today, monthly);
        add(totals, "admin:" + row.feature, today, monthly);
      }
    }
    const usage = (prefix = "") => features.map(feature => ({ feature, ...spent(totals.get(prefix + feature)) }));
    const { rows: [cache] } = await db.query<{ today: string; month: string; hits: string }>(`
      select coalesce(sum(amount_micros) filter(where day=$1),0) as today,
        coalesce(sum(amount_micros),0) as month,coalesce(sum(hits),0) as hits
      from savings where day between $2 and $1`, [day, month]);
    let adminUsage: CreditReport["adminUsage"];
    if (adminIds.size) {
      const { rows: [admin] } = await db.query<{ claimed: string }>(
        "select coalesce(sum(mock),0) as claimed from ledger where account_id=any($1::text[]) and kind='admin'", [[...adminIds]]);
      adminUsage = { ...spent(totals.get("admin")), claimed: Number(admin.claimed), features: usage("admin:") };
    }
    const wallets = await snapshots(db, uniqueIds, enabled && left > 0);
    const users = uniqueIds.flatMap(id => {
      const wallet = wallets.get(id);
      return wallet ? [{ id, ...wallet, ...spent(totals.get(id)) }] : [];
    });
    const requests = users.flatMap(({ id, pending }) => pending ? [{ id, ...pending }] : [])
      .sort((a, b) => a.createdAt - b.createdAt);
    return {
      day, enabled, dailyLimit: cap / micros, users, requests, features: usage(), adminUsage,
      ...spent(totals.get("all")),
      savingsToday: Number(cache.today) / micros, savingsMonth: Number(cache.month) / micros, cacheHits: Number(cache.hits),
      available: users.reduce((n, u) => n + u.balance, 0),
      consumed: users.reduce((n, u) => n + u.consumed, 0),
    };
  });
}
