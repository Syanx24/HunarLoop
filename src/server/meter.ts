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
  if (path === "/speech-to-text" && body instanceof FormData) {
    const file = body.get("file");
    if (body.get("model") === "saaras:v4" && file instanceof Blob) {
      // Uploads are validated 16 kHz mono PCM. Extra WAV headers only increase this bound.
      const seconds = Math.max(1, Math.ceil((file.size - 44) / 32_000));
      return { maximum: Math.ceil(seconds * prices.speechPerMinute / 60) };
    }
  } else if (!(body instanceof FormData)) {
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
  if (!context) throw new Error("Missing spend authorization.");
  const cost = quote(path, payload);
  const id = await reserveSpend(context, cost.maximum);
  return async (data: unknown) => {
    // Failed/malformed replies may still have been billed. Keep their full reservation.
    let actual = cost.maximum;
    if (cost.input && data && typeof data === "object" && "usage" in data) {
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
