// Only display copy can change when switching languages. Scores, evidence
// and learner responses always come from the original assessment.
export type GapWording = {
  criteria: { label: string; advice: string }[];
  improved: string;
  next: string;
};

export type FeedbackTranslation = {
  text: string;
  gap?: GapWording;
  reply?: string;
  questions?: string[];
};
