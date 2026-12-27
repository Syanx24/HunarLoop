import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { spokenLanguages, type Profile } from "@/lib/profile";
import { categories } from "@/lib/support";
import { processPgSupport } from "./pg-support";
import type { SupportCommand } from "./support-route";
import { testDatabase } from "./test-database";

vi.mock("server-only", () => ({}));
vi.mock("./postgres", () => ({
  transaction: (work: Parameters<typeof store.transaction>[0]) => store.transaction(work),
}));

let store: Awaited<ReturnType<typeof testDatabase>>;
function profile(initial: string): Profile {
  return {
    name: initial, email: initial + "@example.test", accountId: initial.repeat(32),
    role: "student", goal: "work", skill: "sales", language: "bn", completed: 0, readyForPractice: false,
  };
}
const learner = profile("a"), other = profile("b"), staff = profile("c");
beforeAll(async () => {
  store = await testDatabase();
  for (const account of [learner, other, staff]) await store.seedAccount(account.accountId!);
  vi.stubEnv("HUNARLOOP_ADMIN_ID", staff.accountId);
}, 90_000);
beforeEach(async () => {
  await store.transaction(async db => {
    await db.query("TRUNCATE guest_sessions, updates, tickets RESTART IDENTITY");
    await db.query("UPDATE accounts SET blocked=false");
  });
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await store?.close();
});

function report(description = "শোনা যাচ্ছে না") {
  return { action: "create", requestId: randomUUID(), description, category: "podcast", locale: "bn" } as const;
}
function update(id: number, reply?: string) {
  return { action: "update", requestId: randomUUID(), id, reply, status: "in_progress" } as const;
}
async function ticket(command: SupportCommand, user: Profile | null, cookie?: string) {
  const { body } = await processPgSupport(command, command.action === "update", user, cookie);
  if (!("ticket" in body)) throw Error("Expected a ticket");
  return body.ticket;
}

it("isolates owners, confirms staff against the server and binds receipt IDs to actual replies", async () => {
  const data = { ...report(), step: 10, errorCode: "podcast_playback" } as const;
  const [one, retry] = await Promise.all([ticket(data, learner), ticket(data, learner)]);
  expect(one).toEqual(retry);
  expect(one).toMatchObject({
    id: 1, reference: "HL-1001", email: learner.email, accountId: learner.accountId,
    description: data.description, createdAt: expect.any(Number), status: "open",
    skill: "sales", lesson: 2, language: "bn", errorCode: "podcast_playback", unread: false, replies: [],
  });
  expect(one).not.toHaveProperty("owner");
  expect(await ticket({ ...data, requestId: randomUUID() }, learner)).toEqual(one);
  await expect(ticket({ ...data, step: 11 }, learner)).rejects.toMatchObject({ status: 409 });
  await expect(ticket({ ...data, email: "fake@example.test" }, learner)).rejects.toMatchObject({ status: 422 });
  await expect(processPgSupport({ action: "list" }, true, { ...learner, admin: true })).rejects.toMatchObject({ status: 403 });
  await expect(processPgSupport({ action: "list" }, false, null)).rejects.toMatchObject({ status: 401 });
  await expect(ticket(update(one.id, "Forged"), other)).rejects.toMatchObject({ status: 403 });
  await expect(processPgSupport(update(one.id), false, staff)).rejects.toMatchObject({ status: 403 });
  const different = await ticket(data, other);
  const reply = update(one.id, "আবার চেষ্টা করুন");
  const [first, duplicate] = await Promise.all([ticket(reply, staff), ticket(reply, staff)]);
  expect(duplicate).toEqual(first);
  expect(first.replies).toEqual([{ id: 1, text: reply.reply, createdAt: expect.any(Number) }]);
  await expect(ticket({ ...reply, id: different.id }, staff)).rejects.toMatchObject({ status: 409 });
  const read = { action: "read", id: one.id, through: first.replies[0].id } as const;
  await expect(ticket(read, other)).rejects.toMatchObject({ status: 404 });
  await expect(ticket({ ...read, id: different.id }, other)).rejects.toMatchObject({ status: 404 });
  await expect(ticket({ ...read, through: 99 }, learner)).rejects.toMatchObject({ status: 404 });
  const last = await ticket({ ...update(one.id, "All done"), status: "resolved" }, staff);
  expect((await ticket(read, learner)).unread).toBe(true);
  expect((await processPgSupport({ action: "list", summary: "1" }, false, learner)).body).toEqual({ unread: 1 });
  expect((await processPgSupport({ action: "list" }, false, other)).body).toMatchObject({ tickets: [different], unread: 0 });
  expect((await processPgSupport({ action: "list", category: "podcast", status: "resolved" }, true, staff)).body)
    .toMatchObject({ tickets: [last], unresolved: 1, unread: 0 });
  expect((await ticket({ ...read, through: last.replies[1].id }, learner)).unread).toBe(false);
  expect((await ticket(update(one.id), staff)).unread).toBe(false);
  await store.transaction(db => db.query("UPDATE accounts SET blocked=true WHERE account_id=$1", [staff.accountId]));
  await expect(processPgSupport({ action: "list" }, true, staff)).rejects.toMatchObject({ status: 401 });
});

it("keeps guest support bound to one browser, applies quotas and rejects expired cookies", async () => {
  const contact = { action: "list", contact: "1" } as const;
  const { token } = await processPgSupport(contact, false, null);
  expect(token).toMatch(/^[a-f\d]{64}$/);
  const form = { ...report("Sign-in problem"), email: staff.email };
  const saved = await ticket(form, null, token);
  expect(saved).toMatchObject({ accountId: null, email: staff.email, skill: null });
  await expect(ticket({ ...form, step: 0 }, null, token)).rejects.toMatchObject({ status: 422 });
  await expect(processPgSupport(contact, true, null, token)).rejects.toMatchObject({ status: 403 });
  await expect(processPgSupport({ action: "list", summary: "1" }, false, null, token)).rejects.toMatchObject({ status: 401 });
  const second = (await processPgSupport(contact, false, null)).token;
  const answer = await ticket(update(saved.id, "Test"), staff);
  expect((await processPgSupport(contact, false, null, token)).body).toMatchObject({ tickets: [answer], unread: 1 });
  for (const [user, cookie] of [[null, second], [staff, token]] as const) {
    expect((await processPgSupport(contact, false, user, cookie)).body).toMatchObject({ tickets: [], unread: 0 });
  }
  const read = { action: "read", id: saved.id, through: answer.replies[0].id } as const;
  await expect(ticket(read, null, second)).rejects.toMatchObject({ status: 404 });
  expect((await ticket(read, null, token)).unread).toBe(false);
  for (let i = 1; i < 5; i++) await ticket(report("Question " + i), null, token);
  await expect(ticket(report("Too many"), null, token)).rejects.toMatchObject({ status: 429 });
  await store.transaction(async db => {
    await db.query("UPDATE guest_sessions SET expires_at=now()-interval '1 minute'");
    await db.query(`INSERT INTO tickets(owner,request_id,category,description,locale)
      SELECT 'guest:'||repeat('0',64), gen_random_uuid(), 'other', 'question', 'en' FROM generate_series(1,55)`);
  });
  await expect(ticket(read, null, token)).rejects.toMatchObject({ status: 401 });
  const renewed = await processPgSupport(contact, false, null, token);
  expect(renewed.token).not.toBe(token);
  expect(renewed.body).toMatchObject({ guest: true, tickets: [] });
  await expect(ticket(report("Guest limit"), null, renewed.token)).rejects.toMatchObject({ status: 429 });
});

it("preserves paths, languages, direct context and pagination while enforcing the learner quota", async () => {
  const paths = [
    { skill: "dsa", language: "java" }, { skill: "aiml", language: "python" },
    { skill: "communication", language: "en" }, { skill: "sales", language: "mr" },
  ] as const;
  for (let i = 0; i < 20; i++) {
    if (i === 10) {
      await expect(ticket(report("Limit"), learner)).rejects.toMatchObject({ status: 429 });
      await store.transaction(db => db.query("UPDATE tickets SET created_at=now()-interval '2 minutes'"));
    }
    const path = paths[i % paths.length];
    const command = {
      ...report("History " + i), locale: spokenLanguages[i % 10], step: i, category: categories[i % categories.length],
    };
    const item = await ticket(command, { ...learner, ...path });
    expect(item).toMatchObject({ ...path, lesson: Math.floor(i / 4), locale: command.locale, step: i });
  }
  await store.transaction(db => db.query("UPDATE tickets SET created_at=now()-interval '2 minutes'"));
  expect(await ticket({ ...report(), context: "direct" }, learner)).toMatchObject({ skill: null, language: null });
  const first = (await processPgSupport({ action: "list" }, false, learner)).body;
  if (!("tickets" in first)) throw Error("Expected a page");
  expect(first.tickets).toHaveLength(20);
  expect(first.next).toBe(2);
  expect((await processPgSupport({ action: "list", before: first.next! }, false, learner)).body)
    .toMatchObject({ tickets: [{ description: "History 0" }], next: null });
});
