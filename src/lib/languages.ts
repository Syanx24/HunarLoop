import type { SpokenLanguage } from "./profile";

export const nativeNames = {
  en: "English",
  hinglish: "Hinglish",
  bn: "বাংলা",
  ta: "தமிழ்",
  te: "తెలుగు",
  mr: "मराठी",
  hi: "हिन्दी",
  gu: "ગુજરાતી",
  kn: "ಕನ್ನಡ",
  ml: "മലയാളം",
} as const satisfies Record<SpokenLanguage, string>;

export function htmlLanguage(code: string) {
  return code === "hinglish" ? "hi" : code;
}
