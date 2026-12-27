import { checkSpace } from "./pg-media";
import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { transaction } from "./postgres";
import {
  mediaReady,
  readMedia,
  saveMedia,
  type MediaAsset,
} from "./cloudinary-media";
import { episodeId, lineId, PodcastLimit } from "./podcast-cache";
import { assembleEpisode, validateTurn } from "./podcast-audio";
import { configured, voicePodcastTurn, type PodcastTurn } from "./sarvam";
import { voices } from "./voices";
import { parseTiming, validateMix } from "./podcast-format";

type Episode = ReturnType<typeof assembleEpisode>;
type Mix = MediaAsset & { timing: string };
const hash = (audio: Buffer, timing = "") =>
  createHash("sha256").update(audio).update(timing).digest("hex");

function unavailable(): never {
  throw new Error("Podcast storage unavailable.");
}

// A database lease coordinates all deployed workers, without a transaction
// spanning external HTTP requests. Crashed workers release their leases by TTL.
export async function claimMedia<T>(
  id: string,
  work: (owner: string) => Promise<T>,
) {
  const owner = randomUUID();
  const deadline = Date.now() + 15_000;
  while (true) {
    const acquired = await transaction(async (db) => {
      const lease = await db.query(
        `insert into pending_lines(id,owner,expires_at)
        values ($1,$2,now()+interval '2 minutes') on conflict(id) do update
        set owner=excluded.owner,expires_at=excluded.expires_at
        where pending_lines.expires_at <= now() returning id`,
        [id, owner],
      );
      return lease.rows.length > 0;
    });
    if (acquired) break;
    if (Date.now() >= deadline) unavailable();
    await delay(250);
  }
  try {
    return await work(owner);
  } finally {
    await transaction((db) =>
      db.query("delete from pending_lines where id=$1 and owner=$2", [
        id,
        owner,
      ]),
    ).catch(() => {}); // Expiring leases are safe even if release fails.
  }
}

// Never call a CDN or a paid service for a preview. A missing DB row is
// different from a failed database read or an unreadable uploaded asset.
export async function missingCloudTurns(turns: PodcastTurn[]) {
  try {
    const ready = mediaReady();
    const ids = turns.map(lineId);
    const found = await transaction(async (db) => {
      if (
        (
          await db.query("select 1 from episodes where id=$1", [
            episodeId(turns),
          ])
        ).rows.length
      )
        return null;
      const lines = await db.query<{ id: string }>(
        "select id from podcast_lines where id = any($1::text[])",
        [ids],
      );
      const unresolved = ids
        .filter((id) => !lines.rows.some((line) => line.id === id))
        .map((id) => "paid:" + id + ".wav");
      if (unresolved.length) {
        const held = await db.query(
          "select id from pending_lines where id=any($1::text[])",
          [unresolved],
        );
        if (held.rows.length) unavailable();
      }
      return lines.rows;
    });
    if (!found) return [];
    const missing = turns.filter(
      (_, i) => !found.some((line) => line.id === ids[i]),
    );
    return missing.length && !ready ? null : missing;
  } catch {
    return null;
  }
}

async function savedLine(id: string) {
  const row = await transaction(
    async (db) =>
      (
        await db.query<MediaAsset>(
          "select public_id,version,checksum from podcast_lines where id=$1",
          [id],
        )
      ).rows[0],
  );
  if (!row) return null;
  const bytes = await readMedia("line", id, row);
  if (hash(bytes) !== row.checksum) unavailable();
  validateTurn(bytes);
  return bytes;
}

async function reserveLine() {
  const permit = await transaction((db) =>
    db.query(`insert into rate_buckets(scope,bucket_key,hits,expires_at)
    values ('podcast-lines','global',1,now()+interval '1 minute')
    on conflict(scope,bucket_key) do update set
      hits=case when rate_buckets.expires_at <= now() then 1 else rate_buckets.hits+1 end,
      expires_at=case when rate_buckets.expires_at <= now() then excluded.expires_at else rate_buckets.expires_at end
    where rate_buckets.expires_at <= now() or rate_buckets.hits<32 returning hits`),
  );
  if (!permit.rows.length) throw new PodcastLimit();
}

async function generateLine(turn: PodcastTurn) {
  if (!mediaReady() || !configured()) unavailable();
  const id = lineId(turn);
  const key = id + ".wav";
  return claimMedia(key, async (owner) => {
    const existing = await savedLine(id);
    if (existing) return existing;
    const receipt = "paid:" + key;
    const held = await transaction((db) =>
      db.query("select id from pending_lines where id=$1", [receipt]),
    );
    if (held.rows.length) unavailable();
    await transaction(checkSpace);
    await reserveLine();
    const bytes = await voicePodcastTurn(turn);
    validateTurn(bytes);
    // This line has already been paid for. If its upload or indexing
    // fails, leave it quarantined until recovered instead of billing again.
    const hold = await transaction((db) =>
      db.query(
        `insert into pending_lines(id, owner, expires_at)
         select $3,owner,'infinity' from pending_lines
         where id=$1 and owner=$2 returning id`,
        [key, owner, receipt],
      ),
    );
    if (!hold.rows.length) unavailable();
    const asset = await saveMedia("line", id, bytes);
    const locale = voices.hinglish.some((s) => s === turn.speaker)
      ? "hinglish"
      : turn.language_code.split("-")[0];
    await transaction(async (db) => {
      await db.query(
        `insert into podcast_lines(id,public_id,version,checksum,locale,voice)
        values ($1,$2,$3,$4,$5,$6)`,
        [id, asset.public_id, asset.version, hash(bytes), locale, turn.speaker],
      );
      await db.query("delete from pending_lines where id=$1 and owner=$2", [
        receipt,
        owner,
      ]);
    });
    return bytes;
  });
}

export async function cloudPrompt(turn: PodcastTurn, allowGeneration: boolean) {
  const saved = await savedLine(lineId(turn));
  if (saved) return saved;
  if (!allowGeneration) unavailable();
  return generateLine(turn);
}

async function mixRow(id: string) {
  return transaction(
    async (db) =>
      (
        await db.query<Mix>(
          "select public_id,version,checksum,timing from episodes where id=$1",
          [id],
        )
      ).rows[0],
  );
}

async function readMix(id: string, row: Mix) {
  const audio = await readMedia("mix", id, row);
  if (hash(audio, row.timing) !== row.checksum) unavailable();
  validateMix(audio);
  const timing = parseTiming(row.timing);
  if (Math.round(timing.duration * 48_000) !== audio.length - 44) unavailable();
  return { audio, ...timing };
}

async function storeMix(id: string, lines: string[], episode: Episode) {
  return claimMedia("mix:" + id, async () => {
    if (await mixRow(id)) return;
    const asset = await saveMedia("mix", id, episode.audio);
    const timing = JSON.stringify({
      cues: episode.cues,
      duration: episode.duration,
    });
    await transaction(async (db) => {
      await db.query(
        "insert into episodes(id,public_id,version,timing,checksum) values ($1,$2,$3,$4,$5)",
        [
          id,
          asset.public_id,
          asset.version,
          timing,
          hash(episode.audio, timing),
        ],
      );
      await db.query(
        `insert into episode_lines(episode_id,position,line_id)
        select $1,(ord-1)::smallint,line_id from unnest($2::text[]) with ordinality t(line_id,ord)`,
        [id, lines],
      );
    });
  });
}

export async function cloudPodcast(
  turns: PodcastTurn[],
  allowGeneration: boolean,
) {
  const id = episodeId(turns);
  const row = await mixRow(id);
  if (row?.public_id.startsWith("postgres/mix-")) allowGeneration = false;
  else if (row) {
    try {
      return await readMix(id, row);
    } catch {
      allowGeneration = false;
    } // Only a free rebuild is allowed.
  }
  const ids = turns.map(lineId);
  // Read ALL previous clips before charging for any new one.
  const clips = await Promise.all(ids.map(savedLine));
  const lines: Buffer[] = [];
  for (const [i, clip] of clips.entries()) {
    if (clip) lines.push(clip);
    else if (allowGeneration) lines.push(await generateLine(turns[i]));
    else unavailable();
  }
  const mix = assembleEpisode(lines);
  if (!row && mediaReady()) {
    // All four source clips are already durable.
    await storeMix(id, ids, mix).catch(() => {});
  }
  return mix;
}
