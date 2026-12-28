"use client";

import Image from "next/image";
import { Check } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { htmlLanguage, nativeNames } from "@/lib/languages";
import { languageMapCopy } from "@/lib/language-map-copy";
import type { SpokenLanguage } from "@/lib/profile";
import { localNames } from "@/lib/skill-locales";
import { observeLandingVisibility } from "./landing-motion";
import { useLocale } from "./locale";
import { LoopMark } from "./loop-mark";
import s from "./language-map.module.css";

// State marker, bubble centre and curve control point in the map's 460 × 390 viewBox.
const bubbles = {
  pa: [158, 98, 77, 60, 100, 148, "gold"],
  bn: [284, 186, 376, 261, 286, 257, "coral"],
  gu: [119, 194, 79, 118, 66, 187, "lavender"],
  od: [253, 216, 374, 230, 294, 261, "gold"],
  mr: [163, 231, 77, 133, 162, 154, "coral"],
  hi: [210, 150, 356, 106, 262, 90, "mint"],
  kn: [162, 279, 77, 254, 120, 348, "gold"],
  te: [201, 254, 341, 247, 271, 297, "lavender"],
  ml: [167, 325, 77, 270, 108, 335, "mint"],
  ta: [190, 321, 325, 292, 253, 342, "coral"],
} as const satisfies Record<Exclude<SpokenLanguage, "en" | "hinglish">,
  readonly [number, number, number, number, number, number, string]>;

const pairs = [["pa", "bn"], ["gu", "od"], ["mr", "hi"], ["kn", "te"], ["ml", "ta"]] as const;
const interval = 3300;
type RegionalLanguage = keyof typeof bubbles;
type Slide = { page: number; solo?: RegionalLanguage };

function LanguagePair({ pair, shown, reveal }: {
  pair: (typeof pairs)[number];
  shown: readonly RegionalLanguage[];
  reveal: (code: RegionalLanguage) => void;
}) {
  const { locale, setLocale } = useLocale();
  return (
    <div className={s.pair}>
      {pair.map(code => {
        const active = shown.includes(code);
        const [x, y, bx, by, cx, cy, tone] = bubbles[code];
        const style = {
          "--x": 100 * x / 460 + "%", "--y": 100 * y / 390 + "%",
          "--from-x": (x - bx) / 4.6 + "cqw", "--from-y": (y - by) / 4.6 + "cqw",
          "--tone": `var(--${tone})`,
        } as CSSProperties;
        const id = `language-bubble-${code}`;
        return (
          <div className={s.language} key={code} style={style}>
            <button type="button" className={s.marker} data-marker={code}
              aria-label={localNames[locale][code]} aria-controls={id}
              aria-expanded={active} onClick={() => reveal(code)} />
            <div className={s.detail} inert={!active}>
              <svg className={s.connector} viewBox="0 0 460 390" aria-hidden="true">
                <path d={`M${x} ${y} Q${cx} ${cy} ${bx} ${by}`} fill="none"
                  stroke="var(--ink)" strokeWidth="1.8" strokeDasharray="0.4 5"
                  strokeLinecap="round" />
              </svg>
              <div className={s.anchor} style={{ left: 100 * bx / 460 + "%", top: 100 * by / 390 + "%" }}>
                <button id={id} type="button" className={s.bubble} data-language={code}
                  aria-pressed={locale === code} onClick={() => setLocale(code)}>
                  <strong lang={htmlLanguage(code)}>{nativeNames[code]}</strong>
                  <span lang="en">{localNames.en[code]}</span>
                  {locale === code && <Check size={16} strokeWidth={3} aria-hidden />}
                </button>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function LanguageMap() {
  const { locale, setLocale, t } = useLocale();
  const copy = languageMapCopy[locale];
  const [before, between, after] = copy.coverage;
  const map = useRef<HTMLDivElement>(null);
  // A click on an already visible dot also gives the learner a full interval.
  const [slide, setSlide] = useState<Slide>(() => ({
    page: Math.max(0, pairs.findIndex(pair => pair.some(code => code === locale))),
  }));
  const shown = slide.solo ? [slide.solo] : pairs[slide.page];
  const [keyboardFocus, setKeyboardFocus] = useState(false);
  const [visible, setVisible] = useState(false);
  const remaining = useRef(interval);

  useEffect(() => observeLandingVisibility(map.current!, setVisible, 0.25), []);

  // Only changing the displayed pair or selecting a marker resets the clock.
  useEffect(() => {
    remaining.current = interval;
  }, [slide]);

  useEffect(() => {
    if (!visible || keyboardFocus) return;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    let timer: number;
    let deadline: number | undefined;
    function pause() {
      if (deadline === undefined) return;
      window.clearTimeout(timer);
      remaining.current = Math.max(0, deadline - performance.now());
      deadline = undefined;
    }
    function sync() {
      if (motion.matches) return pause();
      deadline = performance.now() + remaining.current;
      timer = window.setTimeout(() => setSlide({ page: (slide.page + 1) % pairs.length }), remaining.current);
    }
    sync();
    motion.addEventListener("change", sync);
    return () => {
      pause();
      motion.removeEventListener("change", sync);
    };
  }, [visible, keyboardFocus, slide]);

  function extra(code: "en" | "hinglish") {
    return (
      <button type="button" className={s.extra} data-language={code}
        aria-pressed={locale === code} onClick={() => setLocale(code)}>
        {localNames[locale][code]}
      </button>
    );
  }

  return (
    <section className={"wrap " + s.section} aria-labelledby="language-heading" data-language-map>
      <div className={s.copy}>
        <div className={s.brand} aria-hidden="true"><LoopMark width={38} /> HunarLoop</div>
        <h2 id="language-heading">
          {copy.title[0]}<em>{copy.title[1]}</em>{copy.title[2]}
        </h2>
        <p className={s.line}>{copy.line}</p>
        <p className={s.coverage}>{before}{extra("en")}{between}{extra("hinglish")}{after}</p>
      </div>
      <div ref={map} className={s.map} role="group" aria-label={t("App language")}
        data-pair={slide.page} data-visible={visible} data-solo={slide.solo}
        onFocus={event => setKeyboardFocus(event.target.matches(":focus-visible"))}
        onBlur={() => setKeyboardFocus(false)}>
        <Image className={s.india} src="/india-language-map.svg" width={460} height={390} alt="" />
        {pairs.map((pair, i) => (
          <LanguagePair key={pair[0]} pair={pair} shown={shown}
            reveal={code => setSlide({ page: i, solo: code })} />
        ))}
      </div>
    </section>
  );
}
