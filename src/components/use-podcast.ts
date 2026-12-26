import { useEffect, useRef, useState } from "react";
import { coreEpisode } from "@/lib/core-episodes";
import { salesEpisode } from "@/lib/sales-episodes";
import cues from "@/lib/episode-cues.json";
import type { Profile, SpokenLanguage } from "@/lib/profile";

type Selection = Pick<Profile, "skill" | "language"> & {
  lesson: number;
  spoken: SpokenLanguage;
};
type Details = {
  lines: readonly string[];
  available: boolean;
  cached: boolean;
};
type Track = {
  url: string;
  cues: number[];
  duration: number;
  source: "bulbul" | "offline";
};
const endpoint = "/api/account/podcast";
const rates = [1, 1.25, 1.5, 0.8];

function localAudio({ skill, spoken, lesson }: Selection): Track | null {
  if (skill !== "sales" && spoken !== "en") return null;
  const id = (skill === "sales" ? "sales-" + spoken : skill) + "-" + lesson;
  const data = cues[id as keyof typeof cues];
  return data
    ? {
        ...data,
        source: "offline",
        url: "/episodes/" + id + ".mp3?v=" + data.hash,
      }
    : null;
}

async function fetchVoice(
  selection: Selection,
  signal: AbortSignal,
  generate: boolean,
): Promise<Track> {
  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({...selection, generate}),
    signal: AbortSignal.any([signal, AbortSignal.timeout(28_000)]),
    cache: "no-store",
  });
  if (!res.ok || res.headers.get("content-type") !== "audio/wav")
    throw new Error("No voice track");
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

// One instance per selected language. Unmounting stops audio and cancels
// pending requests, including a slow response arriving after a language change.
export function usePodcast(selection: Selection) {
  const { skill, language, spoken, lesson } = selection;
  const audio = useRef<HTMLAudioElement>(null);
  const controller = useRef<AbortController | null>(null);
  const objectUrl = useRef("");
  const [details, setDetails] = useState<Details | null>(null);
  const [track, setTrack] = useState<Track | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [ended, setEnded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [needsTap, setNeedsTap] = useState(false);
  const [loading, setLoading] = useState(false);
  const [rate, setRate] = useState(0);
  const fallback = localAudio(selection);
  const duration = track?.duration ?? 0;
  const active = track?.cues.findLastIndex((t) => elapsed >= t) ?? 0;
  const lines =
    details?.lines ??
    (skill === "sales"
      ? salesEpisode(spoken, lesson)
      : spoken === "en"
        ? coreEpisode(skill, lesson)
        : []);

  useEffect(() => {
    const player = audio.current;
    const ctrl = new AbortController();
    controller.current = ctrl;
    const selection = { skill, language, spoken, lesson };
    const params = new URLSearchParams({
      ...selection,
      lesson: String(lesson),
    });
    async function preview() {
      let info: Details;
      try {
        const response = await fetch(endpoint + "?" + params, {
          cache: "no-store",
          signal: AbortSignal.any([ctrl.signal, AbortSignal.timeout(6000)]),
        });
        if (!response.ok) throw new Error("Podcast preview unavailable");
        info = await response.json();
        if (!Array.isArray(info.lines) || info.lines.length !== 4)
          throw new Error("Missing transcript");
      } catch {
        info = {
          available: false,
          cached: false,
          lines:
            skill === "sales"
              ? salesEpisode(spoken, lesson)
              : spoken === "en"
                ? coreEpisode(skill, lesson)
                : [],
        };
      }
      if (ctrl.signal.aborted) return;
      setDetails(info);
      if (!info.cached) {
        const offline = localAudio(selection);
        if (offline && player) {
          player.src = offline.url;
          setTrack(offline);
        }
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

  async function play(turn?: number, retry = false) {
    const player = audio.current;
    const signal = controller.current?.signal;
    if (!player || !signal || signal.aborted || !details || loading) return;
    let source = track;
    setNeedsTap(false);
    if ((!source && details.cached) || retry) {
      player.pause();
      setLoading(true);
      try {
        source = await fetchVoice(selection, signal, retry && !details.cached);
        if (signal.aborted) {
          URL.revokeObjectURL(source.url);
          return;
        }
        if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
        objectUrl.current = source.url;
      } catch {
        if (signal.aborted) return;
        source = fallback;
      }
      setLoading(false);
      setTrack(source);
      setElapsed(0);
      if (!source) {
        setFailed(true);
        return;
      }
      player.src = source.url;
    } else if (failed && source) {
      player.src = source.url;
    }
    if (!source) return;
    setFailed(false);
    if (turn !== undefined || player.ended || retry) {
      const at = source.cues[turn ?? 0];
      player.currentTime = at;
      setElapsed(at);
    }
    player.playbackRate = rates[rate];
    try {
      await player.play();
    } catch (reason) {
      if (
        signal.aborted ||
        !(reason instanceof Error) ||
        reason.name === "AbortError"
      )
        return;
      if (reason.name === "NotAllowedError") setNeedsTap(true);
      else setFailed(true);
    }
  }
  function mediaError() {
    if (track?.source === "bulbul" && fallback && audio.current) {
      audio.current.src = fallback.url;
      setTrack(fallback);
      setElapsed(0);
      setNeedsTap(true);
    } else setFailed(true);
    setPlaying(false);
  }
  const canPlay = !!(details?.cached || track) && !loading;
  return {
    audio,
    details,
    elapsed,
    playing,
    ended,
    track,
    duration,
    active,
    lines,
    canPlay,
    failed,
    needsTap,
    loading,
    rate: rates[rate],
    play,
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
      onError: mediaError,
      onTimeUpdate: () =>
        setElapsed(Math.min(duration, audio.current?.currentTime ?? 0)),
    },
  };
}
