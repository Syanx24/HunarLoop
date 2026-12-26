export type CreditFeature = "voice" | "evaluation" | "podcast";
export type DebitFeature = Exclude<CreditFeature, "podcast">;

export type CreditEntry = {
  at: number;
  kind: "signup" | "daily" | "judge" | "mock" | DebitFeature | "refund";
  delta: number;
  balance: number;
};

export type Wallet = {
  balance: number;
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
export type CreditReport = SpendTotals & {
  day: string;
  enabled: boolean;
  dailyLimit: number;
  savingsToday: number;
  savingsMonth: number;
  cacheHits: number;
  available: number;
  consumed: number;
  users: Array<Wallet & SpendTotals & { id: string }>;
  features: Array<SpendTotals & { feature: CreditFeature }>;
};
