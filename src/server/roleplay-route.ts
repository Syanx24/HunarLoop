import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { directCalls } from "@/lib/roleplay";
import { z } from "zod";
import { spokenLanguages } from "@/lib/profile";
import { currentProfile } from "@/server/local-accounts";
import { headers, cookieName, local } from "@/server/local-request";
import { CreditError } from "./credits";
import { creditUser } from "./credit-user";
import { endRole, findRole, hearLearner, hearRole, reply, RoleError, startRole } from "@/server/roleplay";
import { PodcastLimit } from "@/server/podcast";

const base = {
  skill: z.enum(["sales", "communication"]),
  language: z.enum(spokenLanguages),
  lesson: z.int().min(0).max(5),
};
const turn = z.int().min(0).max(2);
const id = z.uuid();
const payload = z.discriminatedUnion("kind", [
  z.strictObject({ ...base, kind: z.literal("start"), live: z.boolean().optional(), requestId: id.optional() }),
  z.strictObject({ ...base, kind: z.literal("end"), id }),
  z.strictObject({ ...base, kind: z.literal("voice"), id, turn }),
  z.strictObject({
    ...base, kind: z.literal("reply"), id, turn,
    text: z.string().trim().min(1).max(1000),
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
  if (!local(req)) return failure(403, "Local access only.");
  try {
    const cookie = req.cookies.get(cookieName)?.value;
    const user = mode === "course" && cookie ? currentProfile(cookie) : undefined;
    if (mode === "course" && !user) return failure(401, "Sign in to practise.");
    const type = req.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
    const multipart = type === "multipart/form-data";
    if (!multipart && type !== "application/json") return failure(415, "Unsupported content.");
    const length = Number(req.headers.get("content-length"));
    if (!Number.isSafeInteger(length) || length <= 0 || length > (multipart ? 2_101_248 : 8192))
      return failure(413, "Check the request size.");
    let raw: unknown;
    try {
      if (multipart) {
        const form = await req.formData();
        const index = form.get("lesson");
        if (form.get("kind") !== "transcribe" || typeof index !== "string" || !/^[0-5]$/.test(index))
          return failure(400, "Check the recording details.");
        raw = { ...Object.fromEntries(form), lesson: Number(index) };
      } else {
        raw = await req.json();
      }
    } catch {
      return failure(400, "Invalid request.");
    }
    const decoded = payload.safeParse(raw);
    if (!decoded.success) return failure(400, "Check your lesson and reply.");
    const data = decoded.data;
    const { skill, language, lesson } = data;
    const path = { skill, language, lesson };
    const accountId = cookie ? creditUser(req) : null;
    let owner: string;
    if (mode === "direct") {
      // Only these two previews are public. A live call always belongs to
      // the authenticated sign-in. Guest cookies can only open guided calls.
      const allowed = directCalls[skill];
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
          const response = NextResponse.json(startRole(owner, path), { headers });
          response.cookies.set(name, token, {
            httpOnly: true, sameSite: "strict", path: "/api/practice/roleplay",
          });
          return response;
        }
        if (!existing.success) return failure(410, "This call expired. Start again.");
      }
    } else {
      if (!user || !cookie) return failure(401, "Sign in to practise.");
      if (user.skill !== skill || user.language !== language || lesson > user.completed)
        return failure(409, "Open an unlocked lesson on your current path.");
      owner = cookie;
    }
    if (data.kind === "start") {
      if (!data.live) return Response.json(startRole(owner, path), { headers });
      if (!accountId) return failure(401, "Sign in for live practice.");
      if (!data.requestId) return failure(400, "Missing call reference.");
      return Response.json(startRole(owner, path, { userId: accountId, requestId: data.requestId }), { headers });
    }
    const session = findRole(owner, path, data.id);
    if (data.kind === "end") {
      endRole(session);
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
  } catch (err) {
    if (err instanceof RoleError) return failure(err.status, err.message);
    if (err instanceof CreditError) return failure(err.status, err.code);
    if (err instanceof PodcastLimit ||
      (err instanceof Error && /HTTP (402|429)/.test(err.message)))
      return failure(429, "Voice limit reached. Try a sample or type your answer.");
    return failure(503, "Voice is unavailable. You can read the question and type your answer.");
  }
}
