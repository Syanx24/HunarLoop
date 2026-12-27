import type { NextRequest } from "next/server";
import { z } from "zod";
import { canOpenLesson, lessonCount, spokenLanguages } from "@/lib/profile";
import { currentProfile } from "@/server/account-store";
import { creditAccounts } from "@/server/local-accounts";
import { cloudEnabled } from "@/server/postgres";
import {
  CreditError,
  recordSavings,
  spendBlockReason,
} from "@/server/credit-store";
import { speechCost, withSpend } from "@/server/meter";
import {
  cookieName,
  guardRequest,
  headers,
  readJson,
} from "@/server/local-request";
import {
  missingPodcastTurns,
  podcastTurns,
  renderPodcast,
  PodcastLimit,
} from "@/server/podcast";
import { configured } from "@/server/sarvam";
import { cachedPodcastMp3, podcastMp3 } from "@/server/podcast-mp3";

export const runtime = "nodejs";
const input = z.strictObject({
  skill: z.enum(["dsa", "aiml", "communication", "sales"]),
  language: z.string().min(1).max(10),
  lesson: z.int().min(0).lt(lessonCount),
  spoken: z.enum(spokenLanguages),
  generate: z.boolean().optional(),
});
function error(status: number, message: string, reason?: string) {
  return Response.json({ error: message, reason }, { status, headers });
}

function unavailable(reason?: string) {
  return error(503, "Bulbul voices are unavailable right now.", reason);
}

async function podcast(request: NextRequest) {
  const denied = await guardRequest(request, "podcast");
  if (denied) return denied;
  const preview = request.method === "GET";
  try {
    const profile = await currentProfile(
      request.cookies.get(cookieName)?.value,
    );
    if (!profile) return error(401, "Sign in to listen.");
    const userId =
      profile.accountId ??
      (cloudEnabled() ? undefined : creditAccounts(profile.email)[0]);
    if (!userId) return error(401, "Sign in to listen.");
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
      raw = await readJson(request, 512).catch(() => null);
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
      !canOpenLesson(profile, lesson)
    )
      return error(409, "Open an unlocked lesson on your current path.");

    // Only authored dialogue leaves the server. The caller cannot supply text,
    // voices, an arbitrary model or a remote audio URL.
    const turns = podcastTurns(skill, lesson, spoken);
    const missing = await missingPodcastTurns(turns);
    const cached = missing?.length === 0;
    const reason = cached
      ? undefined
      : !missing
        ? "storage"
        : !configured()
          ? "unconfigured"
          : await spendBlockReason(
              missing.reduce((sum, turn) => sum + speechCost(turn.text), 0),
              userId,
            );
    if (preview) {
      return Response.json(
        {
          lines: turns.map((t) => t.text),
          spoken,
          available: !reason,
          cached,
          reason,
        },
        { headers },
      );
    }
    if (!cached && !parsed.data.generate)
      return error(409, "Choose Start to generate this podcast.");
    if (reason) return unavailable(reason);
    const wantsMp3 = request.headers
      .get("accept")
      ?.split(",")
      .some((type) => type.trim() === "audio/mpeg");
    const compact = cached && wantsMp3 ? await cachedPodcastMp3(turns) : null;
    const { audio, cues, duration } =
      compact ??
      (cached
        ? await renderPodcast(turns, false)
        : await withSpend({ userId, feature: "podcast" }, () =>
            renderPodcast(turns),
          ));
    // Avoid exceeding the hosted function's buffered response limit on longer episodes.
    const oversized = process.env.VERCEL === "1" && audio.length > 4_400_000;
    const mp3 =
      compact?.audio ??
      (wantsMp3 || oversized
        ? await podcastMp3(audio, turns).catch(() => null)
        : null);
    if (!mp3 && oversized) return unavailable("storage");
    if (cached) {
      try {
        await recordSavings(
          turns.reduce((sum, turn) => sum + speechCost(turn.text), 0),
        );
      } catch {
        // A metrics failure should never interrupt free cached listening.
      }
    }
    return new Response(new Uint8Array(mp3 ?? audio), {
      headers: {
        ...headers,
        Vary: "Accept",
        "Content-Type": mp3 ? "audio/mpeg" : "audio/wav",
        "X-Podcast-Language": spoken,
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
    if (reason instanceof CreditError) {
      if (reason.code === "disabled") return unavailable("paused");
      if (reason.code === "budget" || reason.code === "storage")
        return unavailable(reason.code);
    }
    return unavailable();
  }
}
export { podcast as GET, podcast as POST };
