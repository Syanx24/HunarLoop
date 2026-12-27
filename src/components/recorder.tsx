"use client";

import {
  Mic,
  Square,
  Keyboard,
  Send,
  RotateCcw,
} from "lucide-react";
import { LoopMark } from "./loop-mark";
import { useEffect, useRef, useState } from "react";
import { startCapture, type Capture } from "@/lib/capture";
import { api } from "@/lib/client";
import type { Language, Outcome } from "@/lib/scenario";
import { demoCopy } from "@/lib/demo-copy";
import { htmlLanguage } from "@/lib/languages";
import { useLocale } from "./locale";
import { refreshCredits } from "./use-credits";
import { SupportButton } from "./support";
import { Button } from "./ui/button";

const bars = [
  4, 7, 12, 6, 15, 22, 10, 20, 29, 18, 9, 24, 38, 23, 12, 28, 20, 8, 15, 7,
];
type Stage =
  "idle" | "permission" | "recording" | "transcribing" | "edit" | "sending";

export function Recorder({
  evaluationId,
  language,
  onAnswer,
  onActive,
  onExamples,
}: {
  evaluationId: string;
  language: Language;
  onAnswer: (text: string, outcome: Outcome) => void;
  onActive: () => void;
  onExamples: () => void;
}) {
  const { locale } = useLocale();
  const d = demoCopy(locale);
  const [stage, setStage] = useState<Stage>("idle");
  const [elapsed, setElapsed] = useState(0);
  const [level, setLevel] = useState(0);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [voice, setVoice] = useState(false);
  const capture = useRef<Capture | null>(null);
  const running = useRef<AbortController | null>(null);

  function cancel() {
    running.current?.abort();
    running.current = null;
    capture.current?.cancel();
    capture.current = null;
  }
  useEffect(() => cancel, []);
  useEffect(() => {
    if (stage !== "recording") return;
    const since = performance.now();
    const tick = window.setInterval(() => {
      setElapsed(Math.min(20, Math.floor((performance.now() - since) / 1000)));
      setLevel(capture.current?.level() ?? 0);
    }, 90);
    return () => clearInterval(tick);
  }, [stage]);

  function reset() {
    cancel();
    setStage("idle");
    setLevel(0);
    setElapsed(0);
    setError("");
    setVoice(false);
  }
  function fail(err: unknown) {
    reset();
    setError(
      err instanceof Error && !["TypeError", "TimeoutError"].includes(err.name)
        ? err.message
        : "Connection interrupted. Check your connection and retry.",
    );
  }
  async function stop() {
    const current = capture.current;
    const ctl = running.current;
    if (!current || !ctl) return;
    capture.current = null;
    setStage("transcribing");
    try {
      const file = await current.stop();
      if (ctl.signal.aborted) return;
      const form = new FormData();
      form.set("language", language);
      form.set("file", file, "answer.wav");
      const response = await api(form, ctl.signal, evaluationId).finally(() => refreshCredits());
      const data = await response.json();
      if (ctl.signal.aborted) return;
      setText(data.text);
      setVoice(true);
      setStage("edit");
    } catch (err) {
      if (!ctl.signal.aborted) fail(err);
    }
  }
  async function record() {
    reset();
    onActive();
    const ctl = new AbortController();
    running.current = ctl;
    setStage("permission");
    try {
      const mic = await startCapture(
        () => void stop(),
        (e) => {
          if (!ctl.signal.aborted) fail(e);
        },
      );
      if (ctl.signal.aborted) {
        mic.cancel();
        return;
      }
      capture.current = mic;
      setStage("recording");
    } catch (err) {
      if (!ctl.signal.aborted) fail(err);
    }
  }
  async function submit() {
    if (!text.trim() || stage === "sending") return;
    cancel();
    onActive();
    setError("");
    const ctl = new AbortController();
    running.current = ctl;
    setStage("sending");
    try {
      const res = await api(
        { kind: "answer", language, text: text.trim() },
        ctl.signal,
        evaluationId,
      ).finally(() => refreshCredits());
      const data: Outcome = await res.json();
      if (!ctl.signal.aborted) onAnswer(text.trim(), data);
    } catch (err) {
      if (!ctl.signal.aborted) {
        fail(err);
        setStage("edit");
      }
    }
  }

  const recording = stage === "recording";
  const waiting = stage === "transcribing" || stage === "permission";
  const sending = stage === "sending";
  const wave = (
    <div className="wave" aria-hidden>
      {bars.map((h, i) => (
        <span
          key={i}
          style={{ height: recording ? 4 + h * (0.1 + level * 1.8) : h }}
        />
      ))}
    </div>
  );

  return (
    <div className="recorder">
      {stage === "edit" || sending ? (
        <>
          <label htmlFor="answer">
            {voice ? d("Check your transcript") : d("Your reply")}
          </label>
          <textarea
            id="answer"
            lang={htmlLanguage(language)}
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={4}
            maxLength={1000}
            disabled={sending}
            placeholder={
              language === "en"
                ? "What would you say to Parthi?"
                : demoCopy(language)("What would you say?")
            }
          />
          <div className="flex flex-wrap justify-between items-center gap-2">
            <Button disabled={sending} onClick={voice || error ? onExamples : reset}>
              <RotateCcw size={16} />
              {voice || error ? d("Sample replies") : d("Back to mic")}
            </Button>
            <Button
              variant="filled"
              disabled={!text.trim() || sending}
              onClick={submit}
            >
              {sending ? (
                <LoopMark loading width={22} />
              ) : (
                <Send size={17} />
              )}
              {sending ? d("Sending…") : d("Send reply")}
            </Button>
          </div>
        </>
      ) : (
        <>
          <div className="meter">
            {wave}
            <Button
              aria-label={recording ? d("Stop recording") : d("Start recording")}
              variant="icon"
              className={recording ? "mic recording" : "mic"}
              disabled={waiting}
              onClick={recording ? stop : record}
            >
              {waiting ? (
                <LoopMark loading width={38} />
              ) : recording ? (
                <Square fill="currentColor" />
              ) : (
                <Mic />
              )}
            </Button>
            {wave}
          </div>
          <p className="mic-label" aria-live="polite">
            {recording
              ? d("Tap to stop")
              : stage === "permission"
                ? d("Waiting for microphone…")
                : stage === "transcribing"
                  ? d("Transcribing…")
                  : d("Tap to speak")}
          </p>
          <p className="mic-note">
            {recording
              ? "0:" + String(elapsed).padStart(2, "0") + " / 0:20"
              : d("Up to 20 seconds")}
          </p>
          {recording || waiting ? (
            <Button onClick={stage === "transcribing" ? onExamples : reset}>{d("Cancel")}</Button>
          ) : (
            <div className="alternatives">
              <Button
                onClick={() => {
                  onActive();
                  setStage("edit");
                  setError("");
                }}
              >
                <Keyboard size={18} />
                {d("Type instead")}
              </Button>
              <Button onClick={onExamples}>{d("Sample replies")}</Button>
            </div>
          )}
        </>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
          <SupportButton variant="issue" category="voice" allowGuest language={language}
            context={{ context: "direct", errorCode: "feedback" }} />
        </p>
      )}
    </div>
  );
}
