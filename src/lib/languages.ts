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
  pa: "ਪੰਜਾਬੀ",
  od: "ଓଡ଼ିଆ",
} as const satisfies Record<SpokenLanguage, string>;

export function htmlLanguage(code: string) {
  // Sarvam uses od-IN for Odia. Browsers and Intl use the BCP 47 tag or.
  if (code === "od") return "or";
  return code === "hinglish" ? "hi" : code;
}
