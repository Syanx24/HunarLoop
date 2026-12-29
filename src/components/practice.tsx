"use client";

import styles from "./demo.module.css";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { MotionConfig, motion } from "motion/react";
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  CircleHelp,
  Clock3,
  Languages,
  Mic,
  PhoneIncoming,
  RotateCcw,
  Ticket,
  X,
} from "lucide-react";
import { InlineCreditRequest } from "./credit-wallet";
import { LoopMark } from "./loop-mark";
import { htmlLanguage, nativeNames } from "@/lib/languages";
import { demoCopy } from "@/lib/demo-copy";
import { translate, type Phrase } from "@/lib/interface-copy";
import { DisplayLocale, LanguagePicker, useLocale } from "./locale";
import { Button } from "./ui/button";
import { api, isLive } from "@/lib/client";
import { refreshCredits, usePaidStart } from "./use-credits";
import {
  examples,
  question,
  ticketCopy,
  type Language,
  type Outcome,
} from "@/lib/scenario";
import { Recorder } from "./recorder";
import { Player } from "./player";
import { HostCharacter } from "./host-character";
import { Brand } from "./brand";
import { ResultCompanion } from "./companion";
import { LessonIntro } from "./lesson-intro";
import { useFeedbackTranslation } from "./feedback-text";

type Result = Outcome & { text: string };
const label = {
  accurate: "Clear expectations",
  promise: "An unconfirmed promise",
  unclear: "Clarify the timing",
} as const;

function TicketDetails({
  language,
  after,
}: {
  language: Language;
  after: boolean;
}) {
  const d = demoCopy(useLocale().locale);
  return (
    <div className="ticket">
      <div className="ticket-top">
        <span>
          <Ticket size={19} strokeWidth={1.8} />
          {d("Ticket")} R42
        </span>
        <span className="pending">{d("Refund pending")}</span>
      </div>
      <p lang={htmlLanguage(language)}>
        {language !== "en" && language !== "hinglish" ? (
          after ? ticketCopy[language].after : ticketCopy[language].before
        ) : after ? (
          language === "en" ? (
            "6:00 PM · SMS delivered. The ₹1,499 refund is still processing."
          ) : (
            "शाम 6 बजे SMS भेजा गया। ₹1,499 का refund अभी भी processing में है।"
          )
        ) : language === "en" ? (
          <>
            Parthi will get an <strong>SMS update by 6 PM.</strong> The bank
            hasn’t confirmed when the refund will arrive.
          </>
        ) : (
          <>
            शाम <strong>6 बजे तक SMS</strong> पर update मिलेगा। बैंक ने refund का समय
            अभी confirm नहीं किया है।
          </>
        )}
      </p>
    </div>
  );
}

export function Practice({
  onBack,
  onPass,
  onComplete,
}: { onBack?: () => void; onPass?: () => void; onComplete?: () => void } = {}) {
  const { locale } = useLocale();
  const [language, setLanguage] = useState<Language>(onComplete ? "en" : locale);
  const [live, setLive] = useState<boolean | null>(null);
  const [samples, setSamples] = useState(false);
  const [answer, setAnswer] = useState<Result | null>(null);
  const feedback = useFeedbackTranslation(language, answer?.feedbackTicket);
  const d = demoCopy(feedback.locale);
  const t = (phrase: Phrase) => translate(feedback.locale, phrase);
  const contentLanguage = feedback.translation ? feedback.locale : language;
  const displayLang = htmlLanguage(feedback.locale);
  const [speaking, setSpeaking] = useState(true);
  const [playing, setPlaying] = useState(false);
  const customerAudio = useRef<HTMLAudioElement>(null);
  const gate = usePaidStart("evaluation", locale);
  const { wallet, low } = gate;
  const [evaluationId, setEvaluationId] = useState<string | null>(null);
  const modal = useRef<HTMLDialogElement>(null);
  const responseHeading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    let disposed = false;
    void isLive().then((value) => {
      if (!disposed) setLive(value);
    });
    return () => {
      disposed = true;
    };
  }, []);
  function leaveEvaluation() {
    if (evaluationId && !answer) {
      void api({ kind: "cancel", language }, AbortSignal.timeout(5000), evaluationId)
        .catch(() => {}).finally(() => refreshCredits());
    }
    setEvaluationId(null);
    setSpeaking(false);
  }

  function finish(result: Result) {
    if (result.verdict === "accurate") onPass?.();
    setAnswer(result);
    setSpeaking(true);
    requestAnimationFrame(() =>
      responseHeading.current?.focus({ preventScroll: true }),
    );
  }
  function reset() {
    leaveEvaluation();
    setAnswer(null);
    setSpeaking(true);
  }

  const sampleMode = !evaluationId && (samples || !wallet);
  const canStart = live && gate.canStart;
  const lang = htmlLanguage(language);
  const speechId = answer ? answer.speechId : "prompt";

  return (
    <MotionConfig reducedMotion="user">
      <header lang={displayLang}>
        <div className={"site-bar wrap " + styles.top}>
          {onBack ? (
            <button className="nav-link back-link" onClick={onBack}>
              <ArrowLeft size={17} aria-hidden />
              {t("My path")}
            </button>
          ) : (
            <Brand />
          )}
          <div className={"tools " + styles.tools}>
            {!onComplete && <LanguagePicker />}
            {!onComplete && (
              <label className="language">
                <Languages size={18} aria-hidden />
                <select
                  aria-label={d("Practice language")}
                  value={language}
                  onChange={(e) => {
                    reset();
                    setLanguage(e.target.value as Language);
                  }}
                >
                  {Object.entries(nativeNames).map(([code, name]) => (
                    <option value={code} key={code} lang={htmlLanguage(code)}>{name}</option>
                  ))}
                </select>
                <ChevronDown size={15} aria-hidden />
              </label>
            )}
            <Button onClick={() => modal.current?.showModal()} aria-label={d("How it works")}>
              <CircleHelp size={19} />
              <span className="wide">{d("How it works")}</span>
            </Button>
          </div>
        </div>
      </header>

      <DisplayLocale locale={feedback.locale}>
      <main className="lesson-main" lang={displayLang}>
        <LessonIntro
          skill="communication"
          title={d("The 6:01 callback")}
          prompt={
            contentLanguage === "en"
              ? "You’re the support agent. Help Parthi understand when to expect her refund."
              : contentLanguage === "hinglish"
                ? "आप support agent हैं। Parthi को बताइए कि refund कब तक आ सकता है।"
                : ticketCopy[contentLanguage].intro
          }
        />

        <div className="scene">
          <section className="caller" aria-label={d("Customer call")}>
            <div className={"art " + styles.callback}>
              <HostCharacter name="Parthi" audio={customerAudio} speaking={playing}
                mood={answer?.verdict === "promise" ? "skeptical" : "neutral"} />
              <Image
                src="/phone.svg"
                alt={d("A ringing telephone")}
                width={600}
                height={450}
                preload
                sizes="76px"
              />
              <span className="time" key={answer ? "late" : "early"}>
                <Clock3 size={16} />
                {answer ? "6:01 PM" : "5:40 PM"}
              </span>
            </div>
            <div className="caller-body">
              <div className="speaker">
                <span>
                  <PhoneIncoming size={17} />
                  {answer ? d("Parthi calls back") : "Parthi"}
                  <span className="customer-tag">
                    {answer ? "" : d("Customer")}
                  </span>
                </span>
                {evaluationId && speechId && speaking && (
                  <Player
                    evaluationId={evaluationId}
                    key={language + speechId}
                    id={speechId}
                    language={language}
                    automatic={!!answer}
                    audio={customerAudio}
                    onPlayingChange={setPlaying}
                  />
                )}
              </div>
              <motion.p
                className="quote"
                key={answer?.reply || language}
                lang={feedback.translation?.reply ? displayLang : lang}
                initial={false}
                animate={{ opacity: 1 }}
              >
                “{feedback.translation?.reply ?? answer?.reply ?? question[language]}”
              </motion.p>
            </div>
          </section>

          <section className="station" aria-label={t("Response")}>
            <TicketDetails language={contentLanguage} after={!!answer} />
            {answer ? (
              <motion.div
                key="result"
                className="feedback"
                data-pass={answer.verdict === "accurate"}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
              >
                <p className="step-label">
                  {answer.speechId ? d("Your reply") : d("Sample reply")}
                </p>
                <p lang={lang} className="said">
                  “{answer.text}”
                </p>
                <h2 ref={responseHeading} tabIndex={-1}>
                  <ResultCompanion passed={answer.verdict === "accurate"} />
                  {d(label[answer.verdict])}
                </h2>
                <p lang={htmlLanguage(contentLanguage)}>{feedback.translation?.text ?? answer.feedback}</p>
                {feedback.controls}
                {onComplete && answer.verdict === "accurate" ? (
                  <Button variant="filled" onClick={onComplete}>
                    {t("Back to my path")} <ArrowRight size={18} />
                  </Button>
                ) : (
                  <Button variant="filled" onClick={reset}>
                    <RotateCcw size={17} />
                    {t("Try again")}
                  </Button>
                )}
              </motion.div>
            ) : live === null ? (
              <p className="loading">
                <LoopMark loading width={42} />
                {d("Preparing your call…")}
              </p>
            ) : sampleMode ? (
              <div className="samples">
                <div className="sample-head">
                  <h2>{d("What would you say?")}</h2>
                  <span className="step-label">{d("Samples")}</span>
                </div>
                {examples[language].map((item) => (
                  <button
                    key={item.text}
                    className="example"
                    onClick={() => finish(item)}
                  >
                    <span lang={lang}>{item.text}</span>
                    <ArrowRight size={18} />
                  </button>
                ))}
                {wallet ? (
                  <Button className="live-link" onClick={() => setSamples(false)}>
                    <Mic size={17} />
                    {d("Back to voice")}
                  </Button>
                ) : (
                  <Link className={styles.signIn} href="/login">
                    {d("Sign in for AI feedback")} · 1 LoopCredit
                  </Link>
                )}
              </div>
            ) : !evaluationId ? (
              <div className={styles.start}>
                <h2>{d("What would you say?")}</h2>
                <p id={gate.hintId} key={gate.attempt} role={gate.warning ? "alert" : undefined}>
                  {low ? gate.message : canStart ? d("Speak or type one reply for AI feedback.")
                    : d("AI feedback is unavailable. Try the free samples.")}
                </p>
                {!low && <span>{gate.balance} LoopCredits</span>}
                <Button
                  variant="filled"
                  disabled={gate.checking || (!canStart && !low)}
                  aria-disabled={low || undefined} aria-describedby={gate.hintId}
                  aria-busy={gate.checking || undefined}
                  onClick={async event => {
                    if (low) return gate.explain();
                    const button = event.currentTarget;
                    if (!canStart || !await gate.verifyFeedback() || !button.isConnected) return;
                    setEvaluationId(crypto.randomUUID());
                    setSpeaking(true);
                  }}
                >
                  <Mic size={17} /> {d("Start")} · 1 LoopCredit
                </Button>
                <InlineCreditRequest low={low} admin={gate.admin} wallet={wallet} id={gate.id} requestCredits={gate.requestCredits} />
                <Button onClick={() => setSamples(true)}>
                  {d("Skip to free samples")} <ArrowRight size={17} />
                </Button>
              </div>
            ) : (
              <Recorder
                key={evaluationId}
                evaluationId={evaluationId}
                language={language}
                onAnswer={(text, value) => finish({ ...value, text })}
                onActive={() => setSpeaking(false)}
                onExamples={() => {
                  leaveEvaluation();
                  setSamples(true);
                }}
              />
            )}
          </section>
        </div>
        <p className="footnote">
          {live === null ? "" : sampleMode ? d("Sample practice uses written replies. No microphone needed.") : d("Live audio and replies go to Sarvam and use API credits. Use fictional details. HunarLoop does not save recordings.")}
        </p>
      </main>
      </DisplayLocale>
      <dialog
        ref={modal}
        lang={displayLang}
        aria-labelledby="guide-title"
        onClick={(e) => {
          if (e.target === modal.current) modal.current.close();
        }}
      >
        <div className="dialog-inner">
          <div className="flex justify-between items-center gap-3">
            <h2 id="guide-title">
              {d("How it works")}
            </h2>
            <Button
              variant="icon"
              aria-label={d("Close")}
              onClick={() => modal.current?.close()}
            >
              <X />
            </Button>
          </div>
          <ol>
            <li>{d("Read the ticket and answer Parthi’s question.")}</li>
            <li>{d("Pick a sample, speak or type. Check your words before sending.")}</li>
            <li>{d("At 6:01 PM, hear what Parthi understood and try again.")}</li>
          </ol>
          <p>{d("Live audio and replies go to Sarvam and use API credits. Use fictional details. HunarLoop does not save recordings.")}</p>
          <Button variant="filled" onClick={() => modal.current?.close()}>
            {d("Got it")}
          </Button>
        </div>
      </dialog>
    </MotionConfig>
  );
}
