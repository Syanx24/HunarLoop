// Read-only by default. Pass only a trusted, stopped HunarLoop podcast cache.
// No account data, transcripts, settings, environment files or learner audio.
import { createHash } from "node:crypto";
import { lstatSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { registerHooks } from "node:module";

// Resolve the same local TypeScript paths as Next when using the Node 24 CLI.
const src = new URL("../src/", import.meta.url);
registerHooks({
  resolve(specifier, context, resolve) {
    if (
      context.parentURL?.startsWith(src.href) &&
      (specifier.startsWith("./") ||
        specifier.startsWith("../") ||
        specifier.startsWith("@/"))
    ) {
      const moduleURL = specifier.startsWith("@/")
        ? new URL(specifier.slice(2), src)
        : new URL(specifier, context.parentURL);
      if (
        moduleURL.href.startsWith(src.href) &&
        !moduleURL.pathname.endsWith(".ts")
      ) {
        return resolve(moduleURL.href + ".ts", context);
      }
    }
    return resolve(specifier, context);
  },
});

function verify(ok) {
  if (!ok) throw new Error("Cache verification failed.");
}

const digest = (a, b = "") =>
  createHash("sha256").update(a).update(b).digest("hex");
const validId = /^[a-f0-9]{64}$/;

async function inventory(dir) {
  const { podcastTurns } = await import("../src/server/podcast-turns.ts");
  const { lessonCount, spokenLanguages } =
    await import("../src/lib/profile.ts");
  const { episodeId, lineId } = await import("../src/server/podcast-cache.ts");
  const { validateTurn } = await import("../src/server/podcast-audio.ts");
  const { parseTiming, validateMix, validFrames, mp3Id, header, rate } =
    await import("../src/server/podcast-format.ts");

  const lineDetails = new Map(),
    episodeDetails = new Map();
  for (const skill of ["dsa", "aiml", "communication", "sales"]) {
    for (const locale of spokenLanguages) {
      for (let i = 0; i < lessonCount; i++) {
        const turns = podcastTurns(skill, i, locale);
        episodeDetails.set(episodeId(turns), turns.map(lineId));
        for (const turn of turns)
          lineDetails.set(lineId(turn), { locale, voice: turn.speaker });
      }
    }
  }

  verify(lstatSync(dir).isDirectory());
  const lines = new Map(),
    mixes = [],
    compressed = new Map(),
    samples = new Map();
  for (const name of readdirSync(dir)) {
    if (!name.endsWith(".wav")) continue;
    const id = name.slice(0, -4),
      path = join(dir, name),
      info = lstatSync(path);
    verify(validId.test(id) && info.isFile() && info.size <= 1_505_536);
    const audio = readFileSync(path);
    validateTurn(audio);
    lines.set(id, {
      kind: "line",
      id,
      audio,
      checksum: digest(audio),
      ...lineDetails.get(id),
    });
  }
  const file = join(dir, "cache.sqlite");
  verify(lstatSync(file).isFile());
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    for (const row of db
      .prepare("select id,audio,timing,checksum from episodes")
      .iterate()) {
      const { id, timing, checksum } = row;
      verify(
        validId.test(id) &&
          typeof timing === "string" &&
          timing.length <= 512 &&
          row.audio instanceof Uint8Array &&
          digest(row.audio, timing) === checksum,
      );
      const audio = Buffer.from(row.audio);
      validateMix(audio);
      const { duration } = parseTiming(timing);
      verify(Math.round(duration * rate) * 2 === audio.length - header);
      const mp3 = mp3Id(audio);
      samples.set(mp3, (audio.length - header) / 2);
      const refs = episodeDetails.get(id) ?? [];
      mixes.push({
        kind: "mix",
        id,
        audio,
        timing,
        checksum,
        mp3,
        refs: refs.every((line) => lines.has(line)) ? refs : [],
      });
    }
    if (
      db
        .prepare(
          "select 1 from sqlite_schema where type='table' and name='podcast_mp3'",
        )
        .get()
    ) {
      for (const row of db
        .prepare("select id,audio,checksum from podcast_mp3")
        .iterate()) {
        const { id, checksum } = row;
        verify(
          validId.test(id) &&
            row.audio instanceof Uint8Array &&
            digest(id, row.audio) === checksum &&
            samples.has(id) &&
            validFrames(row.audio, samples.get(id)),
        );
        compressed.set(id, {
          kind: "mp3",
          id,
          checksum,
          audio: Buffer.from(row.audio),
        });
      }
    }
  } finally {
    db.close();
  }
  for (const item of mixes) if (!compressed.has(item.mp3)) item.mp3 = null;
  const items = [...lines.values(), ...compressed.values(), ...mixes];
  verify(items.length > 0);
  console.log(
    "Validated",
    lines.size,
    "clips,",
    mixes.length,
    "episodes,",
    compressed.size,
    "MP3s,",
    items.reduce((sum, item) => sum + item.audio.length, 0),
    "bytes.",
  );
  console.log(
    "Current catalogue links",
    mixes.filter((item) => item.refs.length).length,
    "episodes. Older recordings and authored practice prompts retain their original cache IDs.",
  );
  return items;
}

async function apply(items) {
  const { cloudEnabled, transaction } =
    await import("../src/server/postgres.ts");
  const { mediaReady, saveMedia, readMedia } =
    await import("../src/server/cloudinary-media.ts");
  verify(cloudEnabled() && !mediaReady());
  const tables = { line: "podcast_lines", mix: "episodes", mp3: "podcast_mp3" };
  let added = 0;
  for (const item of items) {
    const { kind, id, checksum, audio } = item;
    const table = tables[kind];
    const row = await transaction(async (db) => {
      verify(
        (await db.query("select enabled from settings where id=1")).rows[0]
          ?.enabled === false,
      );
      return (await db.query("select * from " + table + " where id=$1", [id]))
        .rows[0];
    });
    if (row)
      verify(
        row.checksum === checksum &&
          (kind !== "mix" || row.timing === item.timing),
      );
    const saved = row ?? (await saveMedia(kind, id, audio));
    // Check the authenticated original, including an earlier interrupted import.
    verify((await readMedia(kind, id, saved)).equals(audio));
    const values = [id, saved.public_id, saved.version, checksum];
    await transaction(async (db) => {
      if (!row) {
        if (kind === "line")
          await db.query(
            "insert into podcast_lines(id,public_id,version,checksum,locale,voice) values ($1,$2,$3,$4,$5,$6)",
            [...values, item.locale ?? null, item.voice ?? null],
          );
        else if (kind === "mp3")
          await db.query(
            "insert into podcast_mp3(id,public_id,version,checksum) values ($1,$2,$3,$4)",
            values,
          );
        else
          await db.query(
            "insert into episodes(id,public_id,version,checksum,timing,mp3_id) values ($1,$2,$3,$4,$5,$6)",
            [...values, item.timing, item.mp3],
          );
      }
      if (kind !== "mix") return;
      if (row && item.mp3 && !row.mp3_id)
        await db.query(
          "update episodes set mp3_id=$2 where id=$1 and mp3_id is null",
          [id, item.mp3],
        );
      for (const [position, line] of item.refs.entries()) {
        await db.query(
          "insert into episode_lines(episode_id,position,line_id) values ($1,$2,$3) on conflict do nothing",
          [id, position, line],
        );
      }
    });
    if (!row) added++;
  }
  console.log(
    "Verified",
    items.length,
    "remote recordings,",
    added,
    "new rows. Generation settings were not changed.",
  );
}

const [dir, mode, ...rest] = process.argv.slice(2);
if (
  !dir ||
  dir.startsWith("-") ||
  (mode !== undefined && mode !== "--apply") ||
  rest.length
) {
  console.error(
    "Usage: node --conditions=react-server scripts/backfill-podcasts.mjs <podcasts-directory> [--apply]",
  );
  process.exitCode = 1;
} else {
  let stage =
    "local validation. Check the podcast backup path, Node 24 and --conditions=react-server";
  try {
    const items = await inventory(dir);
    if (mode === "--apply") {
      stage =
        "remote verification. Check the database, Cloudinary, and paused generation settings before retrying";
      await apply(items);
    } else console.log("Dry run only. No network access or uploads.");
  } catch {
    // Never echo SDK exceptions, private filenames, database URLs or signed URLs.
    console.error("Podcast import stopped during " + stage + ".");
    process.exitCode = 1;
  }
}
