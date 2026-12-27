import type { Skill, SpokenLanguage, TrackLanguage } from "./profile";

export const categories = [
  "podcast", "voice", "lesson", "credits", "account", "bug", "suggestion", "other",
] as const;
export const statuses = ["open", "in_progress", "resolved"] as const;
export const issueCodes = [
  "lesson_load", "progress_save", "podcast_load", "podcast_playback", "voice_start",
  "voice_audio", "voice_connection", "microphone", "feedback",
] as const;

export const supportTextLimit = 1500;
export type SupportCategory = (typeof categories)[number];
export type SupportStatus = (typeof statuses)[number];
export type IssueCode = (typeof issueCodes)[number];

export type SupportReply = {
  id: number;
  text: string;
  createdAt: number;
};

export type SupportTicket = {
  id: number;
  reference: string;
  category: SupportCategory;
  description: string;
  status: SupportStatus;
  createdAt: number;
  updatedAt: number;
  accountId: string | null;
  email: string | null;
  skill: Skill | null;
  language: TrackLanguage | null;
  locale: SpokenLanguage;
  step: number | null;
  lesson: number | null;
  interview: boolean;
  errorCode: IssueCode | null;
  replies: SupportReply[];
  unread: boolean;
};

export type SupportPage = {
  tickets: SupportTicket[];
  unread: number;
  unresolved: number;
  next: number | null;
  guest: boolean;
};
