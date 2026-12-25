"use client";

import { useEffect, useRef, useState } from "react";
import { startCapture, type Capture } from "@/lib/capture";
import type { RolePath, RoleState } from "@/lib/roleplay";

type Stage = "idle" | "opening" | "speaking" | "ready" | "permission" |
  "listening" | "transcribe" | "thinking" | "buffering";
type Warning = "micError" | "audioError" | "expired" | "silence" | "connection";

class CallError extends Error {
  constructor(readonly status: number) {
    super("The call could not continue.");
  }
}

async function send(
  data: object | FormData,
  signal: AbortSignal,
) {
  const response = await fetch("/api/account/roleplay", {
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

export function useRoleplay(path: RolePath, onReport: (score: number) => void) {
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

  useEffect(() => {
    const player = audio.current;
    const urls = clips.current;
    return () => {
      active.current?.abort();
      mic.current?.cancel();
      player?.pause();
      player?.removeAttribute("src");
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, []);

  useEffect(() => {
    if (stage !== "listening") return;
    const start = performance.now();
    const tick = window.setInterval(() => {
      setSeconds(Math.min(20, Math.floor((performance.now() - start) / 1000)));
      setVolume(mic.current?.level() ?? 0);
    }, 80);
    return () => window.clearInterval(tick);
  }, [stage]);

  function interrupt() {
    active.current?.abort();
    active.current = null;
    mic.current?.cancel();
    mic.current = null;
    audio.current?.pause();
    setWarning(undefined);
    setStage("ready");
  }

  function begin(next: Stage) {
    interrupt();
    const ctl = new AbortController();
    active.current = ctl;
    setStage(next);
    return ctl.signal;
  }

  function recover(err: unknown, fallback: Warning) {
    interrupt();
    setWarning(err instanceof CallError && err.status === 410 ? "expired" : fallback);
  }

  async function play(state: RoleState) {
    const turn = state.turns.length - 1;
    const signal = begin("buffering");
    try {
      let url = clips.current.get(turn);
      if (!url) {
        const result = await send({ ...path, kind: "voice", id: state.id, turn }, signal);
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

  async function advance(text?: string, sample = false) {
    if (stage === "thinking" || stage === "opening") return;
    const start = text === undefined || !call;
    const signal = begin(start ? "opening" : "thinking");
    if (start) {
      setCall(undefined);
      setDraft(undefined);
      clips.current.forEach((url) => URL.revokeObjectURL(url));
      clips.current.clear();
      audio.current?.removeAttribute("src");
    }
    try {
      const request = start
        ? { ...path, kind: "start" }
        : { ...path, kind: "reply", id: call.id, turn: call.turns.length - 1, text, sample };
      const state: RoleState = await (await send(request, signal)).json();
      if (signal.aborted) return;
      setCall(state);
      setDraft(undefined);
      setStage("ready");
      if (state.report) {
        onReport(state.report.score);
      } else if (state.live) {
        void play(state);
      }
    } catch (err) {
      if (!signal.aborted) recover(err, "connection");
    }
  }

  async function stop() {
    const capture = mic.current;
    const signal = active.current?.signal;
    if (!call || !capture || !signal) return;
    mic.current = null;
    setStage("transcribe");
    try {
      const file = await capture.stop();
      if (signal.aborted) return;
      const form = new FormData();
      form.set("kind", "transcribe");
      form.set("skill", path.skill);
      form.set("language", path.language);
      form.set("lesson", String(path.lesson));
      form.set("id", call.id);
      form.set("audio", file, "answer.wav");
      const { text } = await (await send(form, signal)).json();
      if (signal.aborted) return;
      setDraft(text);
      setStage("ready");
    } catch (err) {
      if (!signal.aborted) recover(err, err instanceof CallError && err.status !== 422 ? "micError" : "silence");
    }
  }

  async function listen() {
    const signal = begin("permission");
    setVolume(0);
    setSeconds(0);
    try {
      const capture = await startCapture(
        () => void stop(),
        (err) => { if (!signal.aborted) recover(err, "micError"); },
      );
      if (signal.aborted) return capture.cancel();
      mic.current = capture;
      setStage("listening");
    } catch (err) {
      if (!signal.aborted) recover(err, "micError");
    }
  }

  return {
    audio, call, stage, warning, draft, seconds, volume,
    setDraft, advance, interrupt, listen, stop, play,
  };
}
