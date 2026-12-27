import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { mkdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { setTimeout as delay } from "node:timers/promises";
import { dataDirectory } from "./data-directory";
import type { assembleEpisode } from "./podcast-audio";
import type { PodcastTurn } from "./sarvam";

type Episode = ReturnType<typeof assembleEpisode>;

export class PodcastLimit extends Error {}

export function lineId(turn: PodcastTurn) {
  return createHash("sha256").update(JSON.stringify(turn)).digest("hex");
}

// The ordered script and voice settings identify the recording across all
// accounts and practice tracks. Bump the version if the mixing rules change.
export function episodeId(turns: PodcastTurn[]) {
  return createHash("sha256")
    .update("mix-v1:" + JSON.stringify(turns))
    .digest("hex");
}

function databasePath() {
  return join(dataDirectory(), "podcasts", "cache.sqlite");
}

export function openCache() {
  mkdirSync(join(dataDirectory(), "podcasts"), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(databasePath(), { timeout: 1500 });
  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS episodes (
        id TEXT PRIMARY KEY, audio BLOB NOT NULL, timing TEXT NOT NULL,
        checksum TEXT NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS pending_lines (
        id TEXT PRIMARY KEY, owner TEXT NOT NULL, expires INTEGER NOT NULL
      ) STRICT;
    `);
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}

function checksum(audio: Uint8Array, timing: string) {
  return createHash("sha256").update(audio).update(timing).digest("hex");
}

// A miss permits a new render. An inaccessible database permits only replay
// of saved clips, so an I/O error cannot trigger a second purchase.
export function savedEpisode(id: string): Episode | "unavailable" | null {
  let db: DatabaseSync | undefined;
  try {
    const file = databasePath();
    if (!statSync(file, { throwIfNoEntry: false })) return null;
    db = new DatabaseSync(file, { readOnly: true, timeout: 1500 });
    // A concurrent process may have just created the empty database.
    if (!db.prepare("SELECT 1 FROM sqlite_schema WHERE name='episodes'").get())
      return null;
    const row = db.prepare("SELECT * FROM episodes WHERE id = ?").get(id);
    if (
      !(row?.audio instanceof Uint8Array) ||
      typeof row.timing !== "string" ||
      checksum(row.audio, row.timing) !== row.checksum
    )
      return null;
    const { cues, duration } = JSON.parse(row.timing);
    return { audio: Buffer.from(row.audio), cues, duration };
  } catch {
    return "unavailable";
  } finally {
    db?.close();
  }
}

export function saveEpisode(db: DatabaseSync, id: string, episode: Episode) {
  const { audio, cues, duration } = episode;
  const timing = JSON.stringify({ cues, duration });
  db.prepare(
    "INSERT OR REPLACE INTO episodes (id, audio, timing, checksum) VALUES (?, ?, ?, ?)",
  ).run(id, audio, timing, checksum(audio, timing));
}

// Coordinate distinct server workers without holding a write transaction
// across a network call. A crashed owner expires well after the 12s TTS limit.
export async function withLineClaim(
  db: DatabaseSync,
  id: string,
  generate: () => Promise<Buffer>,
) {
  const owner = randomUUID();
  const claim = db.prepare(`
    INSERT INTO pending_lines VALUES (?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET owner = excluded.owner, expires = excluded.expires
    WHERE pending_lines.expires <= ?
  `);
  const deadline = Date.now() + 13_000;
  while (true) {
    const now = Date.now();
    if (claim.run(id, owner, now + 60_000, now).changes) break;
    if (now >= deadline) throw new Error("Podcast line is still being saved.");
    await delay(75);
  }
  try {
    return await generate();
  } finally {
    db.prepare("DELETE FROM pending_lines WHERE id = ? AND owner = ?").run(
      id,
      owner,
    );
  }
}
