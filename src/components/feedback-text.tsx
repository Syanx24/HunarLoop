"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, Languages, RotateCcw } from "lucide-react";
import { htmlLanguage, nativeNames } from "@/lib/languages";
import type { FeedbackTranslation } from "@/lib/feedback";
import { spokenLanguages, type SpokenLanguage } from "@/lib/profile";
import { useLocale } from "./locale";
import s from "./feedback-text.module.css";

const copy = {
  en: ["Translate feedback", "Show original", "Translating…", "Translation unavailable. You can still read the original."],
  hinglish: ["Feedback translate karein", "Original dekhein", "Translate ho raha hai…", "Abhi translation nahi ho paaya. Original padh sakte hain."],
  bn: ["মতামত অনুবাদ করুন", "মূল লেখা দেখুন", "অনুবাদ হচ্ছে…", "অনুবাদ করা গেল না। মূল লেখাটি পড়তে পারেন।"],
  ta: ["கருத்தை மொழிபெயர்க்கவும்", "அசலைப் பார்க்கவும்", "மொழிபெயர்க்கிறது…", "மொழிபெயர்க்க முடியவில்லை. அசல் உரையைப் படிக்கலாம்."],
  te: ["అభిప్రాయాన్ని అనువదించండి", "అసలు పాఠం చూడండి", "అనువదిస్తున్నాం…", "అనువాదం అందుబాటులో లేదు. అసలు పాఠం చదవవచ్చు."],
  mr: ["अभिप्रायाचे भाषांतर करा", "मूळ मजकूर पहा", "भाषांतर होत आहे…", "भाषांतर उपलब्ध नाही. मूळ मजकूर वाचू शकता."],
  hi: ["सुझाव का अनुवाद करें", "मूल पाठ देखें", "अनुवाद हो रहा है…", "अनुवाद उपलब्ध नहीं है। आप मूल पाठ पढ़ सकते हैं।"],
  gu: ["પ્રતિભાવનો અનુવાદ કરો", "મૂળ લખાણ જુઓ", "અનુવાદ થઈ રહ્યો છે…", "અનુવાદ ઉપલબ્ધ નથી. મૂળ લખાણ વાંચી શકો છો."],
  kn: ["ಪ್ರತಿಕ್ರಿಯೆಯನ್ನು ಅನುವಾದಿಸಿ", "ಮೂಲ ಪಠ್ಯ ನೋಡಿ", "ಅನುವಾದಿಸಲಾಗುತ್ತಿದೆ…", "ಅನುವಾದ ಲಭ್ಯವಿಲ್ಲ. ಮೂಲ ಪಠ್ಯವನ್ನು ಓದಬಹುದು."],
  ml: ["അഭിപ്രായം പരിഭാഷപ്പെടുത്തുക", "മൂലരൂപം കാണുക", "പരിഭാഷപ്പെടുത്തുന്നു…", "പരിഭാഷ ലഭ്യമല്ല. മൂലരൂപം വായിക്കാം."],
  pa: ["ਫੀਡਬੈਕ ਦਾ ਅਨੁਵਾਦ ਕਰੋ", "ਅਸਲ ਲਿਖਤ ਵੇਖੋ", "ਅਨੁਵਾਦ ਹੋ ਰਿਹਾ ਹੈ…", "ਅਨੁਵਾਦ ਉਪਲਬਧ ਨਹੀਂ ਹੈ। ਤੁਸੀਂ ਅਸਲ ਲਿਖਤ ਪੜ੍ਹ ਸਕਦੇ ਹੋ।"],
  od: ["ମତାମତ ଅନୁବାଦ କରନ୍ତୁ", "ମୂଳ ଲେଖା ଦେଖନ୍ତୁ", "ଅନୁବାଦ ହେଉଛି…", "ଅନୁବାଦ ଉପଲବ୍ଧ ନାହିଁ। ମୂଳ ଲେଖା ପଢ଼ିପାରିବେ।"],
} satisfies Record<SpokenLanguage, [string, string, string, string]>;

type ReportKind = "readiness" | "refund" | "interview";
type Cache = Partial<Record<SpokenLanguage, FeedbackTranslation>>;

function complete(result: FeedbackTranslation, kind: ReportKind) {
  if (!result?.text?.trim()) return false;
  if (kind === "refund") return !!result.reply?.trim();
  const expected = kind === "interview" ? 6 : 3;
  if (result.questions?.length !== expected || !result.questions.every(line => line?.trim())) return false;
  if (kind === "interview") return true;
  const gap = result.gap;
  return gap?.criteria?.length === 6 && gap.criteria.every(row => row.label?.trim() && row.advice?.trim())
    && typeof gap.improved === "string" && !!gap.next?.trim();
}

// One selection for the whole report, independent of the lesson and app
// preferences. A retry or a different ticket starts with an empty cache.
export function useFeedbackTranslation(source: SpokenLanguage, ticket?: string, kind: ReportKind = "refund") {
  const { locale: originalLocale } = useLocale();
  const initial = { ticket, current: source, saved: {} as Cache, busy: false, failed: false };
  const [state, setState] = useState(initial);
  if (state.ticket !== ticket) setState(initial);
  const { current, saved, busy, failed } = state.ticket === ticket ? state : initial;
  const translation = saved[current];
  const locale = translation ? current : originalLocale;
  const [translate, original, loading, unavailable] = copy[locale];
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => {
    request.current?.abort();
    request.current = null;
  }, [ticket]);

  async function choose(target: SpokenLanguage) {
    if (!ticket || request.current) return;
    if (target === source || saved[target]) {
      setState({ ...state, current: target, failed: false });
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    setState({ ...state, busy: true, failed: false });
    const timer = window.setTimeout(() => controller.abort(), 35_000);
    try {
      const response = await fetch("/api/account/feedback/translate", {
        method: "POST", cache: "no-store", credentials: "same-origin", redirect: "error",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ticket, target }),
        signal: controller.signal,
      });
      if (!response.ok) throw new Error();
      const { english, ...result }: FeedbackTranslation & { english?: FeedbackTranslation } = await response.json();
      if (!complete(result, kind)) throw new Error();
      if (request.current !== controller) return;
      const cache = { ...saved, [target]: result };
      if (source !== "en" && english && !cache.en && complete(english, kind)) cache.en = english;
      setState({ ...initial, current: target, saved: cache });
    } catch {
      if (request.current === controller) setState({ ...initial, saved, failed: true });
    } finally {
      window.clearTimeout(timer);
      if (request.current === controller) request.current = null;
    }
  }

  const controls = ticket && (
    <div className={s.controls} data-feedback-translation lang={htmlLanguage(locale)}>
      <label className={s.picker}>
        <Languages size={17} aria-hidden />
        <span>{current === source ? translate : nativeNames[current]}</span>
        <ChevronDown size={15} aria-hidden />
        <select aria-label={translate} value={current} disabled={busy}
          onChange={event => void choose(event.currentTarget.value as SpokenLanguage)}>
          <option value={source}>{original} · {nativeNames[source]}</option>
          {spokenLanguages.filter(code => code !== source).map(code =>
            <option key={code} value={code} lang={htmlLanguage(code)}>{nativeNames[code]}</option>)}
        </select>
      </label>
      {current !== source && <button type="button" className={s.original} disabled={busy} onClick={() => void choose(source)}>
        <RotateCcw size={15} aria-hidden />{original}
      </button>}
      <span role="status">{busy ? loading : failed ? unavailable : ""}</span>
    </div>
  );
  return { locale, translation, controls };
}
