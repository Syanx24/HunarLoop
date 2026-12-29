import type { NextRequest } from "next/server";
import { z } from "zod";
import { spokenLanguages } from "@/lib/profile";
import { validRecording } from "@/server/audio";
import { CreditError } from "@/server/credit-store";
import { creditUser } from "@/server/credit-user";
import { boundedBody, guardRequest, headers } from "@/server/local-request";
import { withSpend } from "@/server/meter";
import { configured, dictate } from "@/server/sarvam";

export const runtime = "nodejs";

const unavailable = (status: number) => Response.json({ error: "Dictation unavailable." }, { status, headers });

// A temporary clip only. Ticket creation remains a separate text-only action.
export async function POST(request: NextRequest) {
  const denied = await guardRequest(request, "dictate");
  if (denied) return denied;
  try {
    const userId = await creditUser(request);
    if (!userId) return unavailable(401);
    const params = request.nextUrl.searchParams;
    const locale = z.enum(spokenLanguages).safeParse(params.get("locale"));
    if (!locale.success || params.size !== 1) return unavailable(400);
    if (request.headers.get("content-type") !== "audio/wav") return unavailable(415);
    const bytes = await boundedBody(request, 44 + 30 * 32_000).catch(() => null);
    if (!bytes) return unavailable(413);
    if (!validRecording(bytes.buffer, 30)) return unavailable(422);
    if (!configured()) return unavailable(503);
    const clip = new Blob([bytes], { type: "audio/wav" });
    const text = await withSpend({ userId, feature: "dictate" }, () => dictate(clip, locale.data));
    return text ? Response.json({ text }, { headers }) : unavailable(422);
  } catch (error) {
    return unavailable(error instanceof CreditError ? error.status : 503);
  }
}
