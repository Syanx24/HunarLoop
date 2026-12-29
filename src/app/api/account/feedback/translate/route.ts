import type { NextRequest } from "next/server";
import { z } from "zod";
import { spokenLanguages, type SpokenLanguage } from "@/lib/profile";
import { reportCopy } from "@/server/feedback-copy";
import { CreditError } from "@/server/credit-store";
import { creditUser } from "@/server/credit-user";
import { readFeedback } from "@/server/feedback-ticket";
import { guardRequest, headers, readJson } from "@/server/local-request";
import { withSpend } from "@/server/meter";
import { configured, refundCopy, translateFeedback } from "@/server/sarvam";

export const runtime = "nodejs";

const selection = z.strictObject({
  ticket: z.string().min(1).max(6000).regex(/^[\w-]+$/),
  target: z.enum(spokenLanguages),
});
const unavailable = (status: number) => Response.json({ error: "Translation unavailable." }, { status, headers });

export async function POST(request: NextRequest) {
  const denied = await guardRequest(request, "translation");
  if (denied) return denied;
  try {
    const userId = await creditUser(request);
    if (!userId) return unavailable(401);
    if (request.headers.get("content-type")?.split(";")[0] !== "application/json") return unavailable(415);
    const body = selection.safeParse(await readJson(request, 6400).catch(() => null));
    if (!body.success) return unavailable(400);
    const { target, ticket } = body.data;
    const feedback = readFeedback(userId, ticket);
    if (!feedback) return unavailable(403);
    const { source, text, details } = feedback;
    if (source === target) return Response.json({ text }, { headers });

    // The refund verdict has authored feedback in every language. Only a
    // custom customer line needs translation when it replaces the default.
    const customReply = details?.kind === "refund"
      && details.reply !== refundCopy(source, details.verdict).reply ? details.reply : undefined;
    const display = (language: SpokenLanguage, translated: string) =>
      reportCopy(language, translated, details, !!customReply);
    // A report without an AI summary consists entirely of authored copy.
    if (details?.kind === "readiness" && !details.hasCoaching)
      return Response.json(display(target, ""), { headers });
    if (!configured()) return unavailable(503);
    const input = customReply ?? text;
    const translated = await withSpend({ userId, feature: "translation" }, async () => {
      // Mayura supports English in either direction. Each leg has its own
      // budget reservation. Never expose an intermediate result as the target.
      if (source === "en" || target === "en") {
        return display(target, await translateFeedback(input, source, target));
      }
      const english = await translateFeedback(input, source, "en");
      if (request.signal.aborted) throw new Error("Cancelled");
      return {
        ...display(target, await translateFeedback(english, "en", target)),
        english: display("en", english),
      };
    });
    return Response.json(translated, { headers });
  } catch (error) {
    return unavailable(error instanceof CreditError ? error.status : 503);
  }
}
