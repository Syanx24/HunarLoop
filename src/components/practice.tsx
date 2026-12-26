"use client";

import styles from "./demo.module.css";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { MotionConfig, motion } from "motion/react";
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  CircleHelp,
  Clock3,
  Languages,
  LoaderCircle,
  Mic,
  PhoneIncoming,
  RotateCcw,
  Ticket,
  X,
} from "lucide-react";
import { htmlLanguage, nativeNames } from "@/lib/languages";
import { demoCopy } from "@/lib/demo-copy";
import { LanguagePicker, useLocale } from "./locale";
import { Button } from "./ui/button";
import { isLive } from "@/lib/client";
import {
  examples,
  question,
  ticketCopy,
  type Language,
  type Outcome,
} from "@/lib/scenario";
import { Recorder } from "./recorder";
import { Player } from "./player";
import { Brand } from "./brand";
import { ResultCompanion } from "./companion";
import { LessonIntro } from "./lesson-intro";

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
  const { t, locale } = useLocale();
  const d = demoCopy(locale);
  const [language, setLanguage] = useState<Language>(onComplete ? "en" : locale);
  const [live, setLive] = useState<boolean | null>(null);
  const [samples, setSamples] = useState(false);
  const [answer, setAnswer] = useState<Result | null>(null);
  const [speaking, setSpeaking] = useState(true);
  const [help, setHelp] = useState<"help" | "setup">("help");
  const [checking, setChecking] = useState(false);
  const [notice, setNotice] = useState(false);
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
  function show(kind: "help" | "setup") {
    setNotice(false);
    setHelp(kind);
    modal.current?.showModal();
  }
  async function recheck() {
    setChecking(true);
    const available = await isLive();
    setChecking(false);
    setLive(available);
    if (available) {
      setSamples(false);
      setSpeaking(true);
      setAnswer(null);
      modal.current?.close();
    } else setNotice(true);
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
    setAnswer(null);
    setSpeaking(true);
  }

  const sampleMode = samples || live === false;
  const lang = htmlLanguage(language);
  const speechId = answer ? answer.speechId : "prompt";

  return (
    <MotionConfig reducedMotion="user">
      <header>
        <div className={"site-bar wrap " + styles.top}>
          {onBack ? (
            <button className="nav-link" onClick={onBack}>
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
            <Button onClick={() => show("help")} aria-label={d("How it works")}>
              <CircleHelp size={19} />
              <span className="wide">{d("How it works")}</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="lesson-main">
        <LessonIntro
          skill="communication"
          title={d("The 6:01 callback")}
          prompt={
            language === "en"
              ? "You’re the support agent. Help Parthi understand when to expect her refund."
              : language === "hinglish"
                ? "आप support agent हैं। Parthi को बताइए कि refund कब तक आ सकता है।"
                : ticketCopy[language].intro
          }
        />

        <div className="scene">
          <section className="caller" aria-label={d("Customer call")}>
            <div className="art">
              <Image
                src="/phone.svg"
                alt={d("A ringing telephone")}
                width={600}
                height={450}
                preload
                sizes="(max-width: 800px) 100vw, 460px"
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
                {live && speechId && speaking && (
                  <Player
                    key={language + speechId}
                    id={speechId}
                    language={language}
                    automatic={!!answer}
                  />
                )}
              </div>
              <motion.p
                className="quote"
                key={answer?.reply || language}
                lang={lang}
                initial={false}
                animate={{ opacity: 1 }}
              >
                “{answer?.reply ?? question[language]}”
              </motion.p>
            </div>
          </section>

          <section className="station" aria-label={t("Response")}>
            <TicketDetails language={language} after={!!answer} />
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
                <p lang={lang}>{answer.feedback}</p>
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
                <LoaderCircle className="animate-spin" size={22} />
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
                <Button
                  className="live-link"
                  onClick={() => {
                    if (!live) show("setup");
                    else {
                      setSamples(false);
                      setSpeaking(true);
                    }
                  }}
                >
                  <Mic size={17} />
                  {live ? d("Back to voice") : d("Enable live voice")}
                </Button>
              </div>
            ) : (
              <Recorder
                key={language}
                language={language}
                onAnswer={(text, value) => finish({ ...value, text })}
                onActive={() => setSpeaking(false)}
                onExamples={() => {
                  setSamples(true);
                  setSpeaking(false);
                }}
              />
            )}
          </section>
        </div>
        <p className="footnote">
          {live === null ? "" : sampleMode ? d("Sample practice uses written replies. No microphone needed.") : d("Live audio and replies go to Sarvam and use API credits. Use fictional details. HunarLoop does not save recordings.")}
        </p>
      </main>
      <dialog
        ref={modal}
        aria-labelledby="guide-title"
        onClick={(e) => {
          if (e.target === modal.current) modal.current.close();
        }}
      >
        <div className="dialog-inner">
          <div className="flex justify-between items-center gap-3">
            <h2 id="guide-title">
              {help === "help" ? d("How it works") : d("Enable live voice")}
            </h2>
            <Button
              variant="icon"
              aria-label={d("Close")}
              onClick={() => modal.current?.close()}
            >
              <X />
            </Button>
          </div>
          {help === "help" ? (
            <>
              <ol>
                <li>{d("Read the ticket and answer Parthi’s question.")}</li>
                <li>{d("Pick a sample, speak or type. Check your words before sending.")}</li>
                <li>{d("At 6:01 PM, hear what Parthi understood and try again.")}</li>
              </ol>
              <p>{d("Live audio and replies go to Sarvam and use API credits. Use fictional details. HunarLoop does not save recordings.")}</p>
              <Button variant="filled" onClick={() => modal.current?.close()}>
                {d("Got it")}
              </Button>
            </>
          ) : (
            <>
              <p>{d("Save SARVAM_API_KEY in the project’s private .env.local file and restart the server.")}</p>
              <p>{d("Live audio and replies go to Sarvam and use API credits. Use fictional details. HunarLoop does not save recordings.")}</p>
              {notice && <p role="status">{d("No key detected yet. Save the file and restart the local server, then check again.")}</p>}
              <Button variant="filled" onClick={recheck} disabled={checking}>
                {checking ? d("Checking…") : d("Check connection settings")}
              </Button>
            </>
          )}
        </div>
      </dialog>
    </MotionConfig>
  );
}
