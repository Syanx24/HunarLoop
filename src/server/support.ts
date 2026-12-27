import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { activitiesPerLesson, type Profile } from "@/lib/profile";
import type { SupportPage, SupportReply, SupportTicket } from "@/lib/support";
import { isCreditAdmin } from "./admin-access";
import { dataDirectory } from "./data-directory";
import type { SupportCommand } from "./support-route";

export const pageSize = 20;
export const guestLifetime = 30 * 24 * 60 * 60 * 1000;

export class SupportError extends Error {
  constructor(public status: number) {
    super("Support request unavailable.");
  }
}

export type Command<K extends SupportCommand["action"]> = Extract<SupportCommand, { action: K }>;
type Body = SupportPage | { ticket: SupportTicket } | { unread: number };
export type SupportResult = { body: Body; token?: string };
type TicketRow = Omit<SupportTicket, "reference" | "unread" | "replies" | "interview"> & {
  interview: number; lastReply: number; seen: number;
};

function connect() {
  const dir = dataDirectory();
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(join(dir, "support.sqlite"), { timeout: 2000 });
  try {
    if (db.prepare("PRAGMA user_version").get()?.user_version === 0) db.exec(`
      BEGIN IMMEDIATE;
      CREATE TABLE IF NOT EXISTS guest_sessions (
        owner TEXT PRIMARY KEY, expires INTEGER NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS tickets (
        id INTEGER PRIMARY KEY, owner TEXT NOT NULL, request TEXT NOT NULL,
        accountId TEXT, email TEXT, skill TEXT, language TEXT, locale TEXT NOT NULL,
        step INTEGER, lesson INTEGER, interview INTEGER NOT NULL, errorCode TEXT,
        category TEXT NOT NULL, description TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','in_progress','resolved')),
        createdAt INTEGER NOT NULL, updatedAt INTEGER NOT NULL,
        lastReply INTEGER NOT NULL DEFAULT 0, seen INTEGER NOT NULL DEFAULT 0,
        UNIQUE(owner,request)
      ) STRICT;
      CREATE INDEX IF NOT EXISTS owner_tickets ON tickets(owner,id);
      CREATE INDEX IF NOT EXISTS ticket_time ON tickets(createdAt);
      CREATE INDEX IF NOT EXISTS ticket_status ON tickets(status,id);
      CREATE TABLE IF NOT EXISTS updates (
        id INTEGER PRIMARY KEY, ticket INTEGER NOT NULL REFERENCES tickets(id),
        actor TEXT NOT NULL, request TEXT NOT NULL, status TEXT NOT NULL, reply TEXT,
        createdAt INTEGER NOT NULL, UNIQUE(actor,request)
      ) STRICT;
      CREATE INDEX IF NOT EXISTS ticket_updates ON updates(ticket,id);
      PRAGMA user_version = 1;
      COMMIT;
    `);
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}

// Contact addresses are unverified. The guest cookie is the only proof of ownership.
export function guestOwner(token?: string) {
  if (token && /^[0-9a-f]{64}$/.test(token)) {
    return "guest:" + createHash("sha256").update(token).digest("hex");
  }
}

export function newGuest() {
  const token = randomBytes(32).toString("hex");
  return { token, owner: guestOwner(token)! };
}

function guest(db: DatabaseSync, token: string | undefined, issue: boolean, now: number) {
  const owner = guestOwner(token);
  if (owner && db.prepare("SELECT 1 FROM guest_sessions WHERE owner=? AND expires>?").get(owner, now))
    return { owner, token: undefined };
  if (!issue) throw new SupportError(401);
  const fresh = newGuest();
  db.prepare("DELETE FROM guest_sessions WHERE expires<=?").run(now);
  db.prepare("INSERT INTO guest_sessions VALUES (?,?)").run(fresh.owner, now + guestLifetime);
  return fresh;
}

const columns = `id,accountId,email,skill,language,locale,step,lesson,interview,errorCode,
  category,description,status,createdAt,updatedAt,lastReply,seen`;

function ticket(db: DatabaseSync, row: TicketRow): SupportTicket {
  const { lastReply, seen, interview, ...details } = row;
  const replies = db.prepare(`
    SELECT id,reply AS text,createdAt FROM updates WHERE ticket=? AND reply IS NOT NULL ORDER BY id
  `).all(row.id) as SupportReply[];
  return {
    ...details, interview: !!interview, unread: lastReply > seen,
    reference: "HL-" + (1000 + row.id), replies,
  };
}

function unreadCount(db: DatabaseSync, owner: string) {
  return Number(db.prepare("SELECT count(*) n FROM tickets WHERE owner=? AND lastReply>seen").get(owner)?.n);
}

function list(db: DatabaseSync, filter: Command<"list">, owner: string, inbox: boolean): Body {
  const unread = inbox ? 0 : unreadCount(db, owner);
  if (filter.summary) return { unread };
  const rows = db.prepare(`
    SELECT ${columns} FROM tickets
    WHERE (? IS NULL OR owner=?) AND (? IS NULL OR id<?)
      AND (? IS NULL OR category=?) AND (? IS NULL OR status=?)
    ORDER BY id DESC LIMIT ?
  `).all(
    inbox ? null : owner, owner, filter.before ?? null, filter.before ?? null,
    filter.category ?? null, filter.category ?? null, filter.status ?? null, filter.status ?? null, pageSize + 1,
  ) as TicketRow[];
  const tickets = rows.slice(0, pageSize).map(row => ticket(db, row));
  const unresolved = inbox
    ? Number(db.prepare("SELECT count(*) n FROM tickets WHERE status!='resolved'").get()?.n) : 0;
  return {
    tickets, unread, unresolved, guest: owner.startsWith("guest:"),
    next: rows.length > pageSize ? tickets[pageSize - 1].id : null,
  };
}

export function ticketContext(profile: Profile | null, input: Command<"create">) {
  if ((profile && input.email !== undefined) ||
      (!profile && (input.step !== undefined || input.lesson !== undefined || input.interview)))
    throw new SupportError(422);
  const course = input.context === "direct" ? null : profile;
  const lesson = input.step === undefined ? input.lesson ?? null : Math.floor(input.step / activitiesPerLesson);
  const email = profile?.email ?? input.email ?? null;
  return { course, lesson, email };
}

function create(db: DatabaseSync, owner: string, profile: Profile | null, input: Command<"create">, now: number) {
  const { course, lesson, email } = ticketContext(profile, input);
  const prior = db.prepare("SELECT * FROM tickets WHERE owner=? AND request=?")
    .get(owner, input.requestId);
  if (prior) {
    if (prior.description !== input.description || prior.category !== input.category ||
        prior.email !== email || prior.locale !== input.locale || prior.step !== (input.step ?? null) ||
        prior.lesson !== lesson || !!prior.interview !== !!input.interview ||
        prior.errorCode !== (input.errorCode ?? null)) throw new SupportError(409);
    return Number(prior.id);
  }
  // Prevent a second submission from another tab even if it used a fresh ID.
  const duplicate = db.prepare(`
    SELECT id FROM tickets WHERE owner=? AND createdAt>? AND category=? AND description=? AND locale=?
      AND skill IS ? AND language IS ? AND lesson IS ? AND step IS ? AND interview=? AND errorCode IS ? AND email IS ?
  `).get(owner, now - 15_000, input.category, input.description, input.locale, course?.skill ?? null,
    course?.language ?? null, lesson, input.step ?? null, Number(!!input.interview), input.errorCode ?? null, email);
  if (duplicate) return Number(duplicate.id);
  const recent = db.prepare("SELECT count(*) n FROM tickets WHERE owner=? AND createdAt>?")
    .get(owner, now - 60_000);
  if (Number(recent?.n) >= (profile ? 10 : 5)) throw new SupportError(429);
  if (!profile) {
    const allGuests = db.prepare("SELECT count(*) n FROM tickets WHERE accountId IS NULL AND createdAt>?")
      .get(now - 60_000);
    if (Number(allGuests?.n) >= 60) throw new SupportError(429);
  }
  const saved = db.prepare(`
    INSERT INTO tickets(owner,request,accountId,email,skill,language,locale,step,lesson,interview,
      errorCode,category,description,createdAt,updatedAt)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
  `).run(owner, input.requestId, profile?.accountId ?? null, email, course?.skill ?? null,
    course?.language ?? null, input.locale, input.step ?? null, lesson, Number(!!input.interview),
    input.errorCode ?? null, input.category, input.description, now, now);
  return Number(saved.lastInsertRowid);
}

function update(db: DatabaseSync, actor: string, input: Command<"update">, now: number) {
  const { id, status, requestId } = input;
  const reply = input.reply ?? null;
  const prior = db.prepare("SELECT ticket,status,reply FROM updates WHERE actor=? AND request=?")
    .get(actor, requestId);
  if (prior) {
    if (prior.ticket !== id || prior.status !== status || prior.reply !== reply) throw new SupportError(409);
    return;
  }
  if (!db.prepare("SELECT 1 FROM tickets WHERE id=?").get(id)) throw new SupportError(404);
  const saved = db.prepare("INSERT INTO updates(ticket,actor,request,status,reply,createdAt) VALUES (?,?,?,?,?,?)")
    .run(id, actor, requestId, status, reply, now);
  db.prepare("UPDATE tickets SET status=?,updatedAt=?,lastReply=coalesce(?,lastReply) WHERE id=?")
    .run(status, now, reply ? saved.lastInsertRowid : null, id);
}

function read(db: DatabaseSync, owner: string, { id, through }: Command<"read">) {
  // A delayed acknowledgement cannot mark a later reply as seen. The ID
  // must belong to a reply on this exact ticket, never a guessed future ID.
  const result = db.prepare(`
    UPDATE tickets SET seen=max(seen,?) WHERE id=? AND owner=?
    AND EXISTS (SELECT 1 FROM updates WHERE id=? AND ticket=? AND reply IS NOT NULL)
  `).run(through, id, owner, through, id);
  if (!result.changes) throw new SupportError(404);
}

export function supportAccess(
  command: SupportCommand, inbox: boolean, profile: Profile | null, guestToken?: string,
) {
  const id = profile?.accountId;
  if (inbox && (!id || !isCreditAdmin(id))) throw new SupportError(403);
  if (command.action !== "list" && inbox !== (command.action === "update")) throw new SupportError(403);
  const issue = !profile && command.action === "list" && !!command.contact;
  if (!id && (profile || (!issue && (!guestToken || command.action === "list"))))
    throw new SupportError(401);
  return { id, issue };
}

export function processSupport(
  command: SupportCommand, inbox: boolean, profile: Profile | null, guestToken?: string,
): SupportResult {
  const { id, issue } = supportAccess(command, inbox, profile, guestToken);
  const db = connect();
  try {
    db.exec(command.action === "list" && !issue ? "BEGIN" : "BEGIN IMMEDIATE");
    const now = Date.now();
    const { owner, token } = id ? { owner: id, token: undefined } : guest(db, guestToken, issue, now);
    let body: Body;
    if (command.action === "list") {
      body = list(db, command, owner, inbox);
    } else {
      const ticketId = command.action === "create" ? create(db, owner, profile, command, now) : command.id;
      if (command.action === "update") update(db, owner, command, now);
      if (command.action === "read") read(db, owner, command);
      const row = db.prepare(`SELECT ${columns} FROM tickets WHERE id=? AND (? OR owner=?)`)
        .get(ticketId, Number(inbox), owner) as TicketRow | undefined;
      if (!row) throw new SupportError(404);
      body = { ticket: ticket(db, row) };
    }
    db.exec("COMMIT");
    return { body, token };
  } finally {
    db.close(); // Rolls back an unfinished write, including its idempotency record.
  }
}
