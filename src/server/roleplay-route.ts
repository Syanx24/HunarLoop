import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { minimumCredits } from "@/lib/credits";
import { answerLength, directCalls, type CallPath } from "@/lib/roleplay";
import { z } from "zod";
import { canOpenLesson, interviewEarned, spokenLanguages } from "@/lib/profile";
import { currentProfile } from "@/server/account-store";
import { cookieName, guardRequest, headers, readForm, readJson, secureCookie } from "@/server/local-request";
import { CreditError } from "./credit-store";
import { creditUser } from "./credit-user";
import { endRole, withRole, hearLearner, hearRole, reply, RoleError, startRole } from "@/server/roleplay";
import { PodcastLimit } from "@/server/podcast";

const base = {
  skill: z.enum(["sales", "communication", "dsa", "aiml"]),
  language: z.enum(spokenLanguages),
  lesson: z.int().min(0).max(5).optional(),
  interview: z.enum([...spokenLanguages, "c", "cpp", "python", "java"]).optional(),
};
const turn = z.int().min(0).max(minimumCredits.interview - 1);
const id = z.uuid();
const payload = z.discriminatedUnion("kind", [
  z.strictObject({
    ...base, kind: z.literal("start"), live: z.boolean().optional(), requestId: id.optional(),
    freeOnly: z.literal(true).optional(),
  }),
  z.strictObject({ ...base, kind: z.literal("end"), id }),
  z.strictObject({ ...base, kind: z.literal("voice"), id, turn }),
  z.strictObject({
    ...base, kind: z.literal("reply"), id, turn,
    text: z.string().trim().min(1).max(answerLength.interview),
    sample: z.boolean().optional(),
  }),
  z.strictObject({
    ...base, kind: z.literal("transcribe"), id, audio: z.file(),
  }),
]);

function failure(status: number, error: string) {
  return Response.json({ error }, { status, headers });
}

export async function handleRoleplay(req: NextRequest, mode: "course" | "direct") {
  const denied = await guardRequest(req, "voice");
  if (denied) return denied;
  try {
    const cookie = req.cookies.get(cookieName)?.value;
    const user = mode === "course" && cookie ? await currentProfile(cookie) : undefined;
    if (mode === "course" && !user) return failure(401, "Sign in to practice.");
    const type = req.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
    const multipart = type === "multipart/form-data";
    if (!multipart && type !== "application/json") return failure(415, "Unsupported content.");
    const length = Number(req.headers.get("content-length"));
    if (!Number.isSafeInteger(length) || length <= 0 || length > (multipart ? 2_101_248 : 8192))
      return failure(413, "Check the request size.");
    let raw: unknown;
    try {
      if (multipart) {
        const form = await readForm(req, 2_101_248);
        const index = form.get("lesson");
        if (form.get("kind") !== "transcribe" ||
          (index !== null && (typeof index !== "string" || !/^[0-5]$/.test(index))))
          return failure(400, "Check the recording details.");
        raw = { ...Object.fromEntries(form), lesson: index === null ? undefined : Number(index) };
      } else {
        raw = await readJson(req, 8192);
      }
    } catch {
      return failure(400, "Invalid request.");
    }
    const decoded = payload.safeParse(raw);
    if (!decoded.success) return failure(400, "Check your lesson and reply.");
    const data = decoded.data;
    const { skill, language, lesson, interview } = data;
    if (!interview && data.kind === "reply" && data.text.length > answerLength.voice)
      return failure(400, "Check your reply.");
    if (!interview && "turn" in data && data.turn >= minimumCredits.voice)
      return failure(400, "Check your lesson and reply.");
    let path: CallPath;
    if (interview) {
      if (mode !== "course" || !user || !cookie ||
          user.skill !== skill || interview !== user.language ||
          ((skill === "communication" || skill === "sales") && language !== user.language))
        return failure(403, "Open the interview on your current learning path.");
      if (lesson !== undefined || (data.kind === "start" && !data.live) ||
          (data.kind === "reply" && data.sample))
        return failure(400, "Interviews use live answers only.");
      path = { skill, language, interview };
    } else {
      if ((data.kind === "start" && data.freeOnly) || lesson === undefined || (skill !== "communication" && skill !== "sales"))
        return failure(400, "Check your lesson.");
      path = { skill, language, lesson };
    }
    const accountId = user?.accountId ?? (cookie ? await creditUser(req) : null);
    let owner: string;
    if (mode === "direct") {
      // Only these two previews are public. A live call always belongs to
      // the authenticated sign-in. Guest cookies can only open guided calls.
      if (path.interview) return failure(403, "Open your learning path.");
      // The schema already restricts Sales to the supported spoken languages.
      // Communication and the preview lesson stay fixed for every request.
      const allowed = directCalls(language)[path.skill];
      if (allowed.language !== language || allowed.lesson !== lesson)
        return failure(403, "This conversation is only available on the learning path.");
      if (accountId && cookie) {
        owner = "direct:" + skill + ":" + cookie;
      } else {
        const name = "hunarloop_practice_" + skill;
        const existing = id.safeParse(req.cookies.get(name)?.value);
        const token = existing.success ? existing.data : randomUUID();
        owner = "guest:" + skill + ":" + token;
        if (data.kind === "start") {
          if (data.live) return failure(401, "Sign in for live practice.");
          const response = NextResponse.json(await startRole(owner, path), { headers });
          response.cookies.set(name, token, {
            httpOnly: true, secure: secureCookie(req), sameSite: "strict", path: "/api/practice/roleplay",
          });
          return response;
        }
        if (!existing.success) return failure(410, "This call expired. Start again.");
      }
    } else {
      if (!user || !cookie) return failure(401, "Sign in to practice.");
      if (!path.interview && (user.skill !== skill || user.language !== language || !canOpenLesson(user, path.lesson)))
        return failure(409, "Open an unlocked lesson on your current path.");
      owner = cookie;
    }
    if (data.kind === "start") {
      if (!data.live) return Response.json(await startRole(owner, path, undefined, accountId), { headers });
      if (!accountId) return failure(401, "Sign in for live practice.");
      if (!data.requestId) return failure(400, "Missing call reference.");
      // The client can decline charges if the preview was stale. Only the
      // signed-in account's saved progress can grant a free interview.
      const earnedInterview = !!path.interview && !!user && interviewEarned(user);
      if (data.freeOnly && !earnedInterview) return failure(409, "Refresh your learning path before starting.");
      return Response.json(await startRole(owner, path, {
        userId: accountId, requestId: data.requestId, earnedInterview,
      }), { headers });
    }
    return await withRole(owner, path, data.id, accountId, async session => {
      if (data.kind === "end") {
        await endRole(session);
        return Response.json({ ended: true }, { headers });
      }
      if (data.kind === "transcribe") {
        const text = await hearLearner(session, data.audio);
        return Response.json({ text }, { headers });
      }
      if (data.kind === "voice") {
        const audio = await hearRole(session, data.turn);
        return new Response(new Uint8Array(audio), {
          headers: { ...headers, "Content-Type": "audio/wav" },
        });
      }
      if (!accountId && !session.state.samples.includes(data.text) && !data.sample)
        return failure(403, "Select a sample or sign in.");
      const state = await reply(session, data.turn, data.text, data.sample);
      return Response.json(state, { headers });
    });
  } catch (err) {
    if (err instanceof RoleError) return failure(err.status, err.message);
    if (err instanceof CreditError) return failure(err.status, err.code);
    if (err instanceof PodcastLimit ||
      (err instanceof Error && /HTTP (402|429)/.test(err.message)))
      return failure(429, "Voice limit reached. Try a sample or type your answer.");
    return failure(503, "Voice is unavailable. You can read the question and type your answer.");
  }
}
