import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import type { NextRequest } from "next/server";
import { guard, headers, readForm, readJson } from "@/server/local-request";
import { creditUser } from "@/server/credit-user";
import { beginDebit, requireDebit, finishDebit, reverseDebit, CreditError } from "@/server/credits";
import { withSpend } from "@/server/meter";
import { spokenLanguages } from "@/lib/profile";
import { fixedPromptAudio } from "@/server/podcast";
import { customerVoice } from "@/server/voices";
import { validRecording } from "@/server/audio";
import { assess, configured, synthesize, transcribe } from "@/server/sarvam";
import { question, type Language } from "@/lib/scenario";

export const runtime = "nodejs";

const language = z.enum(spokenLanguages);
const action = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("cancel"), language }).strict(),
  z
    .object({
      kind: z.literal("answer"),
      language,
      text: z.string().trim().min(1).max(1000),
    })
    .strict(),
  z
    .object({
      kind: z.literal("speech"),
      language,
      speechId: z.union([z.literal("prompt"), z.uuid()]),
    })
    .strict(),
]);

type Payload = { status: number; data: object | Uint8Array };
type Step = "prompt" | "transcribe" | "answer" | "reply";
type Attempt = {
  language: Language;
  expires: number;
  state: "ready" | "held" | "finished" | "closed";
  busy: boolean;
  response?: { speechId: string; text: string };
  results: Map<Step, { fingerprint: string; pending: Promise<Payload> }>;
};

// One signed-in attempt uses a single UUID from Start through feedback. Only
// short-lived, per-account retries live here. Wallet and provider limits are durable.
const attempts = new Map<string, Attempt>();
const calls: number[] = [];
const error = (message: string, status: number) =>
  Response.json({ error: message }, { status, headers });

export function GET(req: NextRequest) {
  return guard(req, "evaluation") ?? Response.json({ live: configured() }, { headers });
}

function failure(e: unknown): Payload {
  if (e instanceof CreditError)
    return { status: e.status, data: { error: "AI practice is unavailable. Use a free sample.", code: e.code } };
  const message = e instanceof Error ? e.message : "";
  if (message.includes("No speech detected"))
    return {
      status: 422,
      data: { error: "No speech detected. Speak again or type your answer." },
    };
  if (/HTTP (401|403)/.test(message))
    return {
      status: 503,
      data: {
        error:
          "Sarvam could not authenticate. Check your local key and model access.",
      },
    };
  if (/HTTP (402|429)/.test(message))
    return {
      status: 429,
      data: { error: "Sarvam usage limit reached. Wait or use a sample." },
    };
  return {
    status: 503,
    data: {
      error:
        "The voice service couldn’t finish that request. Please retry or use a sample.",
    },
  };
}

export async function POST(req: NextRequest) {
  const denied = guard(req, "evaluation");
  if (denied) return denied;
  let userId: string | null;
  try {
    userId = creditUser(req);
  } catch {
    return error("Account unavailable.", 503);
  }
  if (!userId) return error("Sign in to use AI practice.", 401);
  const key = req.headers.get("idempotency-key");
  if (!key || !z.uuid().safeParse(key).success || req.headers.get("x-loopcredit-action") !== "evaluation")
    return error("Start an evaluation first.", 400);

  const type = req.headers.get("content-type") ?? "";
  const form = type.startsWith("multipart/form-data;");
  if (!form && type.split(";")[0] !== "application/json")
    return error("Unsupported content.", 415);
  const length = Number(req.headers.get("content-length"));
  const max = form ? 2_097_152 + 4096 : 8192;
  if (!Number.isSafeInteger(length) || length <= 0 || length > max)
    return error("Check the request size.", 413);
  const now = Date.now();
  for (const [id, entry] of attempts)
    if (!entry.busy && entry.expires <= now) attempts.delete(id);
  while (calls.length && calls[0] < now - 60_000) calls.shift();
  const attemptId = userId + ":" + key;
  let step: Step;
  let lang: Language;
  let perform: (attempt: Attempt) => Promise<Payload>;
  const context = { userId, requestId: key, feature: "evaluation" as const };
  let fingerprint: string;
  try {
    if (form) {
      const input = await readForm(req, max);
      if (Array.from(input.keys()).some(field => !["language", "file"].includes(field)))
        return error("Unexpected field.", 400);
      const file = input.get("file");
      lang = language.parse(input.get("language"));
      if (
        !(file instanceof File) ||
        file.size > 2_097_152 ||
        file.type !== "audio/wav"
      )
        return error("Choose a WAV recording.", 422);
      const bytes = await file.arrayBuffer();
      if (!validRecording(bytes))
        return error("Use a clear recording of up to 20 seconds.", 422);
      fingerprint = createHash("sha256")
        .update(lang)
        .update(new Uint8Array(bytes))
        .digest("hex");
      step = "transcribe";
      perform = async () => ({
        status: 200,
        data: { text: await transcribe(file, lang) },
      });
    } else {
      const input = action.parse(await readJson(req, max));
      const current = attempts.get(attemptId);
      lang = input.language;
      fingerprint = createHash("sha256").update(JSON.stringify(input)).digest("hex");
      if (input.kind === "cancel") {
        // Cancel may race an in-flight transcript or prompt. Release the
        // learner hold immediately, leaving any provider spend booked.
        if (current?.state === "held") {
          reverseDebit(userId, key);
          current.state = "closed";
          current.results.clear();
        }
        return Response.json({ cancelled: true }, { headers });
      }
      if (input.kind === "answer") {
        step = "answer";
        perform = async (attempt) => {
          const result = await assess(input.text, lang);
          const speechId = randomUUID();
          finishDebit(context.userId, key);
          attempt.state = "finished";
          attempt.expires = Date.now() + 300_000;
          attempt.response = { speechId, text: result.reply };
          return { status: 200, data: { ...result, speechId } };
        };
      } else if (input.speechId === "prompt") {
        step = "prompt";
        const turn = {
          model: "bulbul:v4-flash",
          text: question[lang],
          speaker: customerVoice(lang),
          language_code: (lang === "hinglish" ? "hi" : lang) + "-IN",
          output_audio_codec: "wav",
          speech_sample_rate: 24000,
          pace: 1,
          temperature: 0.6,
        } as const;
        // Never start a wallet debit to play an existing, generic prompt.
        const cached = await fixedPromptAudio(turn, false).catch(() => null);
        if (cached)
          return new Response(new Uint8Array(cached), {
            headers: { ...headers, "Content-Type": "audio/wav" },
          });
        perform = async () => ({ status: 200, data: await fixedPromptAudio(turn, true) });
      } else {
        step = "reply";
        const reply = current?.response;
        if (!reply || current.language !== lang || reply.speechId !== input.speechId)
          return error("This audio has expired.", 404);
        perform = async () => ({ status: 200, data: await synthesize(reply.text, lang) });
      }
    }
  } catch {
    return error("Check your language, recording or reply.", 422);
  }

  // Re-read after asynchronous parsing/cache lookup so concurrent duplicate
  // submissions share one promise, including the single private audio response.
  const attempt: Attempt = attempts.get(attemptId) ?? {
    language: lang, expires: now + 900_000, state: "ready", busy: false, results: new Map(),
  };
  if (attempt.language !== lang) return error("Language changed. Start again.", 409);
  let entry = attempt.results.get(step);
  if (entry && entry.fingerprint !== fingerprint)
    return error("That step is complete. Start a new evaluation.", 409);
  if (!entry) {
    if (attempt.busy) return error("Wait until this step finishes.", 409);
    if (attempt.state === "closed" || (attempt.state === "finished") !== (step === "reply"))
      return error("Start a new evaluation.", 409);
    if (!configured()) return error("Live mode is unavailable. Use a free sample.", 503);
    if (calls.length >= 36 || (attempt.state === "ready" && attempts.size >= 128))
      return error("Take a short break and try again in a minute.", 429);
    calls.push(now);
    attempt.busy = true;
    attempts.set(attemptId, attempt);
    const run = async (): Promise<Payload> => {
      try {
        if (attempt.state === "ready") {
          beginDebit(context.userId, key, "evaluation");
          attempt.state = "held";
        } else if (attempt.state === "held") {
          requireDebit(context.userId, key, "evaluation");
        }
        const result = await withSpend(context, () => perform(attempt));
        if (attempts.get(attemptId)?.state === "closed")
          return { status: 409, data: { error: "Evaluation cancelled." } };
        return result;
      } catch (cause) {
        // Audio failure after completed feedback never invalidates the result.
        if (attempt.state === "held") {
          attempt.state = "closed";
          reverseDebit(context.userId, key);
        }
        return failure(cause);
      } finally {
        attempt.busy = false;
      }
    };
    entry = { fingerprint, pending: run().catch(failure) };
    attempt.results.set(step, entry);
  }
  const { status, data } = await entry.pending;
  const audioType = step === "prompt" ? "audio/wav" : "audio/mpeg";
  if (data instanceof Uint8Array)
    return new Response(new Uint8Array(data), {
      status,
      headers: { ...headers, "Content-Type": audioType },
    });
  return Response.json(data, { status, headers });
}
