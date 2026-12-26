import "server-only";

import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { mkdirSync } from "node:fs";
import { dataDirectory } from "./data-directory";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import { activityCount, position, isVoiceStep, milestoneSize } from "@/lib/profile";
import { createJourney, withJourney, recordActivity } from "./progress";
import {
  allowedLanguages,
  lessonCount,
  type Profile,
  type Skill,
} from "@/lib/profile";

export const sessionSeconds = 7 * 24 * 60 * 60;

const email = z.string().trim().toLowerCase().max(254).pipe(z.email());
const password = z.string().min(8).max(128);
const track = {
  skill: z.enum(Object.keys(allowedLanguages) as Skill[]),
  language: z.enum(Object.values(allowedLanguages).flat()),
};

function validTrack({ skill, language }: Pick<Profile, "skill" | "language">) {
  return allowedLanguages[skill].includes(language);
}

const details = {
  name: z
    .string()
    .trim()
    .min(1)
    .max(48)
    .regex(/^[^\p{Cc}]+$/u),
  email,
  role: z.enum(["student", "graduate", "working", "other"]),
  goal: z.enum(["job", "work", "explore"]),
  ...track,
};
const profile = z
  .object({
    ...details,
    completed: z.int().min(0).max(lessonCount),
    readyForPractice: z.literal([0, 1]).transform((ready) => ready === 1),
  })
  .refine(validTrack);
const action = z.discriminatedUnion("action", [
  z
    .strictObject({ action: z.literal("signup"), ...details, password })
    .refine(validTrack),
  z.strictObject({ action: z.literal("login"), email, password }),
  z.strictObject({ action: z.literal("logout") }),
  z.strictObject({
    action: z.literal("activity"),
    ...track,
    step: z.int().min(0).lt(activityCount),
    result: z.enum(["pass", "miss", "skip"]),
    score: z.int().min(0).max(100).optional(),
  }).refine(validTrack),
  z
    .strictObject({
      action: z.literal("update"),
      skill: track.skill,
      language: track.language.optional(),
    })
    .refine(
      ({ skill, language }) => !language || validTrack({ skill, language }),
    ),
  z
    .strictObject({
      action: z.enum(["theory", "complete"]),
      ...track,
      lesson: z.int().min(0).lt(lessonCount),
    })
    .refine(validTrack),
]);

export class AccountError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

function openAccounts() {
  const directory = dataDirectory();
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(join(directory, "accounts.sqlite"), {
    timeout: 1500,
  });
  try {
    migrate(db);
    return db;
  } catch (e) {
    db.close();
    throw e;
  }
}

function migrate(db: DatabaseSync) {
  const version = () => db.prepare("PRAGMA user_version").get()?.user_version;
  if (version() === 4) return;

  transaction(db, () => {
    // Another tab may have finished upgrading while we acquired the lock.
    const previous = version();
    if (previous === 4) return;
    if (previous === 2 || previous === 3) return createJourney(db);
    if (previous !== 0 && previous !== 1)
      throw new Error("Unsupported account database version.");

    db.exec(`
      CREATE TABLE IF NOT EXISTS accounts (
        email TEXT PRIMARY KEY, name TEXT NOT NULL, role TEXT NOT NULL,
        goal TEXT NOT NULL, language TEXT NOT NULL, skill TEXT NOT NULL,
        salt BLOB NOT NULL, password_hash BLOB NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS sessions (
        digest BLOB PRIMARY KEY, email TEXT NOT NULL REFERENCES accounts(email),
        expires INTEGER NOT NULL
      ) STRICT;
    `);
    const columns = db.prepare("PRAGMA table_info(accounts)").all();
    if (columns.some((column) => column.name === "minutes"))
      db.exec("ALTER TABLE accounts DROP COLUMN minutes");

    if (previous === 0) {
      db.exec(`
        UPDATE accounts SET
          language = CASE skill WHEN 'support' THEN 'en' ELSE 'python' END,
          skill = CASE skill WHEN 'support' THEN 'communication'
                  WHEN 'javascript' THEN 'dsa' ELSE 'aiml' END
        WHERE skill IN ('support', 'javascript', 'sheets');
      `);
    }

    // SQLite requires rebuilding this table to widen its original 0–3 CHECK.
    // Preserve every track. The next, unfinished lesson starts with theory.
    const progress = db
      .prepare("PRAGMA table_info(lesson_progress)")
      .all().length;
    if (progress)
      db.exec("ALTER TABLE lesson_progress RENAME TO lesson_progress_v1");
    db.exec(`
      CREATE TABLE lesson_progress (
        email TEXT NOT NULL REFERENCES accounts(email) ON DELETE CASCADE,
        skill TEXT NOT NULL, language TEXT NOT NULL,
        completed INTEGER NOT NULL CHECK (completed BETWEEN 0 AND ${lessonCount}),
        ready_for_practice INTEGER NOT NULL DEFAULT 0
          CHECK (ready_for_practice IN (0, 1)),
        CHECK (completed < ${lessonCount} OR ready_for_practice = 0),
        PRIMARY KEY (email, skill, language)
      ) STRICT;
    `);
    if (progress) {
      db.exec(`
        INSERT INTO lesson_progress (email, skill, language, completed)
          SELECT email, skill, language, completed FROM lesson_progress_v1;
        DROP TABLE lesson_progress_v1;
      `);
    }
    createJourney(db);
  });
}

// Bound both request rate and memory use in this single-process local app.
const attempts: number[] = [];
let hashing = 0;
async function derive(password: string, salt: Uint8Array) {
  const now = Date.now();
  while (attempts.length && attempts[0] <= now - 60_000) attempts.shift();
  if (attempts.length >= 12 || hashing >= 2)
    throw new AccountError(
      429,
      "Too many attempts. Please try again in a minute.",
    );
  attempts.push(now);
  hashing++;
  try {
    return await new Promise<Buffer>((resolve, reject) => {
      scrypt(
        password,
        salt,
        32,
        { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 },
        (error, key) => (error ? reject(error) : resolve(key)),
      );
    });
  } finally {
    hashing--;
  }
}

function digest(token?: string) {
  return token && /^[a-f0-9]{64}$/.test(token)
    ? createHash("sha256").update(token).digest()
    : null;
}

function readProfile(db: DatabaseSync, key: Buffer | null): Profile | null {
  const row = db
    .prepare(
      `
    SELECT email, name, role, goal, language, skill,
           coalesce(completed, 0) AS completed,
           coalesce(ready_for_practice, 0) AS readyForPractice
    FROM accounts LEFT JOIN lesson_progress USING (email, skill, language)
    WHERE email = (SELECT email FROM sessions WHERE digest = ? AND expires > ?)
  `,
    )
    .get(key, Date.now());
  return row ? withJourney(db, profile.parse(row)) : null;
}

// Use an opaque identifier derived from a random per-account salt. A new signup
// cannot impersonate an administrator by entering an unverified email address.
export function creditAccounts(email?: string): string[] {
  const db = openAccounts();
  try {
    const rows = email === undefined
      ? db.prepare("SELECT salt FROM accounts ORDER BY rowid").all()
      : db.prepare("SELECT salt FROM accounts WHERE email = ?").all(email);
    return rows.map(({salt}) => {
      if (!(salt instanceof Uint8Array)) throw new Error("Invalid account.");
      return createHash("sha256").update("hunarloop-wallet:").update(salt).digest("hex").slice(0, 32);
    });
  } finally {
    db.close();
  }
}

export function currentProfile(token?: string): Profile | null {
  const key = digest(token);
  if (!key) return null;
  const db = openAccounts();
  try {
    return readProfile(db, key);
  } finally {
    db.close();
  }
}

// No asynchronous work inside the transaction. Concurrent tabs cannot switch
// the learner's active track between checking a lesson and recording it.
function transaction<T>(db: DatabaseSync, run: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = run();
    db.exec("COMMIT");
    return result;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

type Result = { profile: Profile | null; token?: string | null };

export async function changeAccount(
  value: unknown,
  token?: string,
): Promise<Result> {
  const parsed = action.safeParse(value);
  if (!parsed.success)
    throw new AccountError(422, "Check your details and try again.");
  const input = parsed.data;
  const oldKey = digest(token);
  const db = openAccounts();
  try {
    if (input.action === "logout") {
      db.prepare("DELETE FROM sessions WHERE digest = ?").run(oldKey);
      return { profile: null, token: null };
    }
    if (input.action !== "signup" && input.action !== "login") {
      return transaction(db, () => {
        const current = readProfile(db, oldKey);
        if (!current) throw new AccountError(401, "Please sign in again.");
        const { skill } = input;
        if (input.action === "update") {
          const language = input.language ?? current.language;
          if (!validTrack({ skill, language }))
            throw new AccountError(422, "Choose a language for this skill.");
          db.prepare(
            "UPDATE accounts SET skill = ?, language = ? WHERE email = ?",
          ).run(skill, language, current.email);
          return { profile: readProfile(db, oldKey) };
        }

        if (current.skill !== skill || current.language !== input.language)
          throw new AccountError(
            409,
            "Your learning path changed. Reload and try again.",
          );
        if (input.action === "activity") {
          if (input.step > position(current))
            throw new AccountError(409, "Complete the previous activity first.");
          if (input.result === "skip") {
            if (input.score !== undefined || (input.step % milestoneSize !== 2 && !isVoiceStep(skill, input.step)))
              throw new AccountError(422, "Only optional audio and live activities can be skipped.");
            if (input.step < position(current)) return { profile: current };
          }
          recordActivity(db, current, input);
          return { profile: readProfile(db, oldKey) };
        }
        if (current.journey)
          throw new AccountError(409, "Resume your activity on the new path.");
        if (input.lesson > current.completed)
          throw new AccountError(409, "Complete the previous lesson first.");
        if (input.lesson < current.completed) return { profile: current };

        const theory = input.action === "theory";
        if (!theory && !current.readyForPractice)
          throw new AccountError(
            409,
            "Read or listen to the lesson before practising.",
          );
        if (theory && current.readyForPractice) return { profile: current };

        const completed = theory ? current.completed : current.completed + 1;
        db.prepare(
          `
          INSERT INTO lesson_progress
            (email, skill, language, completed, ready_for_practice)
          VALUES (?, ?, ?, ?, ?)
          ON CONFLICT(email, skill, language) DO UPDATE SET
            completed = excluded.completed,
            ready_for_practice = excluded.ready_for_practice
        `,
        ).run(current.email, skill, input.language, completed, Number(theory));
        return {
          profile: { ...current, completed, readyForPractice: theory },
        };
      });
    }

    const existing = db
      .prepare("SELECT salt, password_hash FROM accounts WHERE email = ?")
      .get(input.email);
    // Do the same password work for unknown addresses and incorrect passwords.
    const salt =
      existing?.salt instanceof Uint8Array ? existing.salt : randomBytes(16);
    const key = await derive(input.password, salt);
    if (
      input.action === "login" &&
      (!(existing?.password_hash instanceof Uint8Array) ||
        !timingSafeEqual(key, existing.password_hash))
    )
      throw new AccountError(401, "Incorrect email or password.");

    const fresh = randomBytes(32).toString("hex");
    const now = Date.now();
    return transaction(db, () => {
      if (input.action === "signup") {
        const result = db
          .prepare(
            `
          INSERT INTO accounts (email, name, role, goal, language, skill, salt, password_hash)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(email) DO NOTHING
        `,
          )
          .run(
            input.email,
            input.name,
            input.role,
            input.goal,
            input.language,
            input.skill,
            salt,
            key,
          );
        if (!result.changes)
          throw new AccountError(
            409,
            "This email already has a local account. Sign in instead.",
          );
      }
      db.prepare("DELETE FROM sessions WHERE digest = ? OR expires <= ?").run(
        oldKey,
        now,
      );
      db.prepare(
        "INSERT INTO sessions (digest, email, expires) VALUES (?, ?, ?)",
      ).run(digest(fresh), input.email, now + sessionSeconds * 1000);
      return { profile: readProfile(db, digest(fresh)), token: fresh };
    });
  } finally {
    db.close();
  }
}
