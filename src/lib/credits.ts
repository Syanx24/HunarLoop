import { lessonCount } from "./profile";

export const creditFeatures = ["voice", "evaluation", "podcast", "interview", "dictate", "translation"] as const;
export type CreditFeature = typeof creditFeatures[number];
export type DebitFeature = "voice" | "evaluation" | "interview";
export const minimumCredits = { voice: 3, evaluation: 1, interview: lessonCount } as const satisfies Record<DebitFeature, number>;

export type CreditEntry = {
  at: number;
  kind: "signup" | "daily" | "judge" | "mock" | "admin" | DebitFeature | "refund";
  delta: number;
  balance: number;
  question?: number | null;
};

export type TopUpRequest = {
  requestId: string;
  amount: number;
  createdAt: number;
  expiresAt: number;
};

export type Wallet = {
  welcomePending: boolean;
  pending: TopUpRequest | null;
  balance: number;
  spendable: number;
  free: number;
  mock: number;
  judge: number;
  remaining: number;
  consumed: number;
  history: CreditEntry[];
  enabled: boolean;
};

// Admin report amounts are rupees. Server-side accounting uses integer micro-rupees.
type SpendTotals = { spentToday: number; spentMonth: number };
type FeatureSpend = SpendTotals & { feature: CreditFeature };
export type CreditReport = SpendTotals & {
  day: string;
  enabled: boolean;
  dailyLimit: number;
  savingsToday: number;
  savingsMonth: number;
  cacheHits: number;
  available: number;
  consumed: number;
  requests: Array<TopUpRequest & { id: string }>;
  users: Array<Wallet & SpendTotals & { id: string }>;
  features: FeatureSpend[];
  adminUsage?: SpendTotals & { claimed: number; features: FeatureSpend[] };
};

// The private directory includes registered accounts without an activated wallet.
export type AdminAccount = {
  id: string;
  name: string;
  email: string;
  blocked: boolean;
  admin: boolean;
};

export type AdminReport = CreditReport & { accounts: AdminAccount[] };
