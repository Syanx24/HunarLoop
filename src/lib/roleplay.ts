import type { Skill, SpokenLanguage, TrackLanguage } from "./profile";

// The synchronous speech endpoint accepts at most 30 seconds per upload.
export const callSeconds = { voice: 20, interview: 30 } as const;
export const answerLength = { voice: 1000, interview: 1500 } as const;

export type RolePath = {
  skill: "communication" | "sales";
  language: SpokenLanguage;
  lesson: number;
  interview?: never;
};

export type InterviewPath = {
  skill: Skill;
  language: SpokenLanguage;
  // The selected track (e.g. C++) is separate from the spoken language.
  interview: TrackLanguage;
  lesson?: never;
};

export type CallPath = RolePath | InterviewPath;

// Use the same three-turn scenarios and audio cache as milestone one.
export function directCalls(salesLanguage: SpokenLanguage) {
  return {
    communication: { skill: "communication", language: "en", lesson: 1 },
    sales: { skill: "sales", language: salesLanguage, lesson: 1 },
  } as const satisfies Record<RolePath["skill"], RolePath>;
}

export type RoleCriterion = {
  label: string;
  max: number;
  points: number;
  evidence: string;
  advice: string;
  matched?: number;
  checks?: number;
};

export function practicePartner(lesson: number) {
  return lesson === 2 || lesson === 3 ? "Sayan" : "Parthi";
}

export type RoleState = {
  id: string;
  live: boolean;
  earnedInterview?: boolean;
  partner: ReturnType<typeof practicePartner>;
  mood: "neutral" | "interested" | "skeptical" | "satisfied";
  goal: string;
  turns: { prompt: string; answer?: string }[];
  samples: string[];
  report?: {
    score: number;
    liveTurns?: number;
    previousScore?: number;
    coaching?: string;
    feedbackTicket?: string;
    criteria: RoleCriterion[];
    improved: string;
    next: string;
  };
};
