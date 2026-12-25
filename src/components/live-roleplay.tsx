"use client";

import { useState } from "react";
import {
  ArrowRight, Check, Keyboard, Mic, Phone, RotateCcw, Send, Square, Volume2,
} from "lucide-react";
import type { Profile, SpokenLanguage } from "@/lib/profile";
import type { RolePath, RoleState } from "@/lib/roleplay";
import { callText } from "@/lib/roleplay-copy";
import { htmlLanguage, nativeNames } from "@/lib/languages";
import { Companion } from "./companion";
import { useLocale } from "./locale";
import { useRoleplay } from "./use-roleplay";
import s from "./live-roleplay.module.css";

type Props = {
  profile: Profile;
  lesson: number;
  previousScore?: number;
  onPass: (score: number) => void;
  onMistake: (score?: number) => void;
  onComplete: () => void;
};
const pass = 60;
const bars = [8, 14, 9, 24, 35, 17, 22, 12, 28, 40, 17, 24, 35, 42, 15, 23, 10, 28, 12, 8];

function Transcript({ call, lang }: { call: RoleState; lang: string }) {
  const { locale } = useLocale();
  const labels = callText[locale];
  const history = call.turns.filter((item) => item.answer);
  if (!history.length) return null;
  return (
    <details className={s.history}>
      <summary>{labels.transcript} · {history.length}</summary>
      <ol lang={lang}>
        {history.map(({ prompt, answer }, i) => (
          <li key={i}>
            <strong>{call.partner}</strong>
            <p>{prompt}</p>
            <strong>{labels.you}</strong>
            <p>{answer}</p>
          </li>
        ))}
      </ol>
    </details>
  );
}

function Readiness({
  call, report, previous, retry, complete, lang,
}: {
  call: RoleState;
  report: NonNullable<RoleState["report"]>;
  previous?: number;
  retry: () => void;
  complete: () => void;
  lang: string;
}) {
  const { locale, t } = useLocale();
  const c = callText[locale];
  const { score, criteria, improved, next } = report;
  const liveTurns = report.liveTurns ?? (call.live ? call.turns.length : 0);
  const mode = liveTurns === call.turns.length ? t("Live practice") : liveTurns === 0
    ? c.offline : t("Live practice") + " " + liveTurns + "/" + call.turns.length + " · " + c.offline + " " + (call.turns.length - liveTurns) + "/" + call.turns.length;
  const delta = previous === undefined ? undefined : score - previous;
  const passed = score >= pass;
  return (
    <main className={s.report} data-role-report>
      <section className={s.summary} data-pass={passed} aria-live="polite">
        <div>
          <p>{mode} · {c.target} {pass}</p>
          <h1>{c.report}</h1>
          {report.coaching && <p data-coaching lang={lang}>{report.coaching}</p>}
          <p>{c.note}</p>
          {delta !== undefined && (
            <strong>{c.previous} {previous} ({delta > 0 ? "+" : ""}{delta})</strong>
          )}
        </div>
        <div className={s.score}>
          <strong>{score}</strong> / 100
        </div>
      </section>
      <ul className={s.criteria}>
        {criteria.map(({ label, max, points, evidence, advice }, i) => (
          <li key={i} data-strong={points === max}>
            <div><strong lang={lang}>{label}</strong><b>{points} / {max}</b></div>
            <progress aria-label={label} max={max} value={points} />
            <small>{points === max ? c.strength : c.gap}</small>
            {evidence && <blockquote lang={lang}>{evidence}</blockquote>}
            {points < max && <p lang={lang}>{advice}</p>}
          </li>
        ))}
      </ul>
      <section className={s.next}>
        {improved && <div><h2>{c.phrasing}</h2><p lang={lang}>{improved}</p></div>}
        <div><h2>{c.next}</h2><p lang={lang}>{next}</p></div>
      </section>
      <Transcript call={call} lang={lang} />
      <div className={s.actions}>
        <button className={passed ? s.link : "pill"} onClick={retry}>
          <RotateCcw size={17} aria-hidden /> {t("Try again")}
        </button>
        {passed && <button className="pill" onClick={complete}>
          {t("Finish lesson")} <Check size={19} aria-hidden />
        </button>}
      </div>
    </main>
  );
}

export function LiveRoleplay({
  profile, lesson, previousScore, onComplete, onPass, onMistake,
}: Props) {
  const { t, locale } = useLocale();
  const c = callText[locale];
  const path: RolePath = {
    skill: profile.skill === "sales" ? "sales" : "communication",
    language: profile.language as SpokenLanguage,
    lesson,
  };
  const lang = htmlLanguage(path.language);
  const [previous, setPrevious] = useState(previousScore);
  const {
    audio, call, stage, warning, draft, seconds, volume,
    setDraft, advance, interrupt, listen, stop, play,
  } = useRoleplay(path, (score) => {
    window.scrollTo(0, 0);
    if (score >= pass) onPass(score);
    else onMistake(score);
  });
  const report = call?.report;
  if (call && report) {
    return <Readiness
      call={call} report={report} lang={lang} previous={previous}
      complete={onComplete}
      retry={() => {
        window.scrollTo(0, 0);
        setPrevious(report.score);
        void advance();
      }}
    />;
  }
  const partner = call?.partner ?? (lesson === 2 || lesson === 3 ? "Kabir" : "Mira");
  const turn = call?.turns.length ?? 0;
  const speaking = stage === "speaking";
  const recording = stage === "listening";
  const inputBusy = recording || stage === "permission" || stage === "transcribe";
  const waiting = stage === "thinking" || stage === "buffering";
  const expired = warning === "expired";
  const status = stage === "opening" ? t("Loading the conversation…")
    : stage === "buffering" ? t("Preparing voices…")
    : speaking ? t("Speaking")
    : stage === "idle" ? c.details
    : c[stage as "ready" | "listening" | "transcribe" | "thinking" | "permission"];
  return (
    <main className={s.scene} data-roleplay={path.skill} data-stage={stage}>
      <audio ref={audio} onEnded={() => { if (speaking) interrupt(); }} />
      <aside className={s.partner} data-mood={call?.mood}>
        <div className={s.labels}>
          <span>{nativeNames[path.language]}</span>
          {call && <span>{call.live ? t("Live practice") : c.offline}</span>}
        </div>
        <div className={s.face}>
          <Companion shape={partner === "Mira" ? "berry" : "loop"}
            pose={call?.mood === "skeptical" ? "hint" : call?.mood === "interested" ? "cheer" : "guide"} />
        </div>
        <div className={s.badge}>
          <strong>{partner}</strong>
          {call && <span>{c[call.mood]}</span>}
        </div>
        <div className={s.wave} aria-hidden>
          {bars.map((height, i) => (
            <i key={i} style={{
              height: recording ? 5 + height * volume : speaking ? height : 5,
              animationDelay: -(i % 7) * 90 + "ms",
            }} />
          ))}
        </div>
        <p role="status">{call ? status : c[path.skill]}</p>
      </aside>
      <div className={s.conversation}>
        <div className={s.topline}>
          <strong>{t("Lesson")} {lesson + 1}</strong>
          <span>{turn} / 3</span>
        </div>
        {!call ? (
          <>
            <h1>{c[path.skill]}</h1>
            <p>{c.details}</p>
            <p className={s.note}>{c.privacy}</p>
            <button className="pill" disabled={stage === "opening"} onClick={() => void advance()}>
              <Phone size={18} aria-hidden />
              {stage === "opening" ? status : c.start}
            </button>
          </>
        ) : (
          <>
            <p lang={lang} className={s.goal}>{call.goal}</p>
            <div className={s.question} key={turn}>
              <h1 lang={lang} aria-live="polite">{call.turns[turn - 1].prompt}</h1>
              <button className={s.link}
                disabled={inputBusy || waiting || expired}
                onClick={() => speaking ? interrupt() : void play(call)}>
                {speaking ? <Square size={15} aria-hidden /> : <Volume2 size={18} aria-hidden />}
                {speaking ? c.stop : c.replay}
              </button>
            </div>
            {!expired && (draft !== undefined ? (
              <div className={s.edit}>
                <label htmlFor="live-reply">{c.confirm}</label>
                <textarea
                  lang={lang} value={draft} id="live-reply" maxLength={1000} rows={3}
                  disabled={waiting} onChange={(event) => setDraft(event.target.value)}
                />
                <div className={s.actions}>
                  <button className={s.link} disabled={waiting} onClick={() => setDraft(undefined)}>
                    {c.cancel}
                  </button>
                  <button className="pill" onClick={() => void advance(draft.trim())}
                    disabled={waiting || !draft.trim()}>
                    <Send size={16} aria-hidden /> {c.send}
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className={s.actions}>
                  {call.live && (
                    <button className={s.mic}
                      disabled={waiting || (inputBusy && !recording)}
                      onClick={recording ? stop : listen}>
                      {recording ? <Square size={17} fill="currentColor" aria-hidden /> : <Mic size={20} aria-hidden />}
                      {recording ? c.stop : inputBusy ? status : c.talk}
                    </button>
                  )}
                  {inputBusy ? (
                    <button className={s.link} onClick={interrupt}>{c.cancel}</button>
                  ) : (
                    <button className={s.link} disabled={waiting} onClick={() => { interrupt(); setDraft(""); }}>
                      <Keyboard size={19} aria-hidden />{c.type}
                    </button>
                  )}
                </div>
                {recording && <p className={s.note}>0:{String(seconds).padStart(2, "0")} / 0:20</p>}
                {!inputBusy && (
                  <details className={s.samples} open={!call.live} key={turn}>
                    <summary>{c.samples}</summary>
                    {call.samples.map((line, i) => (
                      <button key={i} disabled={waiting} onClick={() => void advance(line, true)}>
                        <span lang={lang}>{line}</span><ArrowRight size={18} aria-hidden />
                      </button>
                    ))}
                  </details>
                )}
              </>
            ))}
            <Transcript call={call} lang={lang} />
          </>
        )}
        {warning && <p role="alert" className={s.warning}>
          {warning === "connection" ? t("Please try again.") : c[warning]}
        </p>}
        {call && (expired || warning === "connection") && (
          <button className={s.link} onClick={() => void advance()}>
            <RotateCcw size={18} aria-hidden />{c.again}
          </button>
        )}
      </div>
    </main>
  );
}
