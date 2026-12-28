const tracks = {
  dsa: ["c", "cpp", "java", "python"],
  aiml: ["python"],
  communication: ["en"],
  sales: ["en", "hinglish", "bn", "ta", "te", "mr", "hi", "gu", "kn", "ml", "pa", "od"],
} as const;

export const spokenLanguages = tracks.sales;
export type SpokenLanguage = (typeof spokenLanguages)[number];

export type Skill = keyof typeof tracks;
export const lessonCount = 6;
export const activitiesPerLesson = 4;
export const milestoneSize = activitiesPerLesson * 2;
export const activityCount = lessonCount * activitiesPerLesson;
export const activityXP = 10;
export const treasureXP = 30;

export type Journey = {
  cursor: number;
  review: number[];
  skipped?: number[];
  scores: Record<number, number>;
  xp: number;
  streak: number;
};

export interface Profile {
  /** Computed for the current session by the server. Never accepted on signup. */
  admin?: boolean;
  accountId?: string;
  name: string;
  email: string;
  role: "student" | "graduate" | "working" | "other";
  goal: "job" | "work" | "explore";
  language: (typeof tracks)[Skill][number];
  skill: Skill;
  completed: number;
  readyForPractice: boolean;
  journey?: Journey;
}

export type ProfileDetails = Pick<Profile, "name" | "role" | "goal">;

export function position(profile: Profile) {
  // Resume profiles that were already between theory and practice.
  return profile.journey?.cursor ??
    profile.completed * activitiesPerLesson + (profile.readyForPractice ? 3 : 0);
}

export function canOpenActivity(profile: Profile, step: number) {
  return Number.isInteger(step) && step >= 0 && step < activityCount &&
    (profile.admin === true || step <= position(profile));
}

export function canOpenLesson(profile: Profile, lesson: number) {
  return Number.isInteger(lesson) && lesson >= 0 && lesson < lessonCount &&
    (profile.admin === true || lesson <= profile.completed);
}

// Admins may preview any lesson, but only earned progress waives interview fees.
export function interviewEarned(profile: Profile) {
  return position(profile) === activityCount && !profile.journey?.skipped?.length;
}

export function isVoiceStep(skill: Skill, step: number) {
  return (step % milestoneSize === 7 && (skill === "sales" || skill === "communication")) ||
    (skill === "communication" && step === 11);
}

export function progressStats(cursor: number, skipped: readonly number[] = []) {
  const completed = cursor - skipped.length;
  const earned = Array.from({ length: activityCount / milestoneSize }, (_, unit) =>
    cursor >= (unit + 1) * milestoneSize && !skipped.some(i => Math.floor(i / milestoneSize) === unit));
  const count = earned.filter(Boolean).length;
  return { completed, earned, count, xp: completed * activityXP + count * treasureXP };
}

export type TrackLanguage = Profile["language"];

export const allowedLanguages: Readonly<
  Record<Skill, readonly TrackLanguage[]>
> = tracks;
