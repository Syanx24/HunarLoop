import { z } from "zod";
import { allowedLanguages, lessonCount, activityCount, type Profile, type Skill } from "@/lib/profile";

const email = z.string().trim().toLowerCase().max(254).pipe(z.email());
const password = z.string().min(8).max(128);
const track = {
  skill: z.enum(Object.keys(allowedLanguages) as Skill[]),
  language: z.enum(Object.values(allowedLanguages).flat()),
};

export function validTrack({ skill, language }: Pick<Profile, "skill" | "language">) {
  return allowedLanguages[skill].includes(language);
}

const editableDetails = {
  name: z
    .string()
    .trim()
    .min(1)
    .max(48)
    .regex(/^[^\p{Cc}]+$/u),
  role: z.enum(["student", "graduate", "working", "other"]),
  goal: z.enum(["job", "work", "explore"]),
};
export const details = { ...editableDetails, email, ...track };
export const profile = z
  .object({
    ...details,
    completed: z.int().min(0).max(lessonCount),
    readyForPractice: z.literal([0, 1]).transform((ready) => ready === 1),
  })
  .refine(validTrack);
export const action = z.discriminatedUnion("action", [
  z
    .strictObject({ action: z.literal("signup"), ...details, password })
    .refine(validTrack),
  z.strictObject({ action: z.literal("login"), email, password }),
  z.strictObject({ action: z.literal("logout") }),
  z.strictObject({ action: z.literal("editProfile"), ...editableDetails }),
  z.strictObject({
    action: z.literal("activity"),
    ...track,
    step: z.int().min(0).lt(activityCount),
    result: z.enum(["pass", "miss", "skip"]),
    score: z.int().min(0).max(100).optional(),
  }).refine(validTrack),
  z
    .strictObject({
      action: z.literal("update"),
      skill: track.skill,
      language: track.language.optional(),
    })
    .refine(
      ({ skill, language }) => !language || validTrack({ skill, language }),
    ),
  z
    .strictObject({
      action: z.enum(["theory", "complete"]),
      ...track,
      lesson: z.int().min(0).lt(lessonCount),
    })
    .refine(validTrack),
]);

export class AccountError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
