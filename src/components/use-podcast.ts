import { useEffect, useRef, useState } from "react";
import { dialogueFor } from "@/lib/podcast-dialogue";
import cues from "@/lib/episode-cues.json";
import type { Profile, SpokenLanguage } from "@/lib/profile";

type Selection = Pick<Profile, "skill" | "language"> & {
  lesson: number;
  spoken: SpokenLanguage;
};
type Details = {
  spoken: SpokenLanguage;
  lines: readonly string[];
  available: boolean;
  cached: boolean;
  reason?: "paused" | "budget" | "storage" | "unconfigured";
};
type Track = {
  url: string;
  cues: number[];
  duration: number;
  source: "bulbul" | "offline";
};
const endpoint = "/api/account/podcast";
const rates = [1, 1.25, 1.5, 0.8];

// Only the English-only Communication course has a legacy offline player.
// An uncached multilingual selection must never turn into a synthetic MP3.
function communicationAudio(lesson: number): Track {
  const id = "communication-" + lesson;
  const data = cues[id as keyof typeof cues];
  return { ...data, source: "offline", url: "/episodes/" + id + ".mp3?v=" + data.hash };
}

async function fetchVoice(
  selection: Selection,
  signal: AbortSignal,
  generate: boolean,
  preferMp3: boolean,
): Promise<Track> {
  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: preferMp3 ? "audio/mpeg, audio/wav" : "audio/wav",
    },
    body: JSON.stringify({ ...selection, generate }),
    signal: AbortSignal.any([signal, AbortSignal.timeout(40_000)]),
    cache: "no-store",
  });
  const format = res.headers.get("content-type")?.split(";")[0];
  if (!res.ok || (format !== "audio/wav" && format !== "audio/mpeg") ||
      res.headers.get("x-podcast-language") !== selection.spoken)
    throw new Error("Unexpected podcast response");
  const duration = Number(res.headers.get("x-podcast-duration"));
  const timestamps: unknown = JSON.parse(
    res.headers.get("x-podcast-cues") ?? "null",
  );
  if (
    !(duration > 0 && duration <= 122) ||
    !Array.isArray(timestamps) ||
    timestamps.length !== 4 ||
    timestamps[0] !== 0 ||
    timestamps.some(
      (t, i) =>
        !Number.isFinite(t) ||
        t >= duration ||
        (i > 0 && t <= timestamps[i - 1]),
    )
  )
    throw new Error("Invalid podcast timing");
  const blob = await res.blob();
  if (blob.size < 44 || blob.size > 6_000_000)
    throw new Error("Invalid podcast audio");
  signal.throwIfAborted();
  return {
    url: URL.createObjectURL(blob),
    cues: timestamps,
    duration,
    source: "bulbul",
  };
}

// Each selection and retry gets a fresh player. Closing it invalidates both
// the preview and the audio fetch, even if a previous language is still loading.
export function usePodcast(selection: Selection) {
  const { skill, language, spoken, lesson } = selection;
  const audio = useRef<HTMLAudioElement>(null);
  const controller = useRef<AbortController | null>(null);
  const objectUrl = useRef("");
  const fetching = useRef(false);
  const [details, setDetails] = useState<Details | null>(null);
  const [track, setTrack] = useState<Track | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [ended, setEnded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [needsTap, setNeedsTap] = useState(false);
  const [loading, setLoading] = useState(false);
  const [rate, setRate] = useState(0);
  const duration = track?.duration ?? 0;
  const active = track?.cues.findLastIndex((t) => elapsed >= t) ?? 0;
  const lines = details?.lines ?? dialogueFor(skill, lesson, spoken);

  useEffect(() => {
    const player = audio.current;
    const ctrl = new AbortController();
    controller.current = ctrl;
    const params = new URLSearchParams({ skill, language, spoken, lesson: String(lesson) });
    async function preview() {
      try {
        const response = await fetch(endpoint + "?" + params, {
          cache: "no-store",
          signal: AbortSignal.any([ctrl.signal, AbortSignal.timeout(10_000)]),
        });
        if (!response.ok) throw new Error("Podcast preview unavailable");
        const info: Details = await response.json();
        if (ctrl.signal.aborted) return;
        if (info.spoken !== spoken || typeof info.cached !== "boolean" ||
            typeof info.available !== "boolean" ||
            !Array.isArray(info.lines) || info.lines.length !== 4 ||
            !info.lines.every((line) => typeof line === "string" && line.trim()))
          throw new Error("Invalid podcast preview");
        setDetails(info);
        if (skill === "communication" && spoken === "en" && !info.available && !info.cached && player) {
          const local = communicationAudio(lesson);
          player.src = local.url;
          setTrack(local);
        }
      } catch {
        if (!ctrl.signal.aborted) setFailed(true);
      }
    }
    void preview();
    return () => {
      ctrl.abort();
      player?.pause();
      player?.removeAttribute("src");
      player?.load();
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    };
  }, [skill, language, lesson, spoken]);

  function seek(position: number) {
    const player = audio.current;
    if (!player || !track) return;
    player.currentTime = position;
    setElapsed(position);
    setEnded(false);
  }
  function changeRate() {
    const next = (rate + 1) % rates.length;
    if (audio.current) audio.current.playbackRate = rates[next];
    setRate(next);
  }

  const canPlay = !!(details?.cached || track) && !loading && !failed;
  const canGenerate = !!details?.available && !details.cached && !track && !loading && !failed;

  async function play(turn?: number, generate = false) {
    const player = audio.current;
    const signal = controller.current?.signal;
    if (!player || !signal || signal.aborted || fetching.current ||
        (generate ? !canGenerate : !canPlay)) return;
    let source = track;
    setNeedsTap(false);
    if (!source) {
      fetching.current = true;
      setLoading(true);
      try {
        source = await fetchVoice(selection, signal, generate, !!player.canPlayType("audio/mpeg"));
        if (signal.aborted) {
          URL.revokeObjectURL(source.url);
          return;
        }
        objectUrl.current = source.url;
        player.src = source.url;
        setTrack(source);
      } catch {
        if (!signal.aborted) setFailed(true);
        return;
      } finally {
        fetching.current = false;
        if (!signal.aborted) setLoading(false);
      }
    }
    if (turn !== undefined || player.ended) {
      const at = source.cues[turn ?? 0];
      player.currentTime = at;
      setElapsed(at);
    }
    player.playbackRate = rates[rate];
    try {
      await player.play();
    } catch (reason) {
      if (signal.aborted || (reason instanceof Error && reason.name === "AbortError")) return;
      if (reason instanceof Error && reason.name === "NotAllowedError") setNeedsTap(true);
      else setFailed(true);
    }
  }
  return {
    audio, details, elapsed, playing, ended, track, duration, active, lines,
    canPlay, canGenerate, failed, needsTap, loading, rate: rates[rate],
    play: (turn?: number) => play(turn),
    startNarration: () => play(undefined, true),
    seek,
    changeRate,
    highlight: !ended && (playing || elapsed > 0),
    events: {
      onPlay: () => {
        setPlaying(true);
        setEnded(false);
      },
      onPause: () => setPlaying(false),
      onEnded: () => {
        setEnded(true);
        setPlaying(false);
        setElapsed(duration);
      },
      onError: () => {
        setFailed(true);
        setPlaying(false);
      },
      onTimeUpdate: () =>
        setElapsed(Math.min(duration, audio.current?.currentTime ?? 0)),
    },
  };
}
