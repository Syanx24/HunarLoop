"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Mic, Square, X } from "lucide-react";
import { startCapture, type Capture } from "@/lib/capture";
import { nativeNames, htmlLanguage } from "@/lib/languages";
import type { SpokenLanguage } from "@/lib/profile";
import { supportCopy } from "@/lib/support-copy";
import { dictationCopy } from "@/lib/support-dictation-copy";
import { useLocale } from "./locale";
import s from "./support.module.css";

const seconds = 30;
type Props = {
  disabled: boolean;
  overflow: boolean;
  onBusy: (busy: boolean) => void;
  onText: (text: string) => void;
};
type Session = { controller: AbortController; mic?: Capture; stopping?: boolean };

function release(session: Session) {
  session.controller.abort();
  session.mic?.cancel();
}

export default function SupportDictation({ disabled, overflow, onBusy, onText }: Props) {
  const { locale, t } = useLocale();
  const c = dictationCopy[locale];
  const support = supportCopy[locale];
  const notice = useId();
  const active = useRef<Session | null>(null);
  const [language, setLanguage] = useState(locale);
  const [phase, setPhase] = useState<"idle" | "opening" | "recording" | "converting">("idle");
  const [remaining, setRemaining] = useState(seconds);
  const [message, setMessage] = useState("");
  const busy = phase !== "idle";

  function done(session: Session, status: string) {
    if (active.current !== session) return;
    active.current = null;
    release(session);
    setMessage(status);
    setPhase("idle");
    onBusy(false);
  }

  // Close the mic synchronously when a dialog is dismissed, even if permission
  // or a conversion is still pending. The parent can stay mounted on a refresh.
  useLayoutEffect(() => {
    const leave = () => {
      if (active.current) {
        release(active.current);
        active.current = null;
        onBusy(false);
        setPhase("idle");
      }
    };
    const hide = () => { if (document.hidden) leave(); };
    window.addEventListener("pagehide", leave);
    document.addEventListener("visibilitychange", hide);
    return () => {
      window.removeEventListener("pagehide", leave);
      document.removeEventListener("visibilitychange", hide);
      if (active.current) {
        release(active.current);
        active.current = null;
        onBusy(false);
      }
    };
  }, [onBusy]);

  useEffect(() => {
    if (phase !== "recording") return;
    const timer = window.setInterval(() => setRemaining(value => Math.max(0, value - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [phase]);

  async function convert(session: Session) {
    if (active.current !== session || !session.mic || session.stopping) return;
    session.stopping = true;
    setPhase("converting");
    const { signal } = session.controller;
    const timeout = window.setTimeout(() => done(session, c.unavailable), 35000);
    try {
      const clip = await session.mic.stop();
      if (signal.aborted) return;
      const response = await fetch("/api/account/support/dictate?locale=" + language, {
        method: "POST", headers: { "Content-Type": "audio/wav" }, body: clip,
        credentials: "same-origin", cache: "no-store", redirect: "error", signal,
      });
      if (!response.ok) {
        const error = response.status === 401 ? support.signedOut
          : response.status === 429 ? support.limit
          : response.status === 422 ? c.empty : c.unavailable;
        return done(session, error);
      }
      const result = await response.json();
      if (signal.aborted) return;
      const text = typeof result?.text === "string" && result.text.trim();
      if (!text) return done(session, c.empty);
      onText(text);
      done(session, c.added);
    } catch {
      done(session, c.unavailable);
    } finally {
      window.clearTimeout(timeout);
    }
  }

  async function start() {
    if (disabled || overflow || active.current) return;
    const session: Session = { controller: new AbortController() };
    active.current = session;
    setPhase("opening");
    setMessage("");
    onBusy(true);
    try {
      const mic = await startCapture(() => void convert(session), () => done(session, c.micError), undefined, seconds);
      // The user can close the sheet before browser permission is granted.
      if (session.controller.signal.aborted) return mic.cancel();
      session.mic = mic;
      setRemaining(seconds);
      setPhase("recording");
    } catch {
      done(session, c.micError);
    }
  }

  return <div className={s.dictation}>
    <div className={s.micRow}>
      {!busy ? <>
        <button type="button" className={s.record} aria-describedby={notice}
          disabled={disabled || overflow} onClick={start}>
          <Mic size={17} aria-hidden />{c.start}
        </button>
        <select value={language} aria-label={support.language} disabled={disabled}
          onChange={event => setLanguage(event.currentTarget.value as SpokenLanguage)}>
          {Object.entries(nativeNames).map(([code, label]) =>
            <option key={code} value={code} lang={htmlLanguage(code)}>{label}</option>)}
        </select>
      </> : <>
        {phase === "recording" ? (
          <button type="button" className={s.stop} onClick={() => active.current && void convert(active.current)}>
            <Square size={14} fill="currentColor" aria-hidden />{c.stop}
            <span dir="ltr">0:{String(remaining).padStart(2, "0")}</span>
          </button>
        ) : <span role="status">{phase === "opening" ? support.loading : c.converting}</span>}
        <button type="button" className={s.cancel} aria-label={t("Cancel")} title={t("Cancel")}
          onClick={() => active.current && done(active.current, "")}><X size={18} aria-hidden /></button>
      </>}
    </div>
    <p id={notice}>{c.notice}</p>
    <div role="status" className={s.micStatus}>{overflow ? c.overflow : message}</div>
  </div>;
}
