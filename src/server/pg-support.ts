import "server-only";

import type { Profile } from "@/lib/profile";
import type { SupportTicket } from "@/lib/support";
import { transaction, type Db } from "./postgres";
import {
  guestOwner, newGuest, pageSize, supportAccess, SupportError, ticketContext,
  type Command, type SupportResult,
} from "./support";
import type { SupportCommand } from "./support-route";

async function guest(db: Db, token: string | undefined, issue: boolean) {
  const owner = guestOwner(token);
  if (owner) {
    const valid = await db.query(
      "SELECT 1 FROM guest_sessions WHERE owner=$1 AND expires_at>now()", [owner],
    );
    if (valid.rows.length) return { owner };
  }
  if (!issue) throw new SupportError(401);
  const fresh = newGuest();
  await db.query("DELETE FROM guest_sessions WHERE expires_at<=now()");
  await db.query("INSERT INTO guest_sessions(owner) VALUES ($1)", [fresh.owner]);
  return fresh;
}

// Fetch the public reply fields in a single query, including for a full page.
// Guest digests, staff identities, internal status events and request IDs stay private.
const columns = `t.id, t.account_id AS "accountId", t.email, t.skill, t.language, t.locale,
  t.step, t.lesson, t.interview, t.error_code AS "errorCode", t.category, t.description,
  t.status, t.created_at AS "createdAt", t.updated_at AS "updatedAt", t.last_reply>t.seen AS unread,
  coalesce((SELECT json_agg(json_build_object('id',u.id,'text',u.reply,
    'createdAt', floor(extract(epoch FROM u.created_at)*1000)) ORDER BY u.id)
    FROM updates u WHERE u.ticket_id=t.id AND u.reply IS NOT NULL), '[]'::json) AS replies`;

type TicketRow = Omit<SupportTicket, "reference" | "id" | "createdAt" | "updatedAt"> & {
  id: string; createdAt: Date; updatedAt: Date;
};

function ticket(row: TicketRow): SupportTicket {
  const id = Number(row.id);
  return {
    ...row, id, reference: "HL-" + (1000 + id),
    createdAt: row.createdAt.getTime(), updatedAt: row.updatedAt.getTime(),
  };
}

async function list(db: Db, filter: Command<"list">, owner: string, inbox: boolean) {
  const counts = inbox
    ? await db.query("SELECT count(*) AS n FROM tickets WHERE status!='resolved'")
    : await db.query("SELECT count(*) AS n FROM tickets WHERE owner=$1 AND last_reply>seen", [owner]);
  const unread = inbox ? 0 : Number(counts.rows[0].n);
  if (filter.summary) return { unread };
  const { rows } = await db.query<TicketRow>(`
    SELECT ${columns} FROM tickets t
    WHERE ($1::text IS NULL OR t.owner=$1) AND ($2::bigint IS NULL OR t.id<$2)
      AND ($3::text IS NULL OR t.category=$3) AND ($4::text IS NULL OR t.status=$4)
    ORDER BY t.id DESC LIMIT $5
  `, [inbox ? null : owner, filter.before ?? null, filter.category ?? null, filter.status ?? null, pageSize + 1]);
  const tickets = rows.slice(0, pageSize).map(ticket);
  return {
    tickets, unread, unresolved: inbox ? Number(counts.rows[0].n) : 0,
    guest: owner.startsWith("guest:"), next: rows.length > pageSize ? tickets[pageSize - 1].id : null,
  };
}

async function create(db: Db, owner: string, profile: Profile | null, input: Command<"create">) {
  const { course, lesson, email } = ticketContext(profile, input);
  // Signed-in creates have an account row lock. Serialize guest creates across
  // all workers so a burst can't bypass the shared guest quota or the retry check.
  if (!profile) await db.query("SELECT pg_advisory_xact_lock(hashtext('hunarloop.support.guests'))");
  const prior = (await db.query(`
    SELECT id, description, category, email, locale, step, lesson, interview, error_code
    FROM tickets WHERE owner=$1 AND request_id=$2
  `, [owner, input.requestId])).rows[0];
  if (prior) {
    if (prior.description !== input.description || prior.category !== input.category ||
        prior.email !== email || prior.locale !== input.locale || prior.step !== (input.step ?? null) ||
        prior.lesson !== lesson || prior.interview !== !!input.interview ||
        prior.error_code !== (input.errorCode ?? null)) throw new SupportError(409);
    return Number(prior.id);
  }
  const values = [
    owner, input.category, input.description, input.locale, course?.skill ?? null,
    course?.language ?? null, lesson, input.step ?? null, !!input.interview, input.errorCode ?? null, email,
  ];
  const duplicate = (await db.query(`
    SELECT id FROM tickets
    WHERE owner=$1 AND created_at>now()-interval '15 seconds' AND category=$2 AND description=$3 AND locale=$4
      AND skill IS NOT DISTINCT FROM $5 AND language IS NOT DISTINCT FROM $6
      AND lesson IS NOT DISTINCT FROM $7 AND step IS NOT DISTINCT FROM $8
      AND interview=$9 AND error_code IS NOT DISTINCT FROM $10 AND email IS NOT DISTINCT FROM $11
    ORDER BY id DESC LIMIT 1
  `, values)).rows[0];
  if (duplicate) return Number(duplicate.id);
  const recent = (await db.query(`
    SELECT count(*) FILTER (WHERE owner=$1) AS mine, count(*) AS total
    FROM tickets WHERE created_at>now()-interval '1 minute'
      AND (owner=$1 OR ($2::boolean AND account_id IS NULL))
  `, [owner, !profile])).rows[0];
  if (Number(recent.mine) >= (profile ? 10 : 5) || (!profile && Number(recent.total) >= 60))
    throw new SupportError(429);
  const saved = await db.query(`
    INSERT INTO tickets(owner,category,description,locale,skill,language,lesson,step,interview,
      error_code,email,account_id,request_id)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING id
  `, [...values, profile?.accountId ?? null, input.requestId]);
  return Number(saved.rows[0].id);
}

async function update(db: Db, actor: string, input: Command<"update">) {
  const { id, status, requestId } = input;
  const reply = input.reply ?? null;
  const locked = await db.query("SELECT 1 FROM tickets WHERE id=$1 FOR UPDATE", [id]);
  if (!locked.rows.length) throw new SupportError(404);
  const saved = await db.query(`
    INSERT INTO updates(ticket_id,actor,request_id,status,reply) VALUES ($1,$2,$3,$4,$5)
    ON CONFLICT(actor,request_id) DO NOTHING RETURNING id
  `, [id, actor, requestId, status, reply]);
  if (!saved.rows.length) {
    const prior = (await db.query(
      "SELECT ticket_id,status,reply FROM updates WHERE actor=$1 AND request_id=$2", [actor, requestId],
    )).rows[0];
    if (!prior || Number(prior.ticket_id) !== id || prior.status !== status || prior.reply !== reply)
      throw new SupportError(409);
    return;
  }
  await db.query(`
    UPDATE tickets SET status=$1, updated_at=clock_timestamp(), last_reply=coalesce($2,last_reply) WHERE id=$3
  `, [status, reply ? saved.rows[0].id : null, id]);
}

async function read(db: Db, owner: string, { id, through }: Command<"read">) {
  const result = await db.query(`
    UPDATE tickets SET seen=greatest(seen,$1) WHERE id=$2 AND owner=$3
    AND EXISTS (SELECT 1 FROM updates WHERE id=$1 AND ticket_id=$2 AND reply IS NOT NULL)
  `, [through, id, owner]);
  if (!result.rowCount) throw new SupportError(404);
}

export async function processPgSupport(
  command: SupportCommand, inbox: boolean, profile: Profile | null, guestToken?: string,
): Promise<SupportResult> {
  const { id, issue } = supportAccess(command, inbox, profile, guestToken);
  return transaction(async db => {
    if (id) {
      const lock = command.action === "create" ? "FOR UPDATE" : "FOR SHARE";
      const account = await db.query(`SELECT 1 FROM accounts WHERE account_id=$1 AND NOT blocked ${lock}`, [id]);
      if (!account.rows.length) throw new SupportError(401);
    }
    const session: { owner: string; token?: string } = id ? { owner: id } : await guest(db, guestToken, issue);
    const { owner } = session;
    if (command.action === "list") {
      const body = await list(db, command, owner, inbox);
      return { body, token: session.token };
    }
    const ticketId = command.action === "create" ? await create(db, owner, profile, command) : command.id;
    if (command.action === "update") await update(db, owner, command);
    if (command.action === "read") await read(db, owner, command);
    const result = await db.query<TicketRow>(`
      SELECT ${columns} FROM tickets t WHERE t.id=$1 AND ($2::boolean OR t.owner=$3)
    `, [ticketId, inbox, owner]);
    if (!result.rows[0]) throw new SupportError(404);
    return { body: { ticket: ticket(result.rows[0]) } };
  });
}
