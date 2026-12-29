import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { reserveSpend, settleSpend } from "./credit-store";
import type { CreditFeature } from "@/lib/credits";

type Context = { userId: string; feature: CreditFeature; requestId?: string };
const accounting = new AsyncLocalStorage<Context>();

// A provider call without a server-established account and purpose is never sent.
export function withSpend<T>(context: Context, run: () => T): T {
  return accounting.run(context, run);
}

// Pay-as-you-go, excluding GST. Review the introductory 105B rates after 2026.
// https://docs.sarvam.ai/api/getting-started/pricing
export const prices = {
  speechPerMinute: 490_000,
  dictatePerMinute: 500_000,
  translatePerCharacter: 2_000,
  bulbulPerCharacter: 2_000,
  chatInput: 10,
  chatOutput: 25,
  prismInput: 4,
} as const; // micro-rupees

export function speechCost(text: string) {
  return Array.from(text).length * prices.bulbulPerCharacter;
}

type Payload = FormData | Record<string, unknown>;
function quote(path: string, body: Payload) {
  if (body instanceof FormData) {
    const file = body.get("file");
    const dictate = path === "/v2/dictate";
    const saaras = path === "/speech-to-text" && body.get("model") === "saaras:v4";
    if ((dictate || saaras) && file instanceof Blob) {
      // Uploads are validated 16 kHz mono PCM. Extra WAV headers only increase this bound.
      const seconds = Math.max(1, Math.ceil((file.size - 44) / 32_000));
      const rate = dictate ? prices.dictatePerMinute : prices.speechPerMinute;
      return { maximum: Math.ceil(seconds * rate / 60) };
    }
  } else {
    if (path === "/translate" && body.model === "mayura:v1" && typeof body.input === "string") {
      return { maximum: Array.from(body.input).length * prices.translatePerCharacter };
    }
    if (path === "/text-to-speech" && body.model === "bulbul:v4-flash" && typeof body.text === "string") {
      return { maximum: speechCost(body.text) };
    }
    const prism = body.model === "sarvam-prism" && path === "/v2/systemone";
    const chat = body.model === "sarvam-105b-conversations" && path === "/v2/chat/completions";
    const tokens = prism ? 0 : Number(body.max_tokens);
    if (prism || (chat && Number.isSafeInteger(tokens) && tokens > 0)) {
      const input = prism ? prices.prismInput : prices.chatInput;
      const output = prism ? 0 : prices.chatOutput;
      // Full UTF-8 request bytes, framing allowance and maximum completion.
      const maximum = (Buffer.byteLength(JSON.stringify(body)) + 1024) * input + tokens * output;
      return { maximum, input, output };
    }
  }
  throw new Error("Missing provider price.");
}

export async function reserveRequest(path: string, payload: Payload) {
  const context = accounting.getStore();
  // Budget-only features must never authorize a learner's paid voice or chat
  // request, or let those sessions spend on dictation and translation.
  if (!context ||
      (context.feature === "dictate") !== (path === "/v2/dictate") ||
      (context.feature === "translation") !== (path === "/translate"))
    throw new Error("Missing spend authorization.");
  const cost = quote(path, payload);
  const id = await reserveSpend(context, cost.maximum);
  return async (data: unknown) => {
    // Failed/malformed replies may still have been billed. Keep their full reservation.
    let actual = cost.maximum;
    if (path === "/v2/dictate" && data && typeof data === "object" &&
        "text" in data && typeof data.text === "string" && "degraded" in data) {
      // Dictate does not bill a degraded clip. Finished clips include silence.
      const usage = "usage" in data ? data.usage as Record<string, unknown> | null : null;
      const seconds = usage?.audio_duration_s;
      if (typeof data.degraded === "string" && data.degraded.length) {
        actual = 0;
      } else if (data.degraded === null && typeof seconds === "number" && seconds > 0 && seconds <= 30) {
        const billed = Math.ceil(seconds * prices.dictatePerMinute / 60);
        if (billed <= cost.maximum) actual = billed;
      }
    } else if (cost.input && data && typeof data === "object" && "usage" in data) {
      const usage = data.usage as Record<string, unknown> | null;
      const input = usage?.prompt_tokens ?? usage?.input_tokens;
      const output = cost.output ? usage?.completion_tokens ?? usage?.output_tokens : 0;
      if (typeof input === "number" && Number.isSafeInteger(input) && input > 0 &&
          typeof output === "number" && Number.isSafeInteger(output) && output >= 0) {
        actual = input * cost.input + output * cost.output;
      }
    }
    await settleSpend(id, actual);
  };
}
