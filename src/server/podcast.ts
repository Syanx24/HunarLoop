import "server-only";
import { createHash, randomUUID } from "node:crypto";
import {
  mkdir,
  readFile,
  rename,
  stat,
  unlink,
  writeFile,
} from "node:fs/promises";
import { join } from "node:path";
import type { Skill, SpokenLanguage } from "@/lib/profile";
import { coreEpisode } from "@/lib/core-episodes";
import { salesEpisode } from "@/lib/sales-episodes";
import { northEpisodes } from "@/lib/podcast-north";
import { southEpisodes } from "@/lib/podcast-south";
import { dataDirectory } from "./data-directory";
import { assembleEpisode, validateTurn } from "./podcast-audio";
import { configured, voicePodcastTurn, type PodcastTurn } from "./sarvam";

// Each pair is ordered by role: Mira asks, Kabir answers. Keep the same
// two personas for a language across every course and episode.
const voices = {
  en: ["sanchita_en_companion", "dev_en_conversational"],
  hi: ["shreya_hi_conversational", "kabir_hi_conversational"],
  hinglish: ["sanchita_enhi_companion", "shubh_enhi_companion"],
  bn: ["roopa_bn_conversational", "arnab_bn_conversation"],
  ta: ["nila_ta_customer", "ilango_ta_customer"],
  te: ["sravani_te_companion", "charan_te_companion"],
  mr: ["ishita_mr_conversational", "nilesh_mr_conversation"],
  gu: ["pooja_gu_conversational", "bhavik_gu_conversation"],
  kn: ["chaitra_kn_conversation", "chetan_kn_conversation"],
  ml: ["anagha_ml_companion", "midhun_ml_companion"],
} as const satisfies Record<SpokenLanguage, readonly [string, string]>;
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
  return (
    await Promise.all(
      turns.map(async (turn) => {
        const entry = await stat(fileFor(turn)).catch(() => null);
        return entry?.isFile() && entry.size > 44 && entry.size <= 1_510_000;
      }),
    )
  ).every(Boolean);
}

export class PodcastLimit extends Error {}
const inFlight = new Map<string, Promise<Buffer>>();
const calls: number[] = [];

// A successful turn survives a failure in the next one. Different programming
// tracks can reuse the same spoken explanation without another provider call.
async function getTurn(turn: PodcastTurn, path: string): Promise<Buffer> {
  const cached = await readFile(path).catch(() => null);
  if (cached) {
    try {
      validateTurn(cached);
      return cached;
    } catch {
      /* Replace an incomplete or invalid cache entry. */
    }
  }
  if (!configured()) throw new Error("No speech provider.");
  const now = Date.now();
  while (calls.length && calls[0] <= now - 60_000) calls.shift();
  if (calls.length >= 32) throw new PodcastLimit();
  calls.push(now);
  const bytes = await voicePodcastTurn(turn);
  validateTurn(bytes);
  const temp = path + "." + randomUUID() + ".tmp";
  try {
    await mkdir(join(dataDirectory(), "podcasts"), {
      recursive: true,
      mode: 0o700,
    });
    await writeFile(temp, bytes, { mode: 0o600, flag: "wx" });
    await rename(temp, path);
  } catch {
    // A read-only filesystem must not prevent playback of valid audio.
    await unlink(temp).catch(() => {});
  }
  return bytes;
}
function sharedTurn(turn: PodcastTurn) {
  const path = fileFor(turn);
  const current = inFlight.get(path);
  if (current) return current;
  const pending = getTurn(turn, path).finally(() => {
    inFlight.delete(path);
  });
  inFlight.set(path, pending);
  return pending;
}

async function voicePair(turns: PodcastTurn[]) {
  const pair = await Promise.allSettled(turns.map(sharedTurn));
  return pair.map((result) => {
    if (result.status === "rejected") throw result.reason;
    return result.value;
  });
}
export async function renderPodcast(turns: PodcastTurn[]) {
  // Keep the request burst small. A failed first pair stops further spending.
  const opening = await voicePair(turns.slice(0, 2));
  const followUp = await voicePair(turns.slice(2));
  return assembleEpisode([...opening, ...followUp]);
}
