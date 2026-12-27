import "server-only";

import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { activitiesPerLesson, activityCount, lessonCount, spokenLanguages } from "@/lib/profile";
import { categories, issueCodes, statuses, supportTextLimit } from "@/lib/support";
import { currentProfile } from "./account-store";
import { cloudEnabled } from "./postgres";
import { processPgSupport } from "./pg-support";
import { cookieName, guardRequest, headers, readJson, secureCookie } from "./local-request";
import { guestLifetime, processSupport, SupportError } from "./support";

const guestCookie = "hunarloop_support";
const maxBytes = 16 * 1024;
const cursor = z.string().regex(/^[1-9]\d{0,14}$/).transform(Number).optional();
const reportFilters = z.union([
  z.strictObject({ summary: z.literal("1") }),
  z.strictObject({ before: cursor, contact: z.literal("1").optional() }),
]);
const inboxFilters = z.strictObject({
  before: cursor, status: z.enum(statuses).optional(), category: z.enum(categories).optional(),
});

// Keep ordinary Unicode text (including Indian scripts) intact. Do not accept
// embedded files, credentials or links in either direction.
const unsafeText = [
  /(?:https?|ftp|file):\/\/|www\.|data:\s*[\w./+-]*[;,]|;base64,/i,
  /[a-z0-9_+/-]{100,}={0,2}/i,
  /\b(?:passw(?:or)?d|api[_ -]?key|token|authorization|cookie|secret|otp|pin)\s*[:=]\s*\S/i,
  /\b(?:bearer\s+[a-z0-9._~+/-]{8,}|sk[-_][a-z0-9_-]{16,}|eyJ[\w-]{8,}\.[\w-]+\.)/i,
  /-----BEGIN [\w ]*PRIVATE KEY-----/i,
];
const message = z.string().trim().min(1).max(supportTextLimit).refine(text =>
  !/[\p{Cc}\p{Cs}\u202a-\u202e\u2066-\u2069]/u.test(text.replace(/[\n\r\t]/g, "")) &&
  /[^\s\p{Cf}]/u.test(text) && !unsafeText.some(pattern => pattern.test(text)),
);
const positiveId = z.int().positive();
const userAction = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("create"), requestId: z.uuid(),
    category: z.enum(categories), description: message, locale: z.enum(spokenLanguages),
    email: z.string().trim().max(254).pipe(z.email()).optional(),
    step: z.int().min(0).lt(activityCount).optional(),
    lesson: z.int().min(0).lt(lessonCount).optional(),
    interview: z.boolean().optional(), context: z.literal("direct").optional(),
    errorCode: z.enum(issueCodes).optional(),
  }).refine(input => {
    const activity = input.step !== undefined || input.lesson !== undefined;
    if (input.context === "direct" && (activity || input.interview)) return false;
    if (input.interview && activity) return false;
    return input.step === undefined || input.lesson === undefined ||
      Math.floor(input.step / activitiesPerLesson) === input.lesson;
  }),
  z.strictObject({ action: z.literal("read"), id: positiveId, through: positiveId }),
]);
const adminAction = z.strictObject({
  action: z.literal("update"), requestId: z.uuid(), id: positiveId,
  status: z.enum(statuses), reply: message.optional(),
});

export type SupportCommand = z.infer<typeof userAction> | z.infer<typeof adminAction> |
  ({ action: "list"; summary?: "1"; contact?: "1" } & z.infer<typeof inboxFilters>);

async function parse(request: NextRequest, inbox: boolean): Promise<SupportCommand> {
  const params = request.nextUrl.searchParams;
  if (request.method === "GET") {
    const values = Object.fromEntries(params);
    const result = (inbox ? inboxFilters : reportFilters).safeParse(values);
    if (!result.success || Object.keys(values).length !== params.size) throw new SupportError(400);
    return { action: "list", ...result.data };
  }
  const length = Number(request.headers.get("content-length"));
  if (params.size || request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json" ||
      !Number.isSafeInteger(length) || length < 1 || length > maxBytes)
    throw new SupportError(400);
  const body = await readJson(request, maxBytes).catch(() => { throw new SupportError(400); });
  const result = (inbox ? adminAction : userAction).safeParse(body);
  if (!result.success) throw new SupportError(422);
  return result.data;
}

export async function handleSupport(request: NextRequest, inbox: boolean) {
  try {
    const denied = await guardRequest(request, !inbox && request.nextUrl.searchParams.has("contact") ? "contact" : "support");
    if (denied) return denied;
    const command = await parse(request, inbox);
    const profile = await currentProfile(request.cookies.get(cookieName)?.value);
    const process = cloudEnabled() ? processPgSupport : processSupport;
    const result = await process(command, inbox, profile, request.cookies.get(guestCookie)?.value);
    const response = NextResponse.json(result.body, { headers });
    if (result.token) {
      response.cookies.set(guestCookie, result.token, {
        path: "/api/account/support", httpOnly: true, secure: secureCookie(request),
        sameSite: "strict", maxAge: guestLifetime / 1000,
      });
    }
    return response;
  } catch (error) {
    const status = error instanceof SupportError ? error.status : 503;
    return NextResponse.json({ error: "Support request unavailable." }, { status, headers });
  }
}
