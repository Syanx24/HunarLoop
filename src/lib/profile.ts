const tracks = {
  dsa: ["c", "cpp", "java", "python"],
  aiml: ["python"],
  communication: ["en"],
  sales: ["en", "hinglish", "bn", "ta", "te", "mr", "hi", "gu", "kn", "ml"],
} as const;

export type Skill = keyof typeof tracks;

export interface Profile {
  name: string;
  email: string;
  role: "student" | "graduate" | "working" | "other";
  goal: "job" | "work" | "explore";
  language: (typeof tracks)[Skill][number];
  minutes: 5 | 10 | 15;
  skill: Skill;
  completed: number;
}

export type TrackLanguage = Profile["language"];

export const allowedLanguages: Readonly<
  Record<Skill, readonly TrackLanguage[]>
> = tracks;
