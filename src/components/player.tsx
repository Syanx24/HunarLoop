"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { Pause, Volume2 } from "lucide-react";
import { LoopMark } from "./loop-mark";
import { api } from "@/lib/client";
import type { Language } from "@/lib/scenario";
import { demoCopy } from "@/lib/demo-copy";
import { useLocale } from "./locale";
import { refreshCredits } from "./use-credits";
import { Button } from "./ui/button";

export function Player({
  evaluationId,
  id,
  language,
  automatic,
  audio: ref,
  onPlayingChange,
}: {
  evaluationId: string;
  id: string;
  language: Language;
  automatic: boolean;
  audio: RefObject<HTMLAudioElement | null>;
  onPlayingChange: (playing: boolean) => void;
}) {
  const { t, locale } = useLocale();
  const d = demoCopy(locale);
  const [state, setState] = useState<"idle" | "loading" | "playing" | "error">(
    "idle",
  );
  const request = useRef<AbortController | null>(null);

  const play = useCallback(async () => {
    if (request.current) return;
    const ctl = new AbortController();
    request.current = ctl;
    try {
      setState("loading");
      if (!ref.current) {
        const response = await api(
          { kind: "speech", language, speechId: id },
          ctl.signal,
          evaluationId,
        ).finally(() => refreshCredits());
        const audio = await response.blob();
        if (ctl.signal.aborted) return;
        const element = new Audio(URL.createObjectURL(audio));
        element.onended = () => setState("idle");
        element.onerror = () => setState("error");
        ref.current = element;
      }
      await ref.current.play();
      if (!ctl.signal.aborted) setState("playing");
    } catch (err) {
      if (!ctl.signal.aborted)
        setState(
          err instanceof DOMException && err.name === "NotAllowedError"
            ? "idle"
            : "error",
        );
    } finally {
      if (request.current === ctl) request.current = null;
    }
  }, [evaluationId, id, language, ref, setState]);

  useEffect(() => {
    const timer = automatic ? window.setTimeout(play, 200) : undefined;
    return () => {
      clearTimeout(timer);
      request.current?.abort();
      request.current = null;
      const el = ref.current;
      if (el) {
        el.onended = el.onerror = null;
        el.pause();
        URL.revokeObjectURL(el.src);
        ref.current = null;
      }
    };
  }, [automatic, play, ref]);
  const loading = state === "loading";
  const playing = state === "playing";
  useEffect(() => {
    if (!playing) return;
    onPlayingChange(true);
    return () => onPlayingChange(false);
  }, [playing, onPlayingChange]);
  return (
    <div className="play">
      <Button
        variant="icon"
        disabled={loading}
        aria-label={playing ? d("Pause customer audio") : d("Play customer audio")}
        onClick={() => {
          if (!playing) void play();
          else {
            ref.current?.pause();
            setState("idle");
          }
        }}
      >
        {loading ? (
          <LoopMark loading width={28} />
        ) : playing ? (
          <Pause />
        ) : (
          <Volume2 />
        )}
      </Button>
      {state === "error" && <small role="status">{t("Audio unavailable")}</small>}
    </div>
  );
}
