import "server-only";
import { z } from "zod";
import { spokenLanguages, type SpokenLanguage } from "@/lib/profile";
import { seal, unseal } from "./private-state";

// Indexes address authored feedback, never the learner's words or scores.
const details = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("readiness"),
    skill: z.enum(["communication", "sales"]),
    lesson: z.number().int().min(0).max(5),
    misses: z.array(z.number().int().min(0).max(2).nullable()).length(6),
    improvementStage: z.number().int().min(0).max(2).nullable(),
    weakest: z.number().int().min(0).max(5),
    reversed: z.boolean(),
    retries: z.tuple([z.boolean(), z.boolean()]),
    hasCoaching: z.boolean(),
  }),
  z.strictObject({
    kind: z.literal("interview"),
    skill: z.enum(["communication", "sales", "aiml", "dsa"]),
    track: z.enum(["c", "cpp", "java", "python", ...spokenLanguages]),
    alternate: z.boolean(),
  }),
  z.strictObject({
    kind: z.literal("refund"),
    verdict: z.enum(["accurate", "promise", "unclear"]),
    reply: z.string().trim().min(1).max(240),
  }),
]);
export type FeedbackDetails = z.infer<typeof details>;

// Only server-issued feedback can be translated. Do not accept arbitrary
// text, transcripts, scores or account IDs from the browser.
const payload = z.strictObject({
  purpose: z.literal("feedback"),
  owner: z.string().min(1),
  source: z.enum(spokenLanguages),
  text: z.string().trim().min(1).max(1000),
  details: details.optional(),
  expires: z.number().int(),
});

export function feedbackTicket(
  owner: string, source: SpokenLanguage, text: string, context?: FeedbackDetails,
) {
  const data = payload.safeParse({
    purpose: "feedback", owner, source, text, details: context, expires: Date.now() + 60 * 60_000,
  });
  if (!data.success) return;
  try {
    return seal(data.data);
  } catch {
    // Optional translation must never discard a completed assessment.
    return undefined;
  }
}

export function readFeedback(owner: string, ticket: string) {
  try {
    const data = payload.parse(unseal(ticket));
    if (data.owner === owner && data.expires > Date.now()) return data;
  } catch {
    // Invalid, expired and cross-account tickets all look alike to the caller.
  }
}
