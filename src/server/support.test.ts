import { randomUUID } from "node:crypto";
import { mkdtempDisposableSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import * as reports from "@/app/api/account/support/route";
import * as admin from "@/app/api/account/support/admin/route";
import { spokenLanguages } from "@/lib/profile";
import { categories, supportTextLimit, type SupportPage, type SupportTicket } from "@/lib/support";
import { changeAccount } from "./local-accounts";
import { cookieName } from "./local-request";
import { guestLifetime } from "./support";

vi.mock("server-only", () => ({}));

const host = "127.0.0.1:3137";
const origin = "http://" + host;
const provider = vi.fn();
let storage: string;
beforeEach(() => {
  const directory = mkdtempDisposableSync(join(tmpdir(), "hl-support-"));
  storage = directory.path;
  vi.stubEnv("HUNARLOOP_DATA_DIR", storage);
  vi.stubEnv("HUNARLOOP_ADMIN_ID", "");
  vi.stubEnv("SARVAM_API_KEY", "");
  vi.stubGlobal("fetch", provider);
  return () => {
    try { expect(readdirSync(directory.path)).not.toContain("credits.sqlite"); }
    finally { directory.remove(); }
  };
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  expect(provider).not.toHaveBeenCalled();
});

async function register(name: string) {
  const email = name + "@example.test";
  const password = "test-only";
  const result = await changeAccount({
    action: "signup", name, email, password, role: "student", goal: "work", skill: "sales", language: "bn",
  });
  return { token: result.token!, cookie: cookieName + "=" + result.token, id: result.profile!.accountId!, email, password };
}

function request(cookie = "", path = "", data?: object, extra: Record<string, string> = {}) {
  const body = JSON.stringify(data);
  const method = data ? "POST" : "GET";
  const url = origin + "/api/account/support" + path;
  return (path.startsWith("/admin") ? admin : reports)[method](new NextRequest(url, {
    method, body, headers: {
      host, origin, cookie, "content-type": "application/json",
      "content-length": String(Buffer.byteLength(body ?? "")), ...extra,
    },
  }));
}

function create(description = "পডকাস্টের শব্দ শোনা যাচ্ছে না।") {
  return { action: "create", category: "podcast", locale: "bn", requestId: randomUUID(), description };
}
function update(id: number, reply?: string) {
  return { action: "update", id, requestId: randomUUID(), status: "in_progress", reply };
}
function read(id: number, through: number) {
  return { action: "read", id, through };
}
async function ticket(cookie: string, command: object, inbox = false): Promise<SupportTicket> {
  const response = await request(cookie, inbox ? "/admin" : "", command);
  expect(response.status).toBe(200);
  return (await response.json()).ticket;
}
async function page(cookie: string, path = ""): Promise<SupportPage> {
  const response = await request(cookie, path);
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toContain("no-store");
  return response.json();
}

it("isolates owners and staff, persists replies on a fresh sign-in and bounds read receipts", async () => {
  const alice = await register("alice");
  const bob = await register("bob");
  const staff = await register("staff");
  vi.stubEnv("HUNARLOOP_ADMIN_ID", staff.id);
  expect((await request()).status).toBe(401);
  expect((await request("", "/admin")).status).toBe(403);
  expect((await request(alice.cookie, "/admin", undefined, { "x-admin-id": staff.id })).status).toBe(403);
  const report = { ...create(), step: 10, errorCode: "podcast_playback" };
  const [first, retry] = await Promise.all([ticket(alice.cookie, report), ticket(alice.cookie, report)]);
  expect(first).toEqual(retry);
  expect(first).toMatchObject({
    reference: "HL-1001", status: "open", accountId: alice.id, email: alice.email, lesson: 2,
    skill: "sales", language: "bn", locale: "bn", step: 10, errorCode: "podcast_playback",
    description: report.description, replies: [], unread: false,
  });
  expect((await ticket(alice.cookie, { ...report, requestId: randomUUID() })).id).toBe(first.id);
  expect((await request(alice.cookie, "", { ...report, category: "bug" })).status).toBe(409);
  const other = await ticket(bob.cookie, report);
  expect(other.id).not.toBe(first.id);
  expect((await page(bob.cookie)).tickets).toEqual([other]);
  expect((await page(alice.cookie)).tickets).toEqual([first]);
  expect((await page(staff.cookie)).tickets).toHaveLength(0);
  expect((await request(bob.cookie, "?accountId=" + alice.id)).status).toBe(400);
  const reply = update(first.id, "অনুগ্রহ করে আবার চেষ্টা করুন।");
  expect((await request(bob.cookie, "/admin", reply)).status).toBe(403);
  expect((await request(alice.cookie, "", reply)).status).toBe(422);
  const answer = await ticket(staff.cookie, reply, true);
  expect((await ticket(staff.cookie, reply, true)).replies).toEqual(answer.replies);
  expect(answer.replies).toHaveLength(1);
  expect(answer.replies[0].text).toBe(reply.reply);
  const receipt = read(first.id, answer.replies[0].id);
  expect((await request(bob.cookie, "", receipt)).status).toBe(404);
  expect((await request(alice.cookie, "", read(first.id, 1000))).status).toBe(404);
  const final = await ticket(staff.cookie, { ...update(first.id, "This is fixed."), status: "resolved" }, true);
  expect((await ticket(alice.cookie, receipt)).unread).toBe(true);
  expect((await page(bob.cookie)).unread).toBe(0);
  expect((await page(staff.cookie, "/admin?category=podcast&status=resolved"))).toMatchObject({
    tickets: [final], unresolved: 1,
  });
  expect((await page(staff.cookie, "/admin?category=account")).tickets).toHaveLength(0);
  await changeAccount({ action: "logout" }, alice.token);
  expect((await request(alice.cookie)).status).toBe(401);
  const fresh = await changeAccount({ action: "login", email: alice.email, password: alice.password });
  const cookie = cookieName + "=" + fresh.token;
  expect(await (await request(cookie, "?summary=1")).json()).toEqual({ unread: 1 });
  expect((await page(cookie)).tickets).toEqual([final]);
  expect((await ticket(cookie, read(first.id, final.replies[1].id))).unread).toBe(false);
  expect((await page(cookie)).unread).toBe(0);
  expect((await ticket(staff.cookie, { ...update(first.id), status: "open" }, true)).unread).toBe(false);
  vi.stubEnv("HUNARLOOP_ADMIN_ID", "");
  expect((await request(staff.cookie, "/admin", update(first.id, "Reply"))).status).toBe(403);
}, 30000);

it("allows same-browser guest follow-up without treating a contact email as login", async () => {
  const staff = await register("manager");
  vi.stubEnv("HUNARLOOP_ADMIN_ID", staff.id);
  const contact = await request("", "?contact=1");
  const setCookie = contact.headers.get("set-cookie")!;
  expect(setCookie).toMatch(/HttpOnly/i);
  expect(setCookie).toMatch(/SameSite=strict/i);
  expect(setCookie).toMatch(/Path=\/api\/account\/support/i);
  const cookie = setCookie.split(";")[0];
  expect(await contact.json()).toMatchObject({ guest: true, tickets: [] });
  const form = { ...create("Cannot sign up"), email: staff.email, locale: "en", category: "account" };
  expect((await request("", "", form)).status).toBe(401);
  expect((await request(cookie, "?summary=1")).status).toBe(401);
  expect((await request(cookie, "/admin")).status).toBe(403);
  const saved = await ticket(cookie, form);
  expect(saved).toMatchObject({ email: staff.email, skill: null, accountId: null, language: null });
  expect((await request(cookie, "", { ...create(), lesson: 1 })).status).toBe(422);
  const other = (await request("", "?contact=1")).headers.get("set-cookie")!.split(";")[0];
  expect((await ticket(other, form)).id).not.toBe(saved.id);
  expect((await page(staff.cookie + "; " + cookie, "?contact=1")).tickets).toHaveLength(0);
  const result = await ticket(staff.cookie, update(saved.id, "Try again from this browser."), true);
  expect((await page(cookie, "?contact=1")).tickets).toEqual([result]);
  expect((await page(other, "?contact=1")).unread).toBe(0);
  const mark = read(saved.id, result.replies[0].id);
  expect((await request(other, "", mark)).status).toBe(404);
  expect((await ticket(cookie, mark)).unread).toBe(false);
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(Date.now() + guestLifetime + 1000);
  expect((await page(cookie, "?contact=1")).tickets).toHaveLength(0);
  expect((await request(cookie, "", mark)).status).toBe(401);
}, 15000);

it("accepts bounded text only and rejects identity claims, unsafe material and unexpected content types", async () => {
  const learner = await register("learner");
  const post = (payload: object, extra?: Record<string, string>) =>
    request(learner.cookie, "", { ...create(), ...payload }, extra);
  for (const payload of [
    { accountId: learner.id }, { email: learner.email }, { skill: "communication" }, { language: "en" },
    { attachments: [] }, { image: "abc" }, { audio: "x" }, { transcript: "text" }, { error: "raw" },
    { errorCode: "unsafe" }, { lesson: 6 }, { step: -1 }, { step: 23, lesson: 1 }, { category: "secret" },
    { interview: true, step: 5 }, { context: "direct", lesson: 2 }, { locale: "fr" }, { description: " \n" },
    { description: "x".repeat(supportTextLimit + 1) }, { description: "data:image/jpeg;base64,AAAA" },
    { description: "https://example.test/file.png" }, { description: "password=do-not-store" },
    { description: "API_KEY: do-not-store" }, { description: "meeting\u0000room" },
  ]) expect((await post(payload)).status).toBe(422);
  expect((await post({}, { origin: "https://other.test" })).status).toBe(403);
  expect((await post({}, { "content-type": "multipart/form-data" })).status).toBe(400);
  expect((await post({}, { "content-length": "99999" })).status).toBe(400);
  expect((await page(learner.cookie)).tickets).toEqual([]);
  const saved = await ticket(learner.cookie, { ...create(), category: "voice", context: "direct" });
  expect(saved).toMatchObject({ accountId: learner.id, skill: null, language: null, step: null, lesson: null });
  vi.stubEnv("HUNARLOOP_ADMIN_ID", learner.id);
  expect((await request(learner.cookie, "/admin", update(saved.id, " "))).status).toBe(422);
  expect((await request(learner.cookie, "/admin", { ...update(saved.id), file: "test" })).status).toBe(422);
}, 15000);

it("keeps per-report context across all skills and locales, enforces limits and paginates by ID", async () => {
  const owner = await register("tester");
  const paths = [
    { skill: "sales", language: "bn" }, { skill: "communication", language: "en" },
    { skill: "dsa", language: "cpp" }, { skill: "aiml", language: "python" },
  ];
  vi.useFakeTimers({ toFake: ["Date"] });
  let now = Date.now();
  for (let i = 0; i < 21; i++) {
    if (i % 10 === 0 && i) {
      expect((await request(owner.cookie, "", create("another"))).status).toBe(429);
      now += 61_000;
      vi.setSystemTime(now);
    }
    const path = paths[i % paths.length];
    await changeAccount({ action: "update", ...path }, owner.token);
    const locale = spokenLanguages[i % spokenLanguages.length];
    const category = categories[i % categories.length];
    const result = await ticket(owner.cookie, { ...create("Issue " + i), category, locale, step: i });
    expect(result).toMatchObject({ ...path, locale, category, step: i, lesson: Math.floor(i / 4) });
  }
  const first = await page(owner.cookie);
  expect(first.tickets).toHaveLength(20);
  const second = await page(owner.cookie, "?before=" + first.next);
  expect(second.tickets).toHaveLength(1);
  expect(second.next).toBeNull();
  expect(second.tickets[0]).toMatchObject({ ...paths[0], description: "Issue 0" });
}, 15000);
