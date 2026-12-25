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
import { changeAccount, sessionSeconds } from "./local-accounts";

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
  minutes: 10,
  skill: "communication",
};
const profile = { ...details, completed: 0 };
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
    expect(await get().json()).toEqual({ profile: null });
    const res = await post({
      ...signup,
      name: " Ria ",
      email: "RIA@Example.test ",
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ profile });
    const setCookie = res.headers.get("set-cookie")!;
    expect(setCookie).toMatch(/HttpOnly/i);
    expect(setCookie).toMatch(/SameSite=strict/i);
    expect(setCookie).toContain("Path=/api/account");
    const cookie = setCookie.split(";")[0];
    expect(await get(cookie).json()).toEqual({ profile });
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
      minutes: 15,
    };
    expect((await post(update)).status).toBe(401);
    expect(
      (await post({ ...update, email: "other@example.test" }, cookie)).status,
    ).toBe(422);
    const edited = {
      ...profile,
      skill: "aiml",
      language: "python",
      minutes: 15,
    };
    expect(await (await post(update, cookie)).json()).toEqual({
      profile: edited,
    });

    const fresh = await post(login, cookie);
    expect(await fresh.json()).toEqual({ profile: edited });
    const next = fresh.headers.get("set-cookie")!.split(";")[0];
    expect(next).not.toBe(cookie);
    expect(await get(cookie).json()).toEqual({ profile: null });
    const logout = await post({ action: "logout" }, next);
    expect(logout.headers.get("set-cookie")).toContain("Max-Age=0");
    expect(await logout.json()).toEqual({ profile: null });
    expect(await get(next).json()).toEqual({ profile: null });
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
    expect(await get(cookie).json()).toEqual({ profile: null });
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
      { minutes: 20 },
      { role: "admin" },
      { language: "xx" },
      { skill: "other" },
      { skill: "support" },
      { skill: "dsa", language: "hi" },
      { skill: "aiml", language: "java" },
      { skill: "communication", language: "hinglish" },
      { skill: "sales", language: "python" },
      { completed: 1 },
      { password: "1234567" },
      { password: "x".repeat(129) },
    ]) {
      const result = await post({ ...signup, ...overrides });
      expect(result.status).toBe(422);
      expect(await result.text()).not.toContain(password);
    }
    expect(existsSync(join(directory, "accounts.sqlite"))).toBe(false);
  });

  it("only advances the active track one lesson at a time and preserves progress across logins", async () => {
    const track = { skill: "dsa", language: "python" };
    const first = await post({ ...signup, ...track });
    const cookie = first.headers.get("set-cookie")!.split(";")[0];
    const finish = { action: "complete", ...track, lesson: 0 };
    const update = { action: "update", ...track };
    expect((await post(finish)).status).toBe(401);
    for (const lesson of [-1, 0.5, 3, "0"]) {
      expect((await post({ ...finish, lesson }, cookie)).status).toBe(422);
    }
    expect((await post({ ...update, language: "hi" }, cookie)).status).toBe(
      422,
    );
    expect((await post({ ...update, completed: 3 }, cookie)).status).toBe(422);
    expect((await post({ ...finish, lesson: 1 }, cookie)).status).toBe(409);
    const wrongSkill = { ...finish, skill: "aiml" };
    const wrongLanguage = { ...finish, language: "java" };
    expect((await post(wrongSkill, cookie)).status).toBe(409);
    expect((await post(wrongLanguage, cookie)).status).toBe(409);
    expect((await get(cookie).json()).profile.completed).toBe(0);

    const advance = async (lesson: number, completed: number) => {
      const response = await post({ ...finish, lesson }, cookie);
      expect(await response.json()).toEqual({
        profile: { ...profile, ...track, completed },
      });
    };
    await Promise.all([advance(0, 1), advance(0, 1)]);
    await advance(1, 2);
    await advance(0, 2);
    await advance(2, 3);
    await advance(2, 3);

    for (const pair of [
      { skill: "dsa", language: "java" },
      { skill: "aiml", language: "python" },
    ]) {
      const switched = await post({ ...update, ...pair }, cookie);
      expect((await switched.json()).profile.completed).toBe(0);
      const advanced = await post({ ...finish, ...pair }, cookie);
      expect((await advanced.json()).profile.completed).toBe(1);
      expect((await post(finish, cookie)).status).toBe(409);
    }
    const resumed = await post(update, cookie);
    expect((await resumed.json()).profile.completed).toBe(3);
    await post({ action: "logout" }, cookie);
    expect(await (await post(login)).json()).toEqual({
      profile: { ...profile, ...track, completed: 3 },
    });
    const second = await post({
      ...signup,
      ...track,
      email: "lata@example.test",
    });
    expect((await second.json()).profile.completed).toBe(0);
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
        ["en", "hinglish", "bn", "ta", "te", "mr", "hi", "gu", "kn", "ml"],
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
        const completion = { action: "complete", skill, language, lesson: 0 };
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
      expect(await get(cookie).json()).toEqual({ profile });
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
