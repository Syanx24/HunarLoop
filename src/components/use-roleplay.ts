"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { createSpeechEndpoint } from "@/lib/speech-endpoint";
import { CallInput, startCapture, type Capture } from "@/lib/capture";
import { callSeconds, type CallPath, type RoleState } from "@/lib/roleplay";
import { refreshCredits } from "./use-credits";

type Stage = "idle" | "opening" | "speaking" | "ready" | "permission" |
  "listening" | "transcribe" | "thinking" | "buffering";
type Warning = "micError" | "audioError" | "expired" | "silence" | "connection" | "confirmLimit" | "noSpeech";

class CallError extends Error {
  constructor(readonly status: number) {
    super("The call could not continue.");
  }
}

async function send(
  endpoint: string,
  data: object | FormData,
  signal: AbortSignal,
) {
  const response = await fetch(endpoint, {
    method: "POST",
    cache: "no-store",
    signal: AbortSignal.any([signal, AbortSignal.timeout(25_000)]),
    ...(data instanceof FormData
      ? { body: data }
      : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }),
  });
  if (!response.ok) throw new CallError(response.status);
  return response;
}

export function useRoleplay(
  path: CallPath, onReport: (score: number) => void, direct: boolean, onInsufficient: () => void,
  freeOnly = false,
) {
  const endpoint = direct ? "/api/practice/roleplay" : "/api/account/roleplay";
  const [call, setCall] = useState<RoleState>();
  const [stage, setStage] = useState<Stage>("idle");
  const [warning, setWarning] = useState<Warning>();
  const [draft, setDraft] = useState<string>();
  const [seconds, setSeconds] = useState(0);
  const [volume, setVolume] = useState(0);
  const audio = useRef<HTMLAudioElement>(null);
  const mic = useRef<Capture | null>(null);
  const active = useRef<AbortController | null>(null);
  // Only partner speech is retained, scoped to this call and tab.
  const clips = useRef(new Map<number, string>());
  const startKey = useRef<string | null>(null);
  const releaseHold = useRef<(() => void) | null>(null);

  const [mode, setMode] = useState<"auto" | "muted" | "manual">("auto");
  const [pause, setPause] = useState(false);
  const [pendingText, setPendingText] = useState("");
  const input = useRef<CallInput | null>(null);
  const timer = useRef<number | undefined>(undefined);

  function clearMeter() {
    window.clearInterval(timer.current);
    timer.current = undefined;
  }

  function interrupt() {
    active.current?.abort();
    active.current = null;
    clearMeter();
    mic.current?.cancel();
    mic.current = null;
    input.current?.mute();
    audio.current?.pause();
    setPause(false);
    setWarning(undefined);
    setStage("ready");
  }

  function releaseInput() {
    input.current?.close();
    input.current = null;
  }

  function clearClips() {
    audio.current?.removeAttribute("src");
    clips.current.forEach((url) => URL.revokeObjectURL(url));
    clips.current.clear();
  }

  function end() {
    releaseHold.current?.();
    startKey.current = null;
    interrupt();
    releaseInput();
    clearClips();
    setCall(undefined);
    setDraft(undefined);
    setPendingText("");
    setMode("auto");
    setStage("idle");
  }

  function manual() {
    interrupt();
    releaseInput();
    setMode("manual");
  }

  function mute() {
    if (stage === "listening" || stage === "ready") interrupt();
    input.current?.mute();
    setMode("muted");
  }

  const hide = useEffectEvent(() => {
    if (!document.hidden || !call || call.report) return;
    if (stage === "permission") manual();
    else if (mode === "auto") mute();
    else if (stage === "listening") interrupt();
  });

  useEffect(() => {
    const player = audio.current;
    const urls = clips.current;
    const release = () => {
      releaseHold.current?.();
      active.current?.abort();
      window.clearInterval(timer.current);
      mic.current?.cancel();
      input.current?.close();
      player?.pause();
      player?.removeAttribute("src");
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    };
    const hidden = () => hide();
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("pagehide", release);
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("pagehide", release);
      release();
    };
  }, []);

  function begin(next: Stage) {
    interrupt();
    const ctl = new AbortController();
    active.current = ctl;
    setStage(next);
    return ctl.signal;
  }

  function recover(err: unknown, fallback: Warning) {
    manual();
    setWarning(err instanceof CallError && err.status === 410 ? "expired" : fallback);
  }

  async function play(state: RoleState, unavailable = false) {
    const turn = state.turns.length - 1;
    const signal = begin("buffering");
    if (unavailable) setWarning("micError");
    try {
      let url = clips.current.get(turn);
      if (!url) {
        const result = await send(endpoint, { ...path, kind: "voice", id: state.id, turn }, signal);
        const clip = await result.blob();
        if (signal.aborted) return;
        if (clip.type !== "audio/wav" || clip.size < 44) throw new Error("Invalid voice");
        url = URL.createObjectURL(clip);
        clips.current.set(turn, url);
      }
      const player = audio.current;
      if (!player || signal.aborted) return;
      player.src = url;
      await player.play();
      if (!signal.aborted) setStage("speaking");
    } catch (err) {
      if (!signal.aborted) recover(err, "audioError");
    }
  }

  async function advance(text?: string, sample = false, live = false) {
    const start = text === undefined;
    if ((!start && !call) || (start && stage === "opening")) return;
    const signal = begin(start ? "opening" : "thinking");
    if (start) {
      releaseInput();
      // Prepare Web Audio in the click gesture. No permission request for guided sessions.
      if (live) input.current = new CallInput();
      setCall(undefined);
      setMode("auto");
      setDraft(undefined);
      clearClips();
    }
    setPendingText(text ?? "");
    try {
      const request = start || !call
        ? { ...path, kind: "start", live,
            freeOnly: freeOnly || undefined,
            requestId: live ? (startKey.current ??= crypto.randomUUID()) : undefined }
        : { ...path, kind: "reply", id: call.id, turn: call.turns.length - 1, text, sample };
      const state: RoleState = await (await send(endpoint, request, signal)).json();
      if (start && live && state.live && !state.report) {
        // Ending a session releases only unanswered questions. The server
        // keeps settled answers even if page close interrupts this request.
        releaseHold.current = () => {
          releaseHold.current = null;
          void fetch(endpoint, {
            method: "POST", keepalive: true,
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ...path, kind: "end", id: state.id }),
          }).catch(() => {}).finally(refreshCredits);
        };
        if (signal.aborted) return releaseHold.current();
      }
      if (signal.aborted) return;
      if (state.report || !state.live) releaseHold.current = null;
      if (call?.live && (!state.live || state.report)) refreshCredits();
      if (start) startKey.current = null;
      setCall(state);
      setPendingText("");
      setDraft(undefined);
      if (state.report) {
        releaseInput();
        clearClips();
        setStage("ready");
        onReport(state.report.score);
        return;
      }
      if (!state.live) {
        manual();
        return;
      }
      let unavailable = false;
      if (start && input.current) {
        setStage("permission");
        try {
          await input.current.open();
        } catch {
          if (signal.aborted) return;
          releaseInput();
          setMode("manual");
          unavailable = true;
        }
      }
      if (!signal.aborted) void play(state, unavailable);
    } catch (err) {
      if (signal.aborted) return;
      if (start && live) {
        refreshCredits();
        if (err instanceof CallError && err.status === 402) {
          releaseInput();
          startKey.current = null;
          setStage("idle");
          onInsufficient();
          return;
        }
      }
      if (!sample && text) setDraft(text);
      setPendingText("");
      recover(err, "connection");
    }
  }

  async function stop(reason: "manual" | "silence" | "limit" = "manual") {
    const capture = mic.current;
    const signal = active.current?.signal;
    if (!call || !capture || !signal) return;
    clearMeter();
    mic.current = null;
    setPause(false);
    setStage("transcribe");
    try {
      const file = await capture.stop();
      if (signal.aborted) return;
      const form = new FormData();
      form.set("kind", "transcribe");
      form.set("skill", path.skill);
      form.set("language", path.language);
      if (path.interview) form.set("interview", path.interview);
      else form.set("lesson", String(path.lesson));
      form.set("id", call.id);
      form.set("audio", file, "answer.wav");
      const { text } = await (await send(endpoint, form, signal)).json();
      if (signal.aborted) return;
      if (typeof text !== "string" || !text.trim()) return recover(null, "silence");
      if (reason === "silence") {
        await advance(text.trim());
      } else {
        // A hard time limit can cut off a sentence. Let the learner finish it.
        manual();
        if (reason === "limit") setWarning("confirmLimit");
        setDraft(text);
      }
    } catch (err) {
      if (!signal.aborted) recover(err, err instanceof CallError && err.status !== 422 ? "micError" : "silence");
    }
  }

  function noSpeech() {
    interrupt();
    setMode("muted");
    setWarning("noSpeech");
  }

  async function listen(automatic = false) {
    if (!call || call.report) return;
    const signal = begin("permission");
    setSeconds(0);
    setVolume(0);
    const limit = path.interview ? callSeconds.interview : callSeconds.voice;
    const detector = createSpeechEndpoint(path.interview ? 1900 : undefined);
    try {
      if (automatic && !input.current) {
        input.current = new CallInput();
        await input.current.open();
        if (signal.aborted) return;
      }
      if (automatic && document.hidden) return noSpeech();
      const capture = await startCapture(
        () => {
          if (signal.aborted) return;
          if (automatic && !detector.hasSpeech) noSpeech();
          else void stop("limit");
        },
        (err) => { if (!signal.aborted) recover(err, "micError"); },
        automatic ? input.current ?? undefined : undefined,
        limit,
      );
      if (signal.aborted) return capture.cancel();
      mic.current = capture;
      const since = performance.now();
      setStage("listening");
      timer.current = window.setInterval(() => {
        if (signal.aborted || mic.current !== capture) return;
        const elapsed = performance.now() - since;
        const level = capture.level();
        setSeconds(Math.min(limit, Math.floor(elapsed / 1000)));
        setVolume(level);
        if (!automatic) return;
        const state = detector.update(level, elapsed);
        setPause(state === "pause");
        if (state === "finished") void stop("silence");
        else if (!detector.hasSpeech && elapsed >= 12_000) noSpeech();
      }, 40);
    } catch (err) {
      if (!signal.aborted) recover(err, "micError");
    }
  }

  function resume() {
    setMode("auto");
    setWarning(undefined);
    if (stage === "ready" && call?.live) void listen(true);
  }

  function playbackFinished() {
    if (stage !== "speaking") return;
    if (mode === "auto" && input.current) void listen(true);
    else setStage("ready");
  }

  return {
    audio, call, stage, warning, draft, seconds, volume, pause, mode, pendingText,
    setDraft, advance, startLive: () => advance(undefined, false, true),
    interrupt, listen, stop, play, playbackFinished,
    mute, resume, manual, end,
  };
}
