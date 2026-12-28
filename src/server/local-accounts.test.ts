import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmdirSync,
  unlinkSync,
} from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "@/app/api/account/route";
import { changeAccount, creditAccounts, sessionSeconds } from "./local-accounts";

vi.mock("server-only", () => ({}));

const host = "127.0.0.1:3137";
const origin = "http://" + host;
const url = origin + "/api/account";
const details = {
  name: "Ria",
  email: "ria@example.test",
  role: "graduate",
  goal: "work",
  language: "en",
  skill: "communication",
};
const profile = { ...details, accountId: expect.stringMatching(/^[a-f0-9]{32}$/), completed: 0, readyForPractice: false };
const password = "fictional local test password";
const signup = { action: "signup", ...details, password };
const login = { action: "login", email: profile.email, password };

function post(body: object, cookie = "", extra: Record<string, string> = {}) {
  const json = JSON.stringify(body);
  return POST(
    new NextRequest(url, {
      method: "POST",
      headers: {
        host,
        origin,
        cookie,
        "Content-Type": "application/json",
        "Content-Length": String(Buffer.byteLength(json)),
        ...extra,
      },
      body: json,
    }),
  );
}

function get(cookie = "") {
  return GET(new NextRequest(url, { headers: { host, cookie } }));
}

let directory: string;
let clock = Date.now();
beforeEach(() => {
  // Each case gets its own minute of the process-local authentication limit.
  clock += 60_001;
  vi.spyOn(Date, "now").mockReturnValue(clock);
  const parent = join(process.cwd(), "test-results");
  mkdirSync(parent, { recursive: true });
  directory = mkdtempSync(join(parent, "accounts-"));
  vi.stubEnv("HUNARLOOP_DATA_DIR", directory);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  const file = join(directory, "accounts.sqlite");
  if (existsSync(file)) unlinkSync(file);
  rmdirSync(directory);
});

describe("local accounts", () => {
  it("persists only the intended profile, rotates sessions and revokes logout", async () => {
    expect(await (await get()).json()).toEqual({ profile: null });
    const res = await post({
      ...signup,
      name: " Ria ",
      email: "RIA@Example.test ",
    });
    expect(res.status).toBe(200);
    const signedUp = await res.json();
    expect(signedUp).toEqual({ profile });
    expect(signedUp.profile.accountId).toBe(creditAccounts(profile.email)[0]);
    const setCookie = res.headers.get("set-cookie")!;
    expect(setCookie).toMatch(/HttpOnly/i);
    expect(setCookie).toMatch(/SameSite=strict/i);
    expect(setCookie).toMatch(/Path=\/api(?:;|$)/);
    const cookie = setCookie.split(";")[0];
    expect(await (await get(cookie)).json()).toEqual(signedUp);
    const file = readFileSync(join(directory, "accounts.sqlite"));
    expect(file.includes(password)).toBe(false);
    expect(file.includes(cookie.split("=")[1])).toBe(false);

    expect((await post(signup)).status).toBe(409);
    const wrong = await post({ ...login, password: "wrong answer" });
    expect(wrong.status).toBe(401);
    expect(wrong.headers.has("set-cookie")).toBe(false);
    const update = {
      action: "update",
      skill: "aiml",
      language: "python",
    };
    expect((await post(update)).status).toBe(401);
    expect(
      (await post({ ...update, email: "other@example.test" }, cookie)).status,
    ).toBe(422);
    const edited = {
      ...profile,
      skill: "aiml",
      language: "python",
    };
    expect(await (await post(update, cookie)).json()).toEqual({
      profile: edited,
    });

    const fresh = await post(login, cookie);
    expect(await fresh.json()).toEqual({ profile: edited });
    const next = fresh.headers.get("set-cookie")!.split(";")[0];
    expect(next).not.toBe(cookie);
    expect(await (await get(cookie)).json()).toEqual({ profile: null });
    const logout = await post({ action: "logout" }, next);
    expect(logout.headers.get("set-cookie")).toContain("Max-Age=0");
    expect(await logout.json()).toEqual({ profile: null });
    expect(await (await get(next)).json()).toEqual({ profile: null });
  });

  it("persists profile edits for the signed-in learner without changing email or progress", async () => {
    const first = await post(signup);
    const cookie = first.headers.get("set-cookie")!.split(";")[0];
    const otherEmail = "lata@example.test";
    const second = await post({ ...signup, email: otherEmail });
    const otherCookie = second.headers.get("set-cookie")!.split(";")[0];
    const progress = await post({
      action: "activity",
      skill: profile.skill,
      language: profile.language,
      step: 0,
      result: "pass",
    }, cookie);
    expect(progress.status).toBe(200);
    const before = (await progress.json()).profile;
    const changes = { name: "Ria Sen", role: "working", goal: "explore" };
    const saved = await post({
      action: "editProfile",
      ...changes,
      name: " Ria Sen ",
    }, cookie);
    const expected = { profile: { ...before, ...changes } };
    expect(saved.status).toBe(200);
    expect(await saved.json()).toEqual(expected);
    expect(await (await get(cookie)).json()).toEqual(expected);
    expect(await (await get(otherCookie)).json()).toEqual({
      profile: { ...profile, email: otherEmail },
    });
    await post({ action: "logout" }, cookie);
    expect(await (await post(login)).json()).toEqual(expected);
  });

  it("rejects unauthenticated edits, invalid details and changes to protected fields", async () => {
    const first = await post(signup);
    const cookie = first.headers.get("set-cookie")!.split(";")[0];
    const edit = {
      action: "editProfile",
      name: "Ria Sen",
      role: "working",
      goal: "explore",
    };
    expect((await post(edit)).status).toBe(401);
    for (const invalid of [
      { name: "  " },
      { name: "R".repeat(49) },
      { role: "admin" },
      { goal: "other" },
      { email: "other@example.test" },
      { accountId: "a".repeat(32) },
      { password: "replacement password" },
      { skill: "sales" },
      { completed: 3 },
    ]) {
      expect((await post({ ...edit, ...invalid }, cookie)).status).toBe(422);
    }
    expect(await (await get(cookie)).json()).toEqual({ profile });
  });

  it("uses distinct salts and rejects expired sessions", async () => {
    const first = await post(signup);
    const cookie = first.headers.get("set-cookie")!.split(";")[0];
    expect((await post({ ...signup, email: "lata@example.test" })).status).toBe(
      200,
    );
    const db = new DatabaseSync(join(directory, "accounts.sqlite"), {
      readOnly: true,
    });
    try {
      const rows = db.prepare("SELECT salt, password_hash FROM accounts").all();
      expect(rows[0].salt).not.toEqual(rows[1].salt);
      expect(rows[0].password_hash).not.toEqual(rows[1].password_hash);
    } finally {
      db.close();
    }
    vi.mocked(Date.now).mockReturnValue(clock + (sessionSeconds + 1) * 1000);
    expect(await (await get(cookie)).json()).toEqual({ profile: null });
    expect(
      (await post({ action: "update", skill: "sales" }, cookie)).status,
    ).toBe(401);
  });

  it("checks local origin, JSON size and profile fields before storage", async () => {
    expect(
      (await post(signup, "", { origin: "http://localhost:3137" })).status,
    ).toBe(403);
    expect((await post(signup, "", { origin: "" })).status).toBe(403);
    expect((await post(signup, "", { host: "outside.test" })).status).toBe(403);
    expect(
      (await post(signup, "", { "Sec-Fetch-Site": "cross-site" })).status,
    ).toBe(403);
    expect(
      (await post(signup, "", { "Content-Type": "text/plain" })).status,
    ).toBe(415);
    expect((await post(signup, "", { "Content-Length": "5000" })).status).toBe(
      413,
    );
    for (const overrides of [
      { name: "  " },
      { name: "r".repeat(49) },
      { email: "broken" },
      { minutes: 10 },
      { role: "admin" },
      { language: "xx" },
      { skill: "other" },
      { skill: "support" },
      { skill: "dsa", language: "hi" },
      { skill: "aiml", language: "java" },
      { skill: "communication", language: "hinglish" },
      { skill: "sales", language: "python" },
      { completed: 1 },
      { readyForPractice: true },
      { password: "1234567" },
      { password: "x".repeat(129) },
    ]) {
      const result = await post({ ...signup, ...overrides });
      expect(result.status).toBe(422);
      expect(await result.text()).not.toContain(password);
    }
    expect(existsSync(join(directory, "accounts.sqlite"))).toBe(false);
  });

  it("requires theory and sequential practice for all six lessons, including on retries", async () => {
    const track = { skill: "dsa", language: "python" };
    const first = await post({ ...signup, ...track });
    const cookie = first.headers.get("set-cookie")!.split(";")[0];
    const update = { action: "update", ...track };
    for (const extra of [
      { language: "hi" },
      { minutes: 5 },
      { completed: 3 },
      { readyForPractice: true },
    ]) {
      expect((await post({ ...update, ...extra }, cookie)).status).toBe(422);
    }
    for (const action of ["theory", "complete"]) {
      const input = { action, ...track, lesson: 0 };
      expect((await post(input)).status).toBe(401);
      for (const lesson of [-1, 0.5, 6, "0"]) {
        expect((await post({ ...input, lesson }, cookie)).status).toBe(422);
      }
      for (const extra of [
        { lesson: 1 },
        { skill: "aiml" },
        { language: "java" },
      ]) {
        expect((await post({ ...input, ...extra }, cookie)).status).toBe(409);
      }
    }

    const record = async (
      action: "theory" | "complete",
      lesson: number,
      completed: number,
      readyForPractice: boolean,
    ) => {
      const response = await post({ action, ...track, lesson }, cookie);
      expect(await response.json()).toEqual({
        profile: { ...profile, ...track, completed, readyForPractice },
      });
    };
    for (let lesson = 0; lesson < 6; lesson++) {
      const finish = { action: "complete", ...track, lesson };
      expect((await post(finish, cookie)).status).toBe(409);
      await record("theory", lesson, lesson, true);
      await record("theory", lesson, lesson, true);
      expect((await (await get(cookie)).json()).profile.readyForPractice).toBe(true);
      if (lesson > 0) {
        await record("theory", lesson - 1, lesson, true);
        await record("complete", lesson - 1, lesson, true);
      }
      await Promise.all([
        record("complete", lesson, lesson + 1, false),
        record("complete", lesson, lesson + 1, false),
      ]);
      await record("theory", lesson, lesson + 1, false);
    }
    await post({ action: "logout" }, cookie);
    expect(await (await post(login)).json()).toEqual({
      profile: { ...profile, ...track, completed: 6 },
    });
  });

  it("restores the active lesson and its theory status by account, skill and language", async () => {
    const track = { skill: "dsa", language: "python" };
    const first = await post({ ...signup, ...track });
    const cookie = first.headers.get("set-cookie")!.split(";")[0];
    const task = { ...track, lesson: 0 };
    await post({ ...task, action: "theory" }, cookie);
    await post({ ...task, action: "complete" }, cookie);
    await post({ ...task, action: "theory", lesson: 1 }, cookie);
    for (const pair of [
      { skill: "dsa", language: "java" },
      { skill: "aiml", language: "python" },
    ]) {
      const switched = await post({ action: "update", ...pair }, cookie);
      expect(await switched.json()).toEqual({
        profile: { ...profile, ...pair },
      });
      const stale = { action: "complete", ...track, lesson: 0 };
      expect((await post(stale, cookie)).status).toBe(409);
    }
    const resumed = await post({ action: "update", ...track }, cookie);
    const saved = {
      ...profile,
      ...track,
      completed: 1,
      readyForPractice: true,
    };
    expect(await resumed.json()).toEqual({ profile: saved });
    await post({ action: "logout" }, cookie);
    expect(await (await post(login)).json()).toEqual({ profile: saved });
    const second = await post({
      ...signup,
      ...track,
      email: "lata@example.test",
    });
    expect((await second.json()).profile).toMatchObject({
      completed: 0,
      readyForPractice: false,
    });
  });

  it("supports every new language without sharing a counter across sales languages", async () => {
    const account = await post(signup);
    const cookie = account.headers.get("set-cookie")!.split(";")[0];
    for (const [skill, languages] of [
      ["dsa", ["c", "cpp", "java", "python"]],
      ["aiml", ["python"]],
      ["communication", ["en"]],
      [
        "sales",
        ["en", "hinglish", "bn", "ta", "te", "mr", "hi", "gu", "kn", "ml", "pa", "od"],
      ],
    ] as const) {
      for (const language of languages) {
        const response = await post(
          { action: "update", skill, language },
          cookie,
        );
        expect(await response.json()).toEqual({
          profile: { ...profile, skill, language, completed: 0 },
        });
        const theory = { action: "theory", skill, language, lesson: 0 };
        expect((await post(theory, cookie)).status).toBe(200);
        const completion = { ...theory, action: "complete" };
        expect((await post(completion, cookie)).status).toBe(200);
      }
    }
  });

  it("migrates old preferences without losing the account or active session", async () => {
    const account = await post(signup);
    const cookie = account.headers.get("set-cookie")!.split(";")[0];
    const db = new DatabaseSync(join(directory, "accounts.sqlite"));
    try {
      // Recreate the previous shape in this disposable test database only.
      db.exec(`
        DROP TABLE lesson_progress;
        ALTER TABLE accounts ADD COLUMN minutes INTEGER NOT NULL DEFAULT 10;
        PRAGMA user_version = 0;
        UPDATE accounts SET skill = 'support', language = 'hinglish';
      `);
      const insert = db.prepare(`
        INSERT INTO accounts (email, name, role, goal, language, minutes, skill, salt, password_hash)
        VALUES (?, 'Test', 'student', 'job', ?, 5, ?, randomblob(16), randomblob(32))
      `);
      insert.run("a@example.test", "en", "javascript");
      insert.run("b@example.test", "hinglish", "sheets");
      insert.run("c@example.test", "hinglish", "sales");
      expect(await (await get(cookie)).json()).toEqual({ profile });
      const prefs = db.prepare(
        "SELECT skill, language FROM accounts ORDER BY email",
      );
      expect(prefs.all()).toEqual([
        { skill: "dsa", language: "python" },
        { skill: "aiml", language: "python" },
        { skill: "sales", language: "hinglish" },
        { skill: "communication", language: "en" },
      ]);
      expect(await (await post(login)).json()).toEqual({ profile });
    } finally {
      db.close();
    }
  });

  it("migrates v1 progress 0 through 3, then advances beyond the previous cap", async () => {
    const account = await post(signup);
    const cookie = account.headers.get("set-cookie")!.split(";")[0];
    const db = new DatabaseSync(join(directory, "accounts.sqlite"));
    try {
      db.exec(`
        ALTER TABLE accounts ADD COLUMN minutes INTEGER NOT NULL DEFAULT 10;
        DROP TABLE lesson_progress;
        CREATE TABLE lesson_progress (
          email TEXT NOT NULL REFERENCES accounts(email) ON DELETE CASCADE,
          skill TEXT NOT NULL, language TEXT NOT NULL,
          completed INTEGER NOT NULL CHECK (completed BETWEEN 0 AND 3),
          PRIMARY KEY (email, skill, language)
        ) STRICT;
        PRAGMA user_version = 1;
      `);
      const insert = db.prepare(
        "INSERT INTO lesson_progress VALUES (?, ?, ?, ?)",
      );
      insert.run(profile.email, "sales", "hi", 0);
      insert.run(profile.email, "dsa", "c", 1);
      insert.run(profile.email, "dsa", "java", 2);
      insert.run(profile.email, "communication", "en", 3);

      expect(await (await get(cookie)).json()).toEqual({
        profile: { ...profile, completed: 3 },
      });
      const columns = db.prepare("PRAGMA table_info(accounts)").all();
      expect(columns.map((column) => column.name)).not.toContain("minutes");
      const rows = db
        .prepare(
          "SELECT completed, ready_for_practice FROM lesson_progress ORDER BY completed",
        )
        .all();
      expect(rows).toEqual(
        [0, 1, 2, 3].map((completed) => ({
          completed,
          ready_for_practice: 0,
        })),
      );
      const lesson = { skill: "communication", language: "en", lesson: 3 };
      const complete = { ...lesson, action: "complete" };
      expect((await post(complete, cookie)).status).toBe(409);
      expect((await post({ ...lesson, action: "theory" }, cookie)).status).toBe(
        200,
      );
      expect(await (await post(complete, cookie)).json()).toEqual({
        profile: { ...profile, completed: 4 },
      });
      expect(await (await post(login)).json()).toEqual({
        profile: { ...profile, completed: 4 },
      });
    } finally {
      db.close();
    }
  });

  it("limits expensive concurrent password checks", async () => {
    const checks = await Promise.allSettled([
      changeAccount(login),
      changeAccount(login),
      changeAccount(login),
    ]);
    expect(checks[0]).toMatchObject({
      status: "rejected",
      reason: { status: 401 },
    });
    expect(checks[2]).toMatchObject({
      status: "rejected",
      reason: { status: 429 },
    });
  });
});
