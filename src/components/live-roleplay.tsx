"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight, Check, Keyboard, Mic, MicOff, Phone, PhoneOff, RotateCcw, Send, Square, Volume2,
} from "lucide-react";
import { InlineCreditRequest } from "./credit-wallet";
import { LoopMark } from "./loop-mark";
import { interviewEarned, type Profile, type SpokenLanguage } from "@/lib/profile";
import { interviewLabels } from "@/lib/interview-copy";
import { localizedLanguageName, skillById } from "./skills";
import { minimumCredits } from "@/lib/credits";
import { answerLength, callSeconds, practicePartner, type CallPath, type RoleState } from "@/lib/roleplay";
import { callText } from "@/lib/roleplay-copy";
import { htmlLanguage, nativeNames } from "@/lib/languages";
import { translate, type Phrase } from "@/lib/interface-copy";
import { HostCharacter } from "./host-character";
import { DisplayLocale, useLocale } from "./locale";
import { SupportButton } from "./support";
import { useRoleplay } from "./use-roleplay";
import { useFeedbackTranslation } from "./feedback-text";
import { usePaidStart } from "./use-credits";
import { voiceCreditsCopy } from "@/lib/voice-credits-copy";
import s from "./live-roleplay.module.css";

type Props = (
  | { interview: true; lesson?: never; profile: Profile }
  | { interview?: false; lesson: number; profile: Pick<Profile, "skill" | "language"> }
) & {
  previousScore?: number;
  direct?: boolean;
  onCallActiveChange?: (active: boolean) => void;
  onReportLocaleChange?: (language?: SpokenLanguage) => void;
  step?: number;
  onPass?: (score: number) => void;
  onMistake?: (score?: number) => void;
  onComplete?: () => void;
  onSkip?: () => void;
};
const pass = 60;
const bars = [8, 14, 9, 24, 35, 17, 22, 12, 28, 40, 17, 24, 35, 42, 15, 23, 10, 28, 12, 8];

function Transcript({ call, lang, questions }: { call: RoleState; lang: string; questions?: string[] }) {
  const { locale } = useLocale();
  const labels = callText[locale];
  const history = call.turns.filter((item) => item.answer);
  if (!history.length) return null;
  return (
    <details className={s.history}>
      <summary>{labels.transcript} · {history.length}</summary>
      <ol>
        {history.map(({ prompt, answer }, i) => (
          <li key={i}>
            <strong>{questions ? voiceCreditsCopy[locale].question + " " + (i + 1) : call.partner}</strong>
            <p lang={questions ? htmlLanguage(locale) : lang}>{questions?.[i] ?? prompt}</p>
            <strong>{labels.you}</strong>
            <p lang={lang}>{answer}</p>
          </li>
        ))}
      </ol>
    </details>
  );
}

function Readiness({
  call, report, previous, retry, complete, source, feedback,
}: {
  call: RoleState;
  report: NonNullable<RoleState["report"]>;
  previous?: number;
  retry: () => void;
  complete?: () => void;
  source: SpokenLanguage;
  feedback: ReturnType<typeof useFeedbackTranslation>;
}) {
  const lang = htmlLanguage(source);
  const { locale, t } = useLocale();
  const c = callText[locale];
  const { score, criteria } = report;
  const { translation, controls } = feedback;
  const { improved, next } = translation?.gap ?? report;
  const wordingLang = translation ? htmlLanguage(locale) : lang;
  const liveTurns = report.liveTurns ?? (call.live ? call.turns.length : 0);
  const mode = liveTurns === call.turns.length ? t("Live practice") : liveTurns === 0
    ? c.offline : t("Live practice") + " " + liveTurns + "/" + call.turns.length + " · " + c.offline + " " + (call.turns.length - liveTurns) + "/" + call.turns.length;
  const delta = previous === undefined ? undefined : score - previous;
  const passed = score >= pass;
  return (
    <main className={s.report} data-role-report lang={htmlLanguage(locale)}>
      <section className={s.summary} data-pass={passed} aria-live="polite">
        <div>
          <p>{mode} · {c.target} {pass}</p>
          <h1>{c.report}</h1>
          {liveTurns > 0 && <p data-call-cost>{voiceCreditsCopy[locale].used} · {liveTurns}</p>}
          {report.coaching && <p data-coaching lang={wordingLang}>{translation?.text ?? report.coaching}</p>}
          {controls}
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
        {criteria.map((row, i) => {
          const { max, points, evidence } = row;
          const { label, advice } = translation?.gap?.criteria[i] ?? row;
          return (
            <li key={i} data-strong={points === max}>
              <div><strong lang={wordingLang}>{label}</strong><b>{points} / {max}</b></div>
              <progress aria-label={label} max={max} value={points} />
              <small>{points === max ? c.strength : c.gap}</small>
              {evidence && <blockquote lang={lang}>{evidence}</blockquote>}
              {points < max && <p lang={wordingLang}>{advice}</p>}
            </li>
          );
        })}
      </ul>
      <section className={s.next}>
        {improved && <div><h2>{c.phrasing}</h2><p lang={wordingLang}>{improved}</p></div>}
        <div><h2>{c.next}</h2><p lang={wordingLang}>{next}</p></div>
      </section>
      <Transcript call={call} lang={lang} questions={translation?.questions} />
      <div className={s.actions}>
        <button className={passed && complete ? s.link : "pill"} onClick={retry}>
          <RotateCcw size={17} aria-hidden /> {t("Try again")}
        </button>
        {passed && complete && <button className="pill" onClick={complete}>
          {t("Finish lesson")} <Check size={19} aria-hidden />
        </button>}
      </div>
    </main>
  );
}

export function LiveRoleplay({
  profile, lesson, step, interview, previousScore, onComplete, onPass, onMistake, onSkip, direct = false, onCallActiveChange,
  onReportLocaleChange,
}: Props) {
  const { locale: practiceLocale } = useLocale();
  const feature = interview ? "interview" : "voice";
  const questions = minimumCredits[feature];
  const limit = callSeconds[feature];
  const earned = interview && interviewEarned(profile);
  const gate = usePaidStart(feature, practiceLocale, earned);
  const { wallet, canStart, low } = gate;
  const path: CallPath = interview
    ? { skill: profile.skill, interview: profile.language, language: practiceLocale }
    : {
        skill: profile.skill === "sales" ? "sales" : "communication",
        language: profile.language as SpokenLanguage, lesson,
      };
  const lang = htmlLanguage(path.language);
  const [previous, setPrevious] = useState(previousScore);
  const {
    audio, call, stage, warning, draft, seconds, volume, mode, pause, pendingText,
    setDraft, advance, startLive, interrupt, listen, stop, play, playbackFinished,
    mute, resume, manual, end,
  } = useRoleplay(path, (score) => {
    window.scrollTo(0, 0);
    if (interview) return;
    if (score >= pass) onPass?.(score);
    else onMistake?.(score);
  }, direct, gate.explain, earned);
  const report = call?.report;
  // The selected report language must never change the call path or a retry.
  const feedback = useFeedbackTranslation(path.language, report?.feedbackTicket, interview ? "interview" : "readiness");
  const { locale, translation, controls } = feedback;
  const t = (phrase: Phrase) => translate(locale, phrase);
  const c = callText[locale];
  const labels = voiceCreditsCopy[locale];
  const copy = interviewLabels[locale];
  const course = skillById(profile.skill, locale)!;
  const title = interview ? copy.title : c[profile.skill === "sales" ? "sales" : "communication"];
  const track = course.name + (profile.skill === "dsa" || profile.skill === "aiml"
    ? " · " + localizedLanguageName(profile.language, locale) : "");
  const inCall = stage === "opening" || (!!call && !report);
  useEffect(() => {
    if (!translation || !onReportLocaleChange) return;
    onReportLocaleChange(locale);
    return () => onReportLocaleChange();
  }, [locale, translation, onReportLocaleChange]);
  useEffect(() => {
    onCallActiveChange?.(inCall);
  }, [inCall, onCallActiveChange]);
  if (call && report && interview) {
    const prior = report.previousScore ?? previous;
    return (
      <main className={s.report} data-interview-report lang={htmlLanguage(locale)}>
        <section className={s.summary} data-pass={report.score >= pass} aria-live="polite">
          <div>
            <p data-call-cost>{track} · {labels.used} · {call.earnedInterview ? 0 : report.liveTurns}</p>
            <h1>{copy.title}</h1>
            {report.coaching && <p data-coaching>{translation?.text ?? report.coaching}</p>}
            {controls}
            {prior !== undefined && <strong>{c.previous} {prior} ({report.score > prior ? "+" : ""}{report.score - prior})</strong>}
          </div>
          <div className={s.score}><strong>{report.score}</strong> / 100</div>
        </section>
        <ul className={s.criteria} data-interview-marks>
          {report.criteria.map(({ points, evidence }, i) => (
            <li key={i} data-strong={points === 100}>
              <small>{labels.question} {i + 1} · {course.milestones[Math.floor(i / 2)]}</small>
              <div><strong>{course.lessons[i][0]}</strong><b>{points} / 100</b></div>
              <progress aria-label={course.lessons[i][0]} max={100} value={points} />
              <blockquote lang={lang}>{evidence}</blockquote>
            </li>
          ))}
        </ul>
        <p className={s.note}>{copy.scoring} {c.note}</p>
        <DisplayLocale locale={locale}>
          <Transcript call={call} lang={lang} questions={translation?.questions} />
        </DisplayLocale>
        <div className={s.actions}>
          <button className={s.link} onClick={onComplete}>{t("Back to my path")}</button>
          <button className="pill" data-interview-retry onClick={() => {
            setPrevious(report.score);
            end();
            window.scrollTo(0, 0);
          }}>
            <RotateCcw size={17} aria-hidden />{copy.retry}
          </button>
        </div>
      </main>
    );
  }
  if (call && report) {
    return (
      <DisplayLocale locale={locale}>
        <Readiness
          feedback={feedback} call={call} report={report} source={path.language} previous={previous}
          complete={onComplete}
          retry={() => {
            window.scrollTo(0, 0);
            setPrevious(report.score);
            // A retry of a paid conversation always returns to the cost screen.
            if (report.liveTurns || call.live) end();
            else void advance();
          }}
        />
      </DisplayLocale>
    );
  }
  const partner = call?.partner ?? (interview ? "Sayan" : practicePartner(lesson));
  const turn = call?.turns.length ?? 0;
  const speaking = stage === "speaking";
  const recording = stage === "listening";
  const handsFree = call?.live && mode !== "manual";
  const muted = mode === "muted";
  const inputBusy = recording || stage === "permission" || stage === "transcribe";
  const waiting = stage === "thinking" || stage === "buffering";
  const expired = warning === "expired";
  const status = stage === "opening" ? t("Loading the conversation…")
    : stage === "buffering" ? t("Preparing voices…")
    : speaking ? t("Speaking")
    : stage === "idle" ? c.autoDetails
    : stage === "ready" && muted ? c.muted
    : recording && handsFree ? pause ? c.pause : c.waiting
    : c[stage as "ready" | "listening" | "transcribe" | "thinking" | "permission"];
  return (
    <main className={s.scene} data-roleplay={path.skill} data-interview={interview} data-stage={stage}
      data-mode={mode} data-pausing={pause}>
      <audio ref={audio} onEnded={playbackFinished} />
      <aside className={s.partner} data-mood={call?.mood}>
        <div className={s.labels}>
          <span>{nativeNames[path.language]}</span>
          {call && <span>{call.live ? t("Live practice") : c.offline}</span>}
        </div>
        <div className={s.face}>
          <HostCharacter name={partner} audio={audio} speaking={speaking} listening={recording} mood={call?.mood} />
        </div>
        <div className={s.badge}>
          <strong>{partner}</strong>
          {call && <span>{c[call.mood]}</span>}
        </div>
        <div className={s.wave} aria-hidden>
          {waiting || stage === "opening" || stage === "transcribe" ? <LoopMark loading width={56} /> : bars.map((height, i) => (
            <i key={i} style={{
              height: recording ? 5 + height * volume : speaking ? height : 5,
              animationDelay: -(i % 7) * 90 + "ms",
            }} />
          ))}
        </div>
        <p role="status">{call ? status : title}</p>
      </aside>
      <div className={s.conversation}>
        <div className={s.topline}>
          <strong>{interview ? track : direct ? call && !call.live ? c.offline : c.handsFree : t("Lesson") + " " + (lesson + 1)}</strong>
          <span>{turn} / {questions}</span>
        </div>
        {!call ? (
          <>
            <h1>{title}</h1>
            {interview && (
              <>
                <p>{copy.brief}</p>
                <ol className={s.rounds}>
                  {course.milestones.map((topic, i) => <li key={topic}><b>{i + 1}</b>{topic}</li>)}
                </ol>
              </>
            )}
            {canStart && !interview && <p>{c.autoDetails}</p>}
            <div className={s.offer}>
              <button className="pill" data-role-live
                disabled={stage === "opening" || (!canStart && !low)}
                aria-disabled={low || undefined} aria-describedby={gate.hintId}
                onClick={() => {
                  if (low) gate.explain();
                  else if (canStart) void startLive();
                }}>
                <Phone size={18} aria-hidden />
                {stage === "opening" ? status : c.start + " · " + (earned ? labels.free : labels.rate)}
              </button>
              <p className={s.note} id={gate.hintId} key={gate.attempt}
                role={gate.warning ? "alert" : undefined}>
                {!wallet && direct ? <Link href="/login">{labels.signIn}</Link>
                  : low ? gate.message
                  : !wallet?.enabled ? labels.offline
                  : earned ? copy.earnedDetail : labels.billing(questions)}
              </p>
              {interview && !earned && (
                <p className={s.note}>{profile.journey?.skipped?.length ? copy.skipped : copy.locked}</p>
              )}
            </div>
            <InlineCreditRequest low={low} admin={gate.admin} wallet={wallet} id={gate.id} requestCredits={gate.requestCredits} />
            <div className={s.actions}>
              {!interview && <button className={s.guided} data-role-guided disabled={stage === "opening"}
                onClick={() => void advance()}>
                {c.offline} · {labels.free}
              </button>}
              {onSkip && <button className={s.link} data-role-skip disabled={stage === "opening"}
                onClick={onSkip}>
                {interview ? t("Back to my path") : labels.skip} <ArrowRight size={16} aria-hidden />
              </button>}
            </div>
            {canStart && <p className={s.note}>{c.autoPrivacy}</p>}
          </>
        ) : (
          <>
            <p lang={lang} className={s.goal}>{interview ? course.milestones[Math.floor((turn - 1) / 2)] : call.goal}</p>
            <div className={s.question} key={turn}>
              <h1 lang={lang} aria-live="polite">{call.turns[turn - 1].prompt}</h1>
              <button className={s.link}
                disabled={(inputBusy && !(handsFree && recording)) || waiting || expired}
                onClick={() => speaking ? manual() : void play(call)}>
                {speaking ? <Square size={15} aria-hidden /> : <Volume2 size={18} aria-hidden />}
                {speaking ? c.stop : c.replay}
              </button>
            </div>
            {handsFree && pendingText && <p className={s.heard} lang={lang}>{pendingText}</p>}
            {!expired && handsFree && (
              <div className={s.callPanel}>
                <div className={s.liveLine}>
                  <span><i aria-hidden />{status}</span>
                  {recording && <time>0:{String(seconds).padStart(2, "0")} / 0:{limit}</time>}
                </div>
                <div className={s.callControls}>
                  <button type="button" aria-pressed={muted} onClick={muted ? resume : mute}
                    disabled={stage === "permission"}>
                    {muted ? <Mic size={19} aria-hidden /> : <MicOff size={19} aria-hidden />}
                    {muted ? c.unmute : c.mute}
                  </button>
                  <button className={s.hangUp} type="button" onClick={end}>
                    <PhoneOff size={19} aria-hidden /> {c.endCall}
                  </button>
                </div>
                <div className={s.actions}>
                  <button className={s.link} disabled={waiting || stage === "transcribe"} onClick={manual}>
                    <Mic size={16} aria-hidden />{c.manual}
                  </button>
                  <button className={s.link} disabled={waiting || stage === "transcribe"}
                    onClick={() => { manual(); setDraft(""); }}>
                    <Keyboard size={17} aria-hidden />{c.type}
                  </button>
                </div>
              </div>
            )}
            {!expired && !handsFree && (draft !== undefined ? (
              <div className={s.edit}>
                <label htmlFor="live-reply">{c.confirm}</label>
                <textarea
                  lang={lang} value={draft} id="live-reply" maxLength={answerLength[feature]} rows={interview ? 5 : 3}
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
                      onClick={() => recording ? void stop() : void listen()}>
                      {recording ? <Square size={17} fill="currentColor" aria-hidden /> : <Mic size={20} aria-hidden />}
                      {recording ? c.stop : inputBusy ? status : c.talk}
                    </button>
                  )}
                  {inputBusy ? (
                    <button className={s.link} onClick={interrupt}>{c.cancel}</button>
                  ) : (call.live || wallet) && (
                    <button className={s.link} disabled={waiting} onClick={() => { interrupt(); setDraft(""); }}>
                      <Keyboard size={19} aria-hidden />{c.type}
                    </button>
                  )}
                </div>
                {recording && <p className={s.note}>0:{String(seconds).padStart(2, "0")} / 0:{limit}</p>}
                {!interview && !inputBusy && (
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
            {!handsFree && (
              <div className={s.actions}>
                {call.live && !expired && draft === undefined && (
                  <button className={s.link} disabled={stage !== "ready"} onClick={resume}>
                    <Phone size={16} aria-hidden /> {c.resume}
                  </button>
                )}
                <button className={s.endLink} onClick={end}>
                  <PhoneOff size={16} aria-hidden />{c.endCall}
                </button>
              </div>
            )}
            <Transcript call={call} lang={lang} />
          </>
        )}
        {warning && <p role="alert" className={s.warning}>
          {warning === "connection" ? t("Please try again.") : interview && warning === "confirmLimit" ? copy.limit : c[warning]}
        </p>}
        <SupportButton variant="issue" category="voice" language={path.language} allowGuest={direct}
          visible={!!warning && warning !== "confirmLimit" && stage !== "listening" && stage !== "permission"}
          context={{
            ...(direct ? { context: "direct" } : interview ? { interview: true } : { lesson, step }),
            errorCode: warning === "micError" ? "microphone" : warning === "audioError" ? "voice_audio"
              : call ? "voice_connection" : "voice_start",
          }} />
        {call && (expired || warning === "connection") && (
          <button className={s.link} onClick={end}>
            <RotateCcw size={18} aria-hidden />{c.again}
          </button>
        )}
      </div>
    </main>
  );
}
