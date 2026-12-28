import type { SpokenLanguage } from "@/lib/profile";

// Each pair is ordered by role: Parthi asks, Sayan answers. Keep the same
// two personas for a language across every course and episode.
export const voices = {
  en: ["sanchita_en_companion", "dev_en_conversational"],
  hi: ["shreya_hi_conversational", "kabir_hi_conversational"],
  hinglish: ["sanchita_enhi_companion", "shubh_enhi_companion"],
  bn: ["roopa_bn_conversational", "arnab_bn_conversation"],
  ta: ["nila_ta_customer", "ilango_ta_customer"],
  te: ["sravani_te_companion", "charan_te_companion"],
  mr: ["ishita_mr_conversational", "nilesh_mr_conversation"],
  gu: ["pooja_gu_conversational", "bhavik_gu_conversation"],
  kn: ["chaitra_kn_conversation", "chetan_kn_conversation"],
  ml: ["anagha_ml_companion", "midhun_ml_companion"],
  pa: ["harpreet_pa_narration", "anand_pa_conversation"],
  od: ["rashmita_or_companion", "niranjan_or_companion"],
} as const satisfies Record<SpokenLanguage, readonly [string, string]>;

export function customerVoice(language: SpokenLanguage) {
  return language === "en" ? "simran_en_customer" : voices[language][0];
}
