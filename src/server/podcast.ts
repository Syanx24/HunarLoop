import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { open, readFile, rename, unlink } from "node:fs/promises";
import { basename, join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import type { Skill, SpokenLanguage } from "@/lib/profile";
import { coreEpisode } from "@/lib/core-episodes";
import { salesEpisode } from "@/lib/sales-episodes";
import { northEpisodes } from "@/lib/podcast-north";
import { southEpisodes } from "@/lib/podcast-south";
import { dataDirectory } from "./data-directory";
import { assembleEpisode, validateTurn } from "./podcast-audio";
import {
  episodeId,
  openCache,
  savedEpisode,
  saveEpisode,
  withLineClaim,
} from "./podcast-cache";
import { configured, voicePodcastTurn, type PodcastTurn } from "./sarvam";

import { voices } from "./voices";
export { voices };

const translated = { ...northEpisodes, ...southEpisodes };

export function dialogueFor(
  skill: Skill,
  lesson: number,
  spoken: SpokenLanguage,
): readonly string[] {
  if (skill === "sales") return salesEpisode(spoken, lesson);
  if (spoken === "en") return coreEpisode(skill, lesson);
  return translated[spoken][skill][lesson];
}
export function podcastTurns(
  skill: Skill,
  lesson: number,
  spoken: SpokenLanguage,
): PodcastTurn[] {
  const lines = dialogueFor(skill, lesson, spoken);
  return lines.map((text, i) => ({
    model: "bulbul:v4-flash",
    text,
    speaker: voices[spoken][i % 2],
    language_code: (spoken === "hinglish" ? "hi" : spoken) + "-IN",
    speech_sample_rate: 24000,
    output_audio_codec: "wav",
    // A curious, slightly quicker question and a more measured explanation.
    pace: [1.01, 0.97, 1.03, 0.96][i],
    temperature: i % 2 === 0 ? 0.65 : 0.54,
  }));
}

function fileFor(turn: PodcastTurn) {
  const id = createHash("sha256").update(JSON.stringify(turn)).digest("hex");
  return join(dataDirectory(), "podcasts", id + ".wav");
}

export async function isCached(turns: PodcastTurn[]) {
  const episode = savedEpisode(episodeId(turns));
  if (episode && episode !== "unavailable") return true;
  try {
    const clips = await Promise.all(turns.map((t) => readTurn(fileFor(t))));
    return clips.every(Boolean);
  } catch {
    return false;
  }
}

export class PodcastLimit extends Error {}
const inFlight = new Map<string, Promise<ReturnType<typeof assembleEpisode>>>();
const calls: number[] = [];

async function readTurn(path: string) {
  const bytes = await readFile(path).catch((e: NodeJS.ErrnoException) => {
    if (e.code === "ENOENT") return null;
    // A temporary storage error must never be treated as a paid cache miss.
    throw e;
  });
  if (!bytes) return null;
  try {
    validateTurn(bytes);
    return bytes;
  } catch {
    return null;
  }
}

function reserveCall() {
  const now = Date.now();
  while (calls.length && calls[0] <= now - 60_000) calls.shift();
  if (calls.length >= 32) throw new PodcastLimit();
  calls.push(now);
}

// Retain every successful line even if a later request fails. The paths match
// older installations, so existing recordings never need a paid migration.
async function getTurn(turn: PodcastTurn, db: DatabaseSync | null) {
  const path = fileFor(turn);
  const cached = await readTurn(path);
  if (cached) return cached;
  if (!db || !configured()) throw new Error("Podcast generation unavailable.");
  return withLineClaim(db, basename(path), async () => {
    const saved = await readTurn(path);
    if (saved) return saved;
    // Establish a writable destination before asking Sarvam for a paid line.
    const temp = path + "." + randomUUID() + ".tmp";
    const file = await open(temp, "wx", 0o600);
    try {
      let bytes: Buffer;
      try {
        reserveCall();
        bytes = await voicePodcastTurn(turn);
        validateTurn(bytes);
        await file.writeFile(bytes);
        await file.sync();
      } finally {
        await file.close();
      }
      await rename(temp, path);
      return bytes;
    } catch (error) {
      await unlink(temp).catch(() => {});
      throw error;
    }
  });
}

// Only server-authored practice questions belong in this shared cache.
// Learner speech and replies derived from a transcript stay out of it.
export async function fixedPromptAudio(turn: PodcastTurn, allowGeneration: boolean) {
  const saved = await readTurn(fileFor(turn));
  if (saved) return saved;
  if (!allowGeneration || !configured()) throw new Error("No cached prompt.");
  const db = openCache();
  try {
    return await getTurn(turn, db);
  } finally {
    db.close();
  }
}

async function voicePair(turns: PodcastTurn[], db: DatabaseSync | null) {
  const pair = await Promise.allSettled(turns.map((turn) => getTurn(turn, db)));
  return pair.map((result) => {
    if (result.status === "rejected") throw result.reason;
    return result.value;
  });
}

async function buildEpisode(
  turns: PodcastTurn[],
  id: string,
  replayOnly: boolean,
) {
  let db: DatabaseSync | null = null;
  try {
    if (!replayOnly) db = openCache();
  } catch {
    // A read-only directory can still serve the original WAV clips.
    console.warn("Podcast storage unavailable. New speech requests disabled.");
  }
  try {
    // A failed first pair stops further spending.
    const opening = await voicePair(turns.slice(0, 2), db);
    const followUp = await voicePair(turns.slice(2), db);
    const episode = assembleEpisode([...opening, ...followUp]);
    if (db) {
      try {
        saveEpisode(db, id, episode);
      } catch {
        // All four WAV files are durable, so replay remains free.
        console.warn(
          "Could not save the mix. Keeping the original podcast clips.",
        );
      }
    }
    return episode;
  } finally {
    db?.close();
  }
}

export async function renderPodcast(turns: PodcastTurn[]) {
  const id = episodeId(turns);
  const key = join(dataDirectory(), id);
  const pending = inFlight.get(key);
  if (pending) return pending;
  const saved = savedEpisode(id);
  if (saved && saved !== "unavailable") return saved;
  const building = buildEpisode(turns, id, saved === "unavailable").finally(
    () => inFlight.delete(key),
  );
  inFlight.set(key, building);
  return building;
}
