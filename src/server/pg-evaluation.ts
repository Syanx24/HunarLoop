import "server-only";

import { randomUUID } from "node:crypto";
import type { Language } from "@/lib/scenario";
import { evaluationTransaction } from "./pg-credits";
import type { Db } from "./postgres";
import { seal, unseal } from "./private-state";

export type EvaluationPayload = { status: number; data: object | Uint8Array };
export type EvaluationStep = "prompt" | "transcribe" | "answer" | "reply";
type Request = {
  userId: string;
  requestId: string;
  language: Language;
  step: EvaluationStep;
  fingerprint: string;
  speechId?: string;
  configured: boolean;
};
type Receipts = {
  lease?: string;
  results?: Partial<Record<EvaluationStep, { fingerprint: string; sealed?: string }>>;
};
type Attempt = {
  state: "held" | "finished" | "closed";
  locale: string;
  expired: boolean;
  busy: boolean;
  fingerprints: Receipts;
};
type Claim = { payload: EvaluationPayload } | { lease: string; text?: string };

function denied(message: string, status = 409): EvaluationPayload {
  return { status, data: { error: message } };
}

async function find(db: Db, account: string, key: string) {
  const result = await db.query<Attempt>(`
    SELECT state, locale, fingerprints, expires_at<=clock_timestamp() AS expired,
      lease_until>clock_timestamp() AS busy
    FROM evaluation_attempts WHERE account_id=$1 AND request_id=$2 FOR UPDATE
  `, [account, key]);
  return result.rows.at(0);
}

// This lock and the wallet changes share a transaction. A cancellation can
// invalidate an outstanding lease, but never a successfully graded answer.
async function close(db: Db, id: string, key: string) {
  await db.query(`UPDATE evaluation_attempts
    SET state='closed', fingerprints='{}', lease_until=null
    WHERE account_id=$1 AND request_id=$2`, [id, key]);
}

export function cancelEvaluation(id: string, key: string) {
  return evaluationTransaction(id, key, async (db, debit) => {
    const current = await find(db, id, key);
    if (current?.state !== "held") return;
    await debit.reverse();
    await close(db, id, key);
  });
}

async function claim(input: Request): Promise<Claim> {
  const { userId: id, requestId: key, language, step, fingerprint } = input;
  return evaluationTransaction<Claim>(id, key, async (db, debit) => {
    // Never hold a database transaction across a network call. Rows and leases
    // expire independently so a dead worker cannot cause another paid retry.
    await db.query(`DELETE FROM evaluation_attempts WHERE expires_at<=now()
      AND (account_id,request_id)<>($1,$2)`, [id, key]);
    const row = await find(db, id, key);
    const reply = step === "reply";
    const stale = denied(reply ? "This audio has expired." : "Start a new evaluation.", reply ? 404 : 409);
    if (row?.expired || (row?.state === "held" && row.fingerprints.lease && !row.busy)) {
      if (row.state === "held") await debit.reverse();
      await close(db, id, key);
      return { payload: stale };
    }
    if (row && (row.locale !== language || row.state === "closed")) return { payload: stale };
    const receipts = row?.fingerprints ?? {};
    const earlier = receipts.results?.[step];
    if (earlier) {
      if (earlier.fingerprint !== fingerprint || !earlier.sealed) return { payload: stale };
      return { payload: { status: 200, data: unseal<object>(earlier.sealed) } };
    }
    // Audio never revokes a graded answer. If the speech worker disappeared,
    // leave feedback replayable until expiry without purchasing audio again.
    if (row?.busy) return { payload: denied("Wait until this step finishes.") };
    if (receipts.lease) return { payload: stale };
    if ((row?.state === "finished") !== reply) return { payload: stale };
    let text: string | undefined;
    if (reply) {
      const answer = receipts.results?.answer?.sealed;
      if (!answer) return { payload: stale };
      const saved = unseal<{ speechId: string; reply: string }>(answer);
      if (saved.speechId !== input.speechId || !saved.reply) return { payload: stale };
      text = saved.reply;
    }
    if (!input.configured) return { payload: denied("Live mode is unavailable. Use a free sample.", 503) };
    const hits = await db.query(`
      INSERT INTO rate_buckets(scope,bucket_key,hits,expires_at)
        VALUES ('practice_provider','global',1,clock_timestamp()+interval '1 minute')
      ON CONFLICT(scope,bucket_key) DO UPDATE SET
        hits=CASE WHEN rate_buckets.expires_at<=clock_timestamp() THEN 1 ELSE rate_buckets.hits+1 END,
        expires_at=CASE WHEN rate_buckets.expires_at<=clock_timestamp()
          THEN clock_timestamp()+interval '1 minute' ELSE rate_buckets.expires_at END
      WHERE rate_buckets.hits<36 OR rate_buckets.expires_at<=clock_timestamp()
      RETURNING hits
    `);
    if (!hits.rows.length || (!row && (await db.query(
      "SELECT 1 FROM evaluation_attempts LIMIT 1 OFFSET 127",
    )).rows.length)) return { payload: denied("Take a short break and try again in a minute.", 429) };

    const lease = randomUUID();
    // Fail before buying anything if private response encryption isn't configured.
    seal(null);
    if (!row) await debit.begin();
    else if (row.state === "held") await debit.require();
    await db.query(`
      INSERT INTO evaluation_attempts(account_id,request_id,locale,state,fingerprints,lease_until)
        VALUES ($1,$2,$3,'held',$4::jsonb,clock_timestamp()+interval '2 minutes')
      ON CONFLICT(account_id,request_id) DO UPDATE SET
        fingerprints=excluded.fingerprints, lease_until=excluded.lease_until
    `, [id, key, language, JSON.stringify({ ...receipts, lease })]);
    return { lease, text };
  });
}

async function settle(input: Request, lease: string, result?: EvaluationPayload) {
  const { userId: id, requestId: key, step, fingerprint } = input;
  return evaluationTransaction(id, key, async (db, debit) => {
    const row = await find(db, id, key);
    if (!row || row.fingerprints.lease !== lease) return false;
    if (row.expired || (row.state === "held" && (!row.busy || !result))) {
      if (row.state === "held") await debit.reverse();
      await close(db, id, key);
      return false;
    }
    // Only encrypted text responses can be replayed across workers. Private
    // speech bytes never enter PostgreSQL or the shared media cache.
    const results = row.fingerprints.results ?? {};
    const sealed = result && !(result.data instanceof Uint8Array) ? seal(result.data) : undefined;
    results[step] = { fingerprint, sealed };
    if (step === "answer") await debit.finish();
    await db.query(`
      UPDATE evaluation_attempts SET lease_until=null, fingerprints=$3::jsonb,
        state=CASE WHEN $4 THEN 'finished' ELSE state END,
        expires_at=CASE WHEN $4 THEN clock_timestamp()+interval '5 minutes' ELSE expires_at END
      WHERE account_id=$1 AND request_id=$2
    `, [id, key, JSON.stringify({ results }), step === "answer"]);
    return row.busy;
  });
}

export async function runEvaluation(input: Request, perform: (reply?: string) => Promise<EvaluationPayload>) {
  const work = await claim(input);
  if ("payload" in work) return work.payload;
  try {
    const result = await perform(work.text);
    return await settle(input, work.lease, result) ? result : denied("Evaluation cancelled.");
  } catch (cause) {
    await settle(input, work.lease);
    throw cause;
  }
}
