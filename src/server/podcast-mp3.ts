import "server-only";
import { createHash } from "node:crypto";
import { join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { setImmediate as yieldToServer } from "node:timers/promises";
import { dataDirectory } from "./data-directory";
import { episodeId, openCache, withLineClaim } from "./podcast-cache";
import { transaction, cloudEnabled } from "./postgres";
import {
  readMedia,
  saveMedia,
  mediaReady,
  type MediaAsset,
} from "./cloudinary-media";
import { claimMedia } from "./pg-podcast";
import type { PodcastTurn } from "./sarvam";

import {
  rate,
  header,
  validFrames,
  validateMix,
  mp3Id,
  parseTiming,
} from "./podcast-format";

const pending = new Map<string, Promise<Buffer>>();

async function encode(wav: Buffer) {
  const { Mp3Encoder } = await import("@breezystack/lamejs");
  const encoder = new Mp3Encoder(1, rate, 128);
  const pcm = new Int16Array(1152);
  const chunks: Buffer[] = [];
  const samples = (wav.length - header) / 2;
  for (let i = 0; i < samples; i += pcm.length) {
    const count = Math.min(pcm.length, samples - i);
    for (let j = 0; j < count; j++)
      pcm[j] = wav.readInt16LE(header + 2 * (i + j));
    chunks.push(Buffer.from(encoder.encodeBuffer(pcm.subarray(0, count))));
    if (chunks.length % 20 === 0) await yieldToServer();
  }
  chunks.push(Buffer.from(encoder.flush()));
  const mp3 = Buffer.concat(chunks);
  if (!validFrames(mp3, samples)) throw new Error("Invalid podcast MP3.");
  return mp3;
}

function checksum(id: string, bytes: Uint8Array) {
  return createHash("sha256").update(id).update(bytes).digest("hex");
}

async function cachedMix(id: string, wav: Buffer) {
  let db: DatabaseSync | undefined;
  try {
    db = openCache();
    db.exec(`CREATE TABLE IF NOT EXISTS podcast_mp3 (
      id TEXT PRIMARY KEY, audio BLOB NOT NULL, checksum TEXT NOT NULL
    ) STRICT`);
  } catch {
    db?.close();
    return encode(wav);
  }
  try {
    const samples = (wav.length - header) / 2;
    const query = db.prepare(`SELECT audio, checksum FROM podcast_mp3
      WHERE id = ? AND length(audio) <= ? AND length(checksum) = 64`);
    function saved() {
      const row = query.get(id, (Math.ceil(samples / 576) + 3) * 384);
      if (
        row?.audio instanceof Uint8Array &&
        validFrames(row.audio, samples) &&
        row.checksum === checksum(id, row.audio)
      )
        return Buffer.from(row.audio);
    }
    const hit = saved();
    if (hit) return hit;
    const save = db.prepare(`INSERT OR REPLACE INTO podcast_mp3
      (id, audio, checksum) VALUES (?, ?, ?)`);
    // Share the same cross-worker claim mechanism as the lossless clips.
    return await withLineClaim(db, id + ".mp3", async () => {
      const existing = saved();
      if (existing) return existing;
      const mp3 = await encode(wav);
      save.run(id, mp3, checksum(id, mp3));
      return mp3;
    });
  } finally {
    db.close();
  }
}

type CachedMP3 = MediaAsset & { id: string; timing: string };

async function readMP3(row: MediaAsset, id: string, samples: number) {
  const bytes = await readMedia("mp3", id, row);
  if (checksum(id, bytes) !== row.checksum || !validFrames(bytes, samples))
    throw new Error("Invalid cached MP3.");
  return bytes;
}

// On a normal hit, deliver the verified compressed audio in one CDN request.
// Never download the much larger WAV just to rediscover its linked MP3.
export async function cachedPodcastMp3(turns: PodcastTurn[]) {
  if (!cloudEnabled()) return null;
  try {
    const row = await transaction(
      async (db) =>
        (
          await db.query<CachedMP3>(
            `select m.id,m.public_id,m.version,m.checksum,e.timing
       from episodes e join podcast_mp3 m on e.mp3_id=m.id where e.id=$1`,
            [episodeId(turns)],
          )
        ).rows[0],
    );
    if (!row) return null;
    const timing = parseTiming(row.timing);
    const audio = await readMP3(
      row,
      row.id,
      Math.round(timing.duration * rate),
    );
    return { audio, ...timing };
  } catch {
    return null; // Fallback is re-encoding from an existing WAV.
  }
}

async function postgresMP3(id: string, wav: Buffer, turns?: PodcastTurn[]) {
  const samples = (wav.length - header) / 2;
  let rendered: Buffer | undefined;
  try {
    const result = await claimMedia(id + ".mp3", async () => {
      const row = await transaction(
        async (db) =>
          (
            await db.query<MediaAsset>(
              "select public_id,version,checksum from podcast_mp3 where id=$1",
              [id],
            )
          ).rows[0],
      );
      if (row) return readMP3(row, id, samples);
      rendered = await encode(wav);
      if (!mediaReady()) return rendered;
      const asset = await saveMedia("mp3", id, rendered);
      const digest = checksum(id, rendered);
      await transaction((db) =>
        db.query(
          "insert into podcast_mp3(id,public_id,version,checksum) values ($1,$2,$3,$4)",
          [id, asset.public_id, asset.version, digest],
        ),
      );
      return rendered;
    });
    if (turns && mediaReady()) {
      await transaction((db) =>
        db.query(
          "update episodes set mp3_id=$2 where id=$1 and mp3_id is distinct from $2",
          [episodeId(turns), id],
        ),
      ).catch(() => {});
    }
    return result;
  } catch {
    return rendered ?? encode(wav);
  }
}

export async function podcastMp3(
  wav: Buffer,
  turns?: PodcastTurn[],
): Promise<Buffer> {
  validateMix(wav);
  const id = mp3Id(wav);
  if (cloudEnabled()) return postgresMP3(id, wav, turns);
  const key = join(dataDirectory(), id);
  const active = pending.get(key);
  if (active) return active;
  const result = cachedMix(id, wav).finally(() => pending.delete(key));
  pending.set(key, result);
  return result;
}
