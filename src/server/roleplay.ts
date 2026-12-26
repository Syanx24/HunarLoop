import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import type { RolePath, RoleState } from "@/lib/roleplay";
import { roleScene, type Scene } from "./roleplay-scenes";
import { examples, gapReport, localMark, modelMark, nextPrompt, type Mark } from "./roleplay-grading";
import { configured, request, voicePodcastTurn, type PodcastTurn } from "./sarvam";
import { fixedPromptAudio, voices } from "./podcast";
import { validateTurn } from "./podcast-audio";
import { validRecording } from "./audio";
import { beginDebit, finishDebit, requireDebit, reverseDebit } from "./credits";
import { withSpend } from "./meter";

export class RoleError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

type Charge = { userId: string; requestId: string };

type Session = {
  owner: string;
  charge?: Charge;
  path: RolePath;
  expires: number;
  scene: Scene;
  state: RoleState;
  marks: Mark[];
  pending?: { answer: string; turn: number; result: Promise<RoleState> };
  privateAudio: Map<number, Promise<Buffer>>;
  lastRecording?: { digest: string; result: Promise<string> };
};

const sessions = new Map<string, Session>();
const calls: number[] = [];
const lifetime = 20 * 60_000;

function reserve() {
  const now = Date.now();
  while (calls.length && calls[0] < now - 60_000) calls.shift();
  if (calls.length >= 36) throw new RoleError(429, "Please try a sample or wait a minute.");
  calls.push(now);
}

function prune() {
  const now = Date.now();
  for (const [key, s] of sessions) {
    if (s.expires <= now) sessions.delete(key);
  }
}

// Sessions belong to one sign-in and one lesson. Never store the cookie,
// the microphone recording or generated reactions on disk.
function owner(cookie: string) {
  return createHash("sha256").update(cookie).digest("hex");
}

export function startRole(cookie: string, path: RolePath, charge?: Charge): RoleState {
  prune();
  const scene = roleScene(path);
  if (charge) {
    if (!configured()) throw new RoleError(503, "Live practice unavailable.");
    // Retry a lost Start response without creating another hold or another call.
    for (const session of sessions.values()) {
      if (session.charge?.userId === charge.userId && session.charge.requestId === charge.requestId) {
        return findRole(cookie, path, session.state.id).state;
      }
    }
    beginDebit(charge.userId, charge.requestId, "voice");
  }
  if (sessions.size >= 64) {
    // Keep the finite free demo pool from evicting live calls.
    const oldest = [...sessions.values()].find((s) => !s.charge || s.state.report);
    if (oldest) sessions.delete(oldest.state.id);
    else {
      if (charge) reverseDebit(charge.userId, charge.requestId);
      throw new RoleError(429, "Please try again later.");
    }
  }
  const state: RoleState = {
    id: randomUUID(),
    live: !!charge,
    partner: scene.partner,
    mood: "neutral",
    goal: scene.goal,
    turns: [{ prompt: scene.stages[0].prompt }],
    samples: examples(scene, []),
  };
  sessions.set(state.id, {
    owner: owner(cookie), path, state, scene, charge, marks: [],
    expires: Date.now() + lifetime,
    privateAudio: new Map(),
  });
  return state;
}

export function findRole(cookie: string, path: RolePath, id: string) {
  prune();
  const s = sessions.get(id);
  if (!s || s.owner !== owner(cookie) ||
    s.path.skill !== path.skill || s.path.lesson !== path.lesson ||
    s.path.language !== path.language)
    throw new RoleError(410, "This conversation has expired. Start a new one.");
  s.expires = Date.now() + lifetime;
  return s;
}

// Charges are server-owned. Guided starts never receive a charge, even when a
// provider key is installed. Only a complete live report consumes the hold.
function spend<T>(s: Session, task: () => Promise<T>) {
  if (!s.charge || !s.state.live || s.state.report || !configured())
    throw new RoleError(409, "Start a live call first.");
  const { userId, requestId } = s.charge;
  requireDebit(userId, requestId, "voice");
  return withSpend({ userId, requestId, feature: "voice" }, task);
}

function settle(s: Session, completed: boolean) {
  const charge = s.charge;
  if (!charge) return;
  if (completed) finishDebit(charge.userId, charge.requestId);
  else reverseDebit(charge.userId, charge.requestId);
  s.charge = undefined;
}

export function endRole(s: Session) {
  settle(s, false);
  sessions.delete(s.state.id);
}

async function advance(s: Session, answer: string, sample: boolean) {
  const { state, scene, marks } = s;
  let live = !!s.charge && configured() && !sample;
  let mark: Mark;
  if (live) {
    try {
      reserve();
      mark = await spend(s, () => modelMark(s.path, state, scene, marks, answer));
    } catch {
      // Never retry automatically or score from an unsupported model quote.
      live = false;
      mark = localMark(scene, marks, answer);
    }
  } else {
    mark = localMark(scene, marks, answer);
  }
  const turns = state.turns.map((t, i) => i === marks.length ? { ...t, answer } : t);
  const updated = [...marks, mark];
  const done = updated.length === 3;
  if (!done) turns.push({ prompt: nextPrompt(scene, updated) });
  const report = done ? gapReport(scene, updated) : undefined;
  const result: RoleState = {
    ...state, turns, live, report,
    mood: !mark.passed[5] ? "skeptical" :
      report && report.score >= 60 ? "satisfied" : "interested",
    samples: done ? [] : examples(scene, updated),
  };
  if (!sessions.has(state.id)) throw new RoleError(410, "This call has ended.");
  if (!live || done) settle(s, live && done);
  s.marks = updated;
  s.state = result;
  s.lastRecording = undefined;
  return result;
}

export function reply(s: Session, turn: number, text: string, sample = false) {
  const last = s.pending;
  if (last && last.turn === turn && last.answer === text) return last.result;
  if (turn !== s.marks.length || s.state.report || last?.turn === turn)
    throw new RoleError(409, "This turn has already changed.");
  if (sample && !s.state.samples.includes(text))
    throw new RoleError(422, "Choose one of the displayed replies.");
  const guided = sample || s.state.samples.includes(text);
  const result = advance(s, text, guided);
  s.pending = { turn, answer: text, result };
  return result;
}

export async function hearRole(s: Session, turn: number) {
  const text = s.state.turns[turn]?.prompt;
  if (!text) throw new RoleError(409, "Wait for the question first.");
  const language = s.path.language;
  const settings: PodcastTurn = {
    // Read the local prices aloud as words. Keep the original transcript
    // visible, including the exact plan names, amounts and currency.
    text: language === "bn" ? text
      .replaceAll("₹২০০", "দুশো টাকা")
      .replaceAll("₹৪৫০", "চারশো পঞ্চাশ টাকা")
      .replaceAll("৩৫টি", "পঁয়ত্রিশটা")
      .replaceAll("Pro-তে", "প্রোতে")
      .replaceAll("Basic-এ", "বেসিকে") : text,
    speaker: voices[language][Number(s.state.partner === "Arjun")],
    model: "bulbul:v4-flash",
    output_audio_codec: "wav",
    language_code: (language === "hinglish" ? "hi" : language) + "-IN",
    speech_sample_rate: 24_000,
    pace: 1,
    temperature: 0.5,
  };
  // A reaction may paraphrase personal details. Only the fixed, authored
  // branch goes through the shared line cache.
  const existing = s.privateAudio.get(turn);
  if (existing) return existing;
  const authored = turn === 0 || !s.marks[turn - 1]?.reaction;
  // Read-only replays in guided mode, for past questions and after feedback.
  if (!s.charge || s.state.report || turn !== s.marks.length) {
    if (authored) return fixedPromptAudio(settings, false);
    throw new RoleError(503, "Voice playback is unavailable for this turn.");
  }
  const audio = spend(s, async () => {
    if (authored) return fixedPromptAudio(settings, true);
    reserve();
    const bytes = await voicePodcastTurn(settings);
    validateTurn(bytes);
    return bytes;
  }).catch((error) => {
    s.privateAudio.delete(turn);
    throw error;
  });
  s.privateAudio.set(turn, audio);
  return audio;
}

export async function hearLearner(s: Session, audio: File) {
  if (!s.charge || !configured() || s.state.report || s.pending?.turn === s.marks.length)
    throw new RoleError(409, "Start a live turn before recording.");
  if (audio.type !== "audio/wav" || audio.size > 2_097_152)
    throw new RoleError(422, "Use a WAV recording.");
  const bytes = await audio.arrayBuffer();
  if (!validRecording(bytes))
    throw new RoleError(422, "Record up to 20 seconds of speech.");
  const digest = createHash("sha256").update(new Uint8Array(bytes)).digest("hex");
  if (s.lastRecording?.digest === digest) return s.lastRecording.result;
  reserve();
  const language = s.path.language;
  const form = new FormData();
  form.set("file", audio, "answer.wav");
  form.set("model", "saaras:v4");
  form.set("mode", language === "hinglish" ? "codemix" : "transcribe");
  form.set("language_code", language === "hinglish" ? "unknown" : language + "-IN");
  const result = spend(s, () => request(
    "/speech-to-text",
    form,
    z.object({ transcript: z.string().trim().max(1000) }),
  )).then(({ transcript }) => {
    if (!transcript) throw new RoleError(422, "No speech detected. Try again or type your answer.");
    return transcript;
  }).catch((error) => {
    if (s.lastRecording?.digest === digest) s.lastRecording = undefined;
    throw error;
  });
  s.lastRecording = { digest, result };
  return result;
}
