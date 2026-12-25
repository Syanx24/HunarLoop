import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import { spokenLanguages } from "@/lib/profile";
import { fixedPromptAudio } from "@/server/podcast";
import { customerVoice } from "@/server/voices";
import { validRecording } from "@/server/audio";
import { assess, configured, synthesize, transcribe } from "@/server/sarvam";
import { question, type Language } from "@/lib/scenario";

export const runtime = "nodejs";

const language = z.enum(spokenLanguages);
const action = z.discriminatedUnion("kind", [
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

// This probe is intentionally limited to one loopback server. Replace these
// bounded process-local records with atomic per-user reservations before hosting.
const calls: number[] = [];
const speech = new Map<
  string,
  { text: string; language: Language; until: number }
>();
type Payload = { status: number; data: object | Uint8Array };
const requests = new Map<
  string,
  { fingerprint: string; until: number; pending: Promise<Payload> }
>();
const headers = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
};
const error = (message: string, status: number) =>
  Response.json({ error: message }, { status, headers });

function local(req: Request) {
  const host = req.headers.get("host");
  return (
    !!host &&
    /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(host) &&
    (!req.headers.has("sec-fetch-site") ||
      ["same-origin", "none"].includes(req.headers.get("sec-fetch-site")!)) &&
    (req.method === "GET" ||
      ["http://" + host, "https://" + host].includes(
        req.headers.get("origin") ?? "",
      ))
  );
}

export function GET(req: Request) {
  return local(req)
    ? Response.json({ live: configured() }, { headers })
    : error("Local access only.", 403);
}

function failure(e: unknown): Payload {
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

export async function POST(req: Request) {
  if (!local(req)) return error("Local access only.", 403);
  if (!configured())
    return error(
      "Live mode needs a local Sarvam key. You can try the samples.",
      503,
    );
  const key = req.headers.get("idempotency-key");
  if (!key || !z.uuid().safeParse(key).success)
    return error("Invalid request ID.", 400);

  const type = req.headers.get("content-type") ?? "";
  const form = type.startsWith("multipart/form-data;");
  if (!form && type.split(";")[0] !== "application/json")
    return error("Unsupported content.", 415);
  const length = Number(req.headers.get("content-length"));
  const max = form ? 2_097_152 + 4096 : 8192;
  if (!Number.isSafeInteger(length) || length <= 0 || length > max)
    return error("Check the request size.", 413);
  const now = Date.now();
  for (const [id, entry] of requests)
    if (entry.until < now) requests.delete(id);
  for (const [id, entry] of speech) if (entry.until < now) speech.delete(id);
  while (calls.length && calls[0] < now - 60_000) calls.shift();
  let audioType = "audio/mpeg";
  let perform: () => Promise<Payload>;
  let fingerprint: string;
  try {
    if (form) {
      const input = await req.formData();
      const file = input.get("file");
      const lang = language.parse(input.get("language"));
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
      perform = async () => ({
        status: 200,
        data: { text: await transcribe(file, lang) },
      });
    } else {
      const input = action.parse(await req.json());
      fingerprint = createHash("sha256")
        .update(JSON.stringify(input))
        .digest("hex");
      if (input.kind === "answer") {
        perform = async () => {
          const result = await assess(input.text, input.language);
          const speechId = randomUUID();
          speech.set(speechId, {
            text: result.reply,
            language: input.language,
            until: Date.now() + 300_000,
          });
          return { status: 200, data: { ...result, speechId } };
        };
      } else {
        const line =
          input.speechId === "prompt"
            ? { language: input.language, text: question[input.language] }
            : speech.get(input.speechId);
        if (!line || line.language !== input.language)
          return error("This audio has expired. Try a new turn.", 404);
        if (input.speechId === "prompt") {
          audioType = "audio/wav";
          const lang = line.language;
          perform = async () => ({
            status: 200,
            data: await fixedPromptAudio({
              model: "bulbul:v4-flash",
              text: question[lang],
              speaker: customerVoice(lang),
              language_code: (lang === "hinglish" ? "hi" : lang) + "-IN",
              output_audio_codec: "wav",
              speech_sample_rate: 24000,
              pace: 1,
              temperature: 0.6,
            }, true),
          });
        } else {
          perform = async () => ({
            status: 200,
            data: await synthesize(line.text, line.language),
          });
        }
      }
    }
  } catch {
    return error("Check your language, recording or reply.", 422);
  }

  let entry = requests.get(key);
  if (entry && entry.fingerprint !== fingerprint)
    return error("This request ID is already used.", 409);
  if (!entry) {
    if (calls.length >= 36)
      return error("Take a short break and try again in a minute.", 429);
    calls.push(now);
    entry = {
      fingerprint,
      until: now + 60_000,
      pending: perform().catch(failure),
    };
    requests.set(key, entry);
  }
  const { status, data } = await entry.pending;
  if (data instanceof Uint8Array)
    return new Response(new Uint8Array(data), {
      status,
      headers: { ...headers, "Content-Type": audioType },
    });
  return Response.json(data, { status, headers });
}
