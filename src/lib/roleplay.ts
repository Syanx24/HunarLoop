import type { SpokenLanguage } from "./profile";

export type RolePath = {
  skill: "communication" | "sales";
  language: SpokenLanguage;
  lesson: number;
};

// Use the same three-turn scenarios and audio cache as milestone one.
export const directCalls = {
  communication: { skill: "communication", language: "en", lesson: 1 },
  sales: { skill: "sales", language: "bn", lesson: 1 },
} as const satisfies Record<RolePath["skill"], RolePath>;

export type RoleCriterion = {
  label: string;
  max: number;
  points: number;
  evidence: string;
  advice: string;
  matched?: number;
  checks?: number;
};

export type RoleState = {
  id: string;
  live: boolean;
  partner: "Parthi" | "Sayan";
  mood: "neutral" | "interested" | "skeptical" | "satisfied";
  goal: string;
  turns: { prompt: string; answer?: string }[];
  samples: string[];
  report?: {
    score: number;
    liveTurns?: number;
    coaching?: string;
    criteria: RoleCriterion[];
    improved: string;
    next: string;
  };
};
