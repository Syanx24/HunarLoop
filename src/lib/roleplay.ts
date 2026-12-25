import type { SpokenLanguage } from "./profile";

export type RolePath = {
  skill: "communication" | "sales";
  language: SpokenLanguage;
  lesson: number;
};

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
  partner: "Mira" | "Kabir";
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
