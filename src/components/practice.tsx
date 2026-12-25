"use client";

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
import { Button } from "./ui/button";
import { isLive } from "@/lib/client";
import {
  examples,
  question,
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
};

function TicketDetails({
  language,
  after,
}: {
  language: Language;
  after: boolean;
}) {
  return (
    <div className="ticket">
      <div className="ticket-top">
        <span>
          <Ticket size={19} strokeWidth={1.8} />
          Ticket R42
        </span>
        <span className="pending">Refund pending</span>
      </div>
      <p lang={language === "en" ? "en" : "hi"}>
        {after ? (
          language === "en" ? (
            "6:00 PM · SMS delivered. The ₹1,499 refund is still processing."
          ) : (
            "शाम 6 बजे SMS भेजा गया। ₹1,499 का refund अभी भी processing में है।"
          )
        ) : language === "en" ? (
          <>
            Meera will get an <strong>SMS update by 6 PM.</strong> The bank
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
  const [language, setLanguage] = useState<Language>("en");
  const [live, setLive] = useState<boolean | null>(null);
  const [samples, setSamples] = useState(false);
  const [answer, setAnswer] = useState<Result | null>(null);
  const [speaking, setSpeaking] = useState(true);
  const [help, setHelp] = useState<"help" | "setup">("help");
  const [checking, setChecking] = useState(false);
  const [notice, setNotice] = useState("");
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
    setNotice("");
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
    } else
      setNotice(
        "No key detected yet. Save the file and restart the local server, then check again.",
      );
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
  const lang = language === "en" ? "en" : "hi";
  const speechId = answer ? answer.speechId : "prompt";

  return (
    <MotionConfig reducedMotion="user">
      <header>
        <div className="site-bar wrap">
          {onBack ? (
            <button className="nav-link" onClick={onBack}>
              <ArrowLeft size={17} aria-hidden />
              My path
            </button>
          ) : (
            <Brand />
          )}
          <div className="tools">
            {!onComplete && (
              <label className="language">
                <Languages size={18} aria-hidden />
                <select
                  aria-label="Practice language"
                  value={language}
                  onChange={(e) => {
                    reset();
                    setLanguage(e.target.value as Language);
                  }}
                >
                  <option value="en">English</option>
                  <option value="hinglish">Hinglish</option>
                </select>
                <ChevronDown size={15} aria-hidden />
              </label>
            )}
            <Button onClick={() => show("help")} aria-label="How it works">
              <CircleHelp size={19} />
              <span className="wide">How it works</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="lesson-main">
        <LessonIntro
          skill="communication"
          title="The 6:01 callback"
          prompt={
            language === "en"
              ? "You’re the support agent. Help Meera understand when to expect her refund."
              : "आप support agent हैं। Meera को बताइए कि refund कब तक आ सकता है।"
          }
        />

        <div className="scene">
          <section className="caller" aria-label="Customer call">
            <div className="art">
              <Image
                src="/phone.svg"
                alt="A ringing telephone"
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
                  {answer ? "Meera calls back" : "Meera"}
                  <span className="customer-tag">
                    {answer ? "" : "Customer"}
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

          <section className="station" aria-label="Response">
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
                  {answer.speechId ? "Your reply" : "Sample reply"}
                </p>
                <p lang={lang} className="said">
                  “{answer.text}”
                </p>
                <h2 ref={responseHeading} tabIndex={-1}>
                  <ResultCompanion passed={answer.verdict === "accurate"} />
                  {label[answer.verdict]}
                </h2>
                <p lang={lang}>{answer.feedback}</p>
                {onComplete && answer.verdict === "accurate" ? (
                  <Button variant="filled" onClick={onComplete}>
                    Back to my path <ArrowRight size={18} />
                  </Button>
                ) : (
                  <Button variant="filled" onClick={reset}>
                    <RotateCcw size={17} />
                    Try again
                  </Button>
                )}
              </motion.div>
            ) : live === null ? (
              <p className="loading">
                <LoaderCircle className="animate-spin" size={22} />
                Preparing your call…
              </p>
            ) : sampleMode ? (
              <div className="samples">
                <div className="sample-head">
                  <h2>What would you say?</h2>
                  <span className="step-label">Samples</span>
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
                  {live ? "Back to voice" : "Enable live voice"}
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
          {live && !sampleMode
            ? "Live practice uses Sarvam AI. Your audio is sent for transcription and isn’t saved by HunarLoop."
            : live === null
              ? ""
              : "Sample practice uses written replies. No microphone needed."}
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
              {help === "help" ? "How it works" : "Enable live voice"}
            </h2>
            <Button
              variant="icon"
              aria-label="Close"
              onClick={() => modal.current?.close()}
            >
              <X />
            </Button>
          </div>
          {help === "help" ? (
            <>
              <ol>
                <li>
                  Read the ticket and listen to Meera’s question. You’re
                  handling a fictional customer call.
                </li>
                <li>
                  Choose a sample or use live mode to record or type your own
                  reply. You can edit a transcript before sending it.
                </li>
                <li>
                  At 6:01 PM, Meera calls back. See how she understood your
                  promise, then retry the same moment.
                </li>
              </ol>
              <p>
                {!onComplete && "Changing language starts a new call. "}Live
                audio and replies go to Sarvam for processing. Use only
                fictional details.
              </p>
              <Button variant="filled" onClick={() => modal.current?.close()}>
                Got it
              </Button>
            </>
          ) : (
            <>
              <p>
                Open <code>.env.local</code> in the project root. Paste your
                Sarvam key after the equals sign, then save. Use{" "}
                <code>.env.example</code>
                as the template if needed. Keep the file private.
              </p>
              <p>
                Live practice sends the recording and your confirmed reply to
                Sarvam. It uses your API credits.
              </p>
              {notice && <p role="status">{notice}</p>}
              <Button variant="filled" onClick={recheck} disabled={checking}>
                {checking ? "Checking…" : "Check connection settings"}
              </Button>
            </>
          )}
        </div>
      </dialog>
    </MotionConfig>
  );
}
