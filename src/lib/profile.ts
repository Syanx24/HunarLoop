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

export interface Profile {
  name: string;
  email: string;
  role: "student" | "graduate" | "working" | "other";
  goal: "job" | "work" | "explore";
  language: (typeof tracks)[Skill][number];
  skill: Skill;
  completed: number;
  readyForPractice: boolean;
}

export type TrackLanguage = Profile["language"];

export const allowedLanguages: Readonly<
  Record<Skill, readonly TrackLanguage[]>
> = tracks;
