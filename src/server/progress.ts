import "server-only";
import type { DatabaseSync } from "node:sqlite";
import {
  activitiesPerLesson, activityCount, activityXP, milestoneSize, position, treasureXP,
  type Journey, type Profile,
} from "@/lib/profile";

export function createJourney(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS activities (
      email TEXT NOT NULL REFERENCES accounts(email) ON DELETE CASCADE,
      skill TEXT NOT NULL, language TEXT NOT NULL,
      step INTEGER NOT NULL CHECK(step >= 0 AND step < ` + activityCount + `),
      passed INTEGER NOT NULL CHECK(passed IN (0,1)),
      review INTEGER NOT NULL CHECK(review IN (0,1)),
      score INTEGER CHECK(score BETWEEN 0 AND 100),
      PRIMARY KEY(email, skill, language, step)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS practice_days (
      email TEXT NOT NULL REFERENCES accounts(email) ON DELETE CASCADE,
      day INTEGER NOT NULL,
      PRIMARY KEY(email, day)
    ) STRICT;
    PRAGMA user_version = 3;
  `);
}

// Kolkata calendar days have a fixed UTC+05:30 offset.
function today() {
  return Math.floor((Date.now() + 330 * 60_000) / 86_400_000);
}

export function withJourney(db: DatabaseSync, profile: Profile): Profile {
  const { email, skill, language } = profile;
  const rows = db.prepare(`
    SELECT step, passed, review, score FROM activities
    WHERE email = ? AND skill = ? AND language = ? ORDER BY step
  `).all(email, skill, language);
  const days = db.prepare(
    "SELECT day FROM practice_days WHERE email = ? ORDER BY day DESC",
  ).iterate(email);
  let streak = 0;
  let expected = today();
  for (const {day} of days) {
    if (!streak && day === expected - 1) expected--;
    if (day !== expected) break;
    expected--;
    streak++;
  }
  if (!rows.length && !streak) return profile;
  const journey: Journey = {cursor: position(profile), review: [], scores: {}, xp: 0, streak};
  for (const row of rows) {
    const step = Number(row.step);
    if (row.passed) journey.cursor = Math.max(journey.cursor, step + 1);
    if (row.review) journey.review.push(step);
    if (typeof row.score === "number") journey.scores[step] = row.score;
  }
  journey.xp = journey.cursor * activityXP + Math.floor(journey.cursor / milestoneSize) * treasureXP;
  return {...profile, journey};
}

// Called inside the account transaction. Passing the same step twice cannot
// unlock a further activity or award the treasure twice.
export function recordActivity(
  db: DatabaseSync, profile: Profile,
  input: {step: number; result: "pass" | "miss"; score?: number},
) {
  const {email, skill, language} = profile;
  const {step, result, score} = input;
  const cursor = position(profile);
  const passed = result === "pass";
  db.prepare(`
    INSERT INTO activities (email, skill, language, step, passed, review, score)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(email, skill, language, step) DO UPDATE SET
      passed = max(passed, excluded.passed),
      review = CASE WHEN excluded.review = 1 THEN 1
                    WHEN excluded.step < ? THEN 0 ELSE review END,
      score = coalesce(excluded.score, score)
  `).run(email, skill, language, step, Number(passed), Number(!passed), score ?? null, cursor);
  if (!passed) return;
  db.prepare("INSERT OR IGNORE INTO practice_days VALUES (?, ?)").run(email, today());
  if (step !== cursor) return;
  const next = cursor + 1;
  db.prepare(`
    INSERT INTO lesson_progress (email, skill, language, completed, ready_for_practice)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(email, skill, language) DO UPDATE SET
      completed = excluded.completed, ready_for_practice = excluded.ready_for_practice
  `).run(email, skill, language, Math.floor(next / activitiesPerLesson), Number(next % activitiesPerLesson === 3));
}
