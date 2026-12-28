"use client";

import { createContext, useContext, useLayoutEffect, useState, type ReactNode } from "react";
import { Languages, ChevronDown } from "lucide-react";
import type { SpokenLanguage } from "@/lib/profile";
import { translate, type Phrase } from "@/lib/interface-copy";
import { nativeNames, htmlLanguage } from "@/lib/languages";

type Display = {
  locale: SpokenLanguage;
  supportLocale: SpokenLanguage;
  setLocale: (next: SpokenLanguage) => void;
  t: (phrase: Phrase) => string;
};

const DisplayContext = createContext<Display | null>(null);

export function LocaleProvider({
  initial,
  children,
}: {
  initial: SpokenLanguage;
  children: ReactNode;
}) {
  const [locale, select] = useState(initial);
  function setLocale(next: SpokenLanguage) {
    if (next === locale) return;
    document.cookie = "hunarloop_locale=" + next + "; Path=/; Max-Age=31536000; SameSite=Lax";
    document.documentElement.lang = htmlLanguage(next);
    select(next);
  }
  return (
    <DisplayContext.Provider value={{locale, supportLocale: locale, setLocale, t: (phrase) => translate(locale, phrase)}}>
      {children}
    </DisplayContext.Provider>
  );
}

export function useLocale() {
  const context = useContext(DisplayContext);
  if (!context) throw new Error("Missing language provider.");
  return context;
}

// Keep the language of a practice session separate from the app preference.
export function PathLocale({ locale, supportLocale = locale, children }: {
  locale: SpokenLanguage;
  supportLocale?: SpokenLanguage;
  children: ReactNode;
}) {
  const { locale: appLocale, setLocale } = useLocale();
  useLayoutEffect(() => {
    document.documentElement.lang = htmlLanguage(locale);
    return () => { document.documentElement.lang = htmlLanguage(appLocale); };
  }, [locale, appLocale]);
  return (
    <DisplayContext.Provider value={{ locale, supportLocale, setLocale, t: (phrase) => translate(locale, phrase) }}>
      {children}
    </DisplayContext.Provider>
  );
}

export function LanguagePicker({ disabled = false }: { disabled?: boolean }) {
  const { locale, setLocale, t } = useLocale();
  return (
    <label className="display-language" title={t("App language")}>
      <Languages size={17} aria-hidden />
      <span>{nativeNames[locale]}</span>
      <ChevronDown size={14} aria-hidden />
      <select
        aria-label={t("App language")}
        disabled={disabled}
        value={locale}
        data-app-language
        onChange={(event) => setLocale(event.currentTarget.value as SpokenLanguage)}
      >
        {Object.entries(nativeNames).map(([code, label]) => (
          <option value={code} key={code} lang={htmlLanguage(code)}>
            {label}
          </option>
        ))}
      </select>
    </label>
  );
}
