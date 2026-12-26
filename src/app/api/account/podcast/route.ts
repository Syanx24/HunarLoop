import type { NextRequest } from "next/server";
import { z } from "zod";
import { lessonCount, spokenLanguages } from "@/lib/profile";
import { currentProfile, creditAccounts } from "@/server/local-accounts";
import { recordSavings, spendEnabled } from "@/server/credits";
import { speechCost, withSpend } from "@/server/meter";
import { cookieName, local, headers } from "@/server/local-request";
import {
  isCached,
  podcastTurns,
  renderPodcast,
  PodcastLimit,
} from "@/server/podcast";
import { configured } from "@/server/sarvam";

export const runtime = "nodejs";
const input = z.strictObject({
  skill: z.enum(["dsa", "aiml", "communication", "sales"]),
  language: z.string().min(1).max(10),
  lesson: z.int().min(0).lt(lessonCount),
  spoken: z.enum(spokenLanguages),
  generate: z.boolean().optional(),
});
function error(status: number, message: string) {
  return Response.json({ error: message }, { status, headers });
}

async function podcast(request: NextRequest) {
  if (!local(request)) return error(403, "Local access only.");
  const preview = request.method === "GET";
  try {
    const profile = currentProfile(request.cookies.get(cookieName)?.value);
    if (!profile) return error(401, "Sign in to listen.");
    let raw: unknown;
    if (preview) {
      const params = Object.fromEntries(request.nextUrl.searchParams);
      raw = {
        ...params,
        lesson: /^\d+$/.test(params.lesson) ? Number(params.lesson) : null,
      };
    } else {
      if (
        request.headers
          .get("content-type")
          ?.split(";")[0]
          .trim()
          .toLowerCase() !== "application/json"
      )
        return error(415, "Expected JSON.");
      const length = Number(request.headers.get("content-length"));
      if (!Number.isSafeInteger(length) || length <= 0 || length > 512)
        return error(413, "Check the request size.");
      raw = await request.json().catch(() => null);
    }
    const parsed = input.safeParse(raw);
    if (!parsed.success)
      return error(400, "Choose a lesson and a podcast language.");
    const { skill, language, lesson, spoken } = parsed.data;
    if (skill === "communication" && spoken !== "en")
      return error(400, "Communication podcasts are in English.");
    if (
      profile.skill !== skill ||
      profile.language !== language ||
      lesson > profile.completed
    )
      return error(409, "Open an unlocked lesson on your current path.");

    // Only authored dialogue leaves the server. The caller cannot supply text,
    // voices, an arbitrary model or a remote audio URL.
    const turns = podcastTurns(skill, lesson, spoken);
    const cached = await isCached(turns);
    if (preview) {
      return Response.json(
        {
          lines: turns.map((t) => t.text),
          available: cached || (configured() && spendEnabled()),
          cached,
        },
        { headers },
      );
    }
    if (!cached && !parsed.data.generate)
      return error(409, "Choose Start to generate this podcast.");
    const { audio, cues, duration } = cached
      ? await renderPodcast(turns)
      : await withSpend({userId:creditAccounts(profile.email)[0], feature:"podcast"}, () => renderPodcast(turns));
    if (cached) {
      try {
        recordSavings(turns.reduce((sum, turn) => sum + speechCost(turn.text), 0));
      } catch {
        // A metrics failure should never interrupt free cached listening.
      }
    }
    return new Response(new Uint8Array(audio), {
      headers: {
        ...headers,
        "Content-Type": "audio/wav",
        "X-Podcast-Cues": JSON.stringify(cues),
        "X-Podcast-Duration": String(duration),
      },
    });
  } catch (reason) {
    if (
      reason instanceof PodcastLimit ||
      (reason instanceof Error && reason.message.includes("HTTP 429"))
    )
      return error(429, "Voice limit reached. Please try again in a minute.");
    return error(503, "Bulbul voices are unavailable right now.");
  }
}
export { podcast as GET, podcast as POST };
