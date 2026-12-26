const tracks = {
  dsa: ["c", "cpp", "java", "python"],
  aiml: ["python"],
  communication: ["en"],
  sales: ["en", "hinglish", "bn", "ta", "te", "mr", "hi", "gu", "kn", "ml"],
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
  scores: Record<number, number>;
  xp: number;
  streak: number;
};

export interface Profile {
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

export function position(profile: Profile) {
  // Resume profiles that were already between theory and practice.
  return profile.journey?.cursor ??
    profile.completed * activitiesPerLesson + (profile.readyForPractice ? 3 : 0);
}

export type TrackLanguage = Profile["language"];

export const allowedLanguages: Readonly<
  Record<Skill, readonly TrackLanguage[]>
> = tracks;
