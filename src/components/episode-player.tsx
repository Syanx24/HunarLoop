import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  AudioLines,
  Headphones,
  Mic,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
} from "lucide-react";
import type { Profile } from "@/lib/profile";
import { coreEpisode } from "@/lib/core-episodes";
import { salesEpisode } from "@/lib/sales-episodes";
import { salesLesson } from "@/lib/sales";
import cues from "@/lib/episode-cues.json";
import { skillById, languageNames } from "./skills";
import { Companion } from "./companion";
import styles from "./episode-player.module.css";

type Props = {
  profile: Profile;
  lesson: number;
  busy: boolean;
  error: string;
  onPractice: () => void;
};
const rates = [1, 1.25, 1.5, 0.8];
function time(seconds: number) {
  return (
    Math.floor(seconds / 60) +
    ":" +
    String(Math.floor(seconds % 60)).padStart(2, "0")
  );
}

export function EpisodePlayer({
  profile,
  lesson,
  busy,
  error,
  onPractice,
}: Props) {
  const { language, skill } = profile;
  const course = skillById(skill)!;
  const sale = skill === "sales" ? salesLesson(language, lesson) : null;
  const lines =
    skill === "sales"
      ? salesEpisode(language, lesson)
      : coreEpisode(skill, lesson);
  const id = (skill === "sales" ? "sales-" + language : skill) + "-" + lesson;
  const track = cues[id as keyof typeof cues];
  const audio = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    const player = audio.current;
    return () => player?.pause();
  }, []);
  const [elapsed, setElapsed] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [ended, setEnded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [rate, setRate] = useState(0);
  const duration = track?.duration ?? 0;
  const active = track?.cues.findLastIndex((t) => elapsed >= t) ?? 0;
  const highlighted = !ended && (playing || elapsed > 0);
  function seek(position: number) {
    const player = audio.current;
    if (!player) return;
    player.currentTime = position;
    setElapsed(position);
    setEnded(false);
  }
  function play(startAt?: number) {
    const player = audio.current;
    if (!player) return;
    if (failed) {
      player.load();
      setFailed(false);
    }
    if (startAt !== undefined) seek(startAt);
    else if (player.ended) seek(0);
    player.playbackRate = rates[rate];
    void player.play().catch((reason) => {
      if (reason.name !== "AbortError") setFailed(true);
    });
  }
  function changeRate() {
    const next = (rate + 1) % rates.length;
    if (audio.current) audio.current.playbackRate = rates[next];
    setRate(next);
  }
  return (
    <main className={"lesson-main tone-" + skill + " " + styles.layout}>
      <section className={styles.console} aria-label="Lesson podcast">
        <div className={styles.cover}>
          <div className={styles.label}>
            <Headphones size={18} aria-hidden />
            Lesson {lesson + 1} · Podcast
          </div>
          <h1 lang={sale?.lang}>{sale?.title ?? course.lessons[lesson][0]}</h1>
          <p>
            {course.name} · {languageNames[language]}
          </p>
          <div className={styles.studio} data-playing={playing} aria-hidden>
            <div data-speaking={playing && active % 2 === 0}>
              <Companion shape="berry" pose="guide" />
            </div>
            <span>
              <Mic size={40} strokeWidth={2.4} />
            </span>
            <div data-speaking={playing && active % 2 === 1}>
              <Companion shape="loop" pose="guide" />
            </div>
          </div>
        </div>
        <div className={styles.controls}>
          <div className={styles.hosts}>
            <AudioLines size={21} aria-hidden />
            Mira &amp; Kabir
          </div>
          {track && (
            <>
              <audio
                ref={audio}
                src={"/episodes/" + id + ".mp3?v=" + track.hash}
                preload="metadata"
                onPlay={() => {
                  setPlaying(true);
                  setEnded(false);
                }}
                onPause={() => setPlaying(false)}
                onEnded={() => {
                  setEnded(true);
                  setPlaying(false);
                  setElapsed(duration);
                }}
                onError={() => {
                  setFailed(true);
                  setPlaying(false);
                }}
                onTimeUpdate={(event) =>
                  setElapsed(
                    Math.min(duration, event.currentTarget.currentTime),
                  )
                }
              />
              <div className={styles.scrub}>
                <span>{time(elapsed)}</span>
                <input
                  type="range"
                  aria-label="Podcast position"
                  aria-valuetext={time(elapsed) + " of " + time(duration)}
                  min="0"
                  max={duration}
                  step="0.01"
                  value={elapsed}
                  onChange={(e) => seek(e.currentTarget.valueAsNumber)}
                  style={{
                    backgroundSize:
                      (100 * elapsed) / duration + "% 6px, 100% 6px",
                  }}
                />
                <span>{time(duration)}</span>
              </div>
              <div className={styles.actions}>
                <button aria-label="Restart podcast" onClick={() => seek(0)}>
                  <RotateCcw size={19} />
                </button>
                <button
                  aria-label="Previous speaker"
                  disabled={active === 0}
                  onClick={() => seek(track.cues[active - 1])}
                >
                  <SkipBack size={20} fill="currentColor" />
                </button>
                <button
                  className={styles.listen}
                  aria-label={
                    playing
                      ? "Pause podcast"
                      : ended
                        ? "Replay podcast"
                        : "Play podcast"
                  }
                  onClick={() => (playing ? audio.current?.pause() : play())}
                >
                  {playing ? (
                    <Pause size={26} fill="currentColor" />
                  ) : (
                    <Play size={25} fill="currentColor" />
                  )}
                </button>
                <button
                  aria-label="Next speaker"
                  disabled={active >= lines.length - 1}
                  onClick={() => seek(track.cues[active + 1])}
                >
                  <SkipForward size={20} fill="currentColor" />
                </button>
                <button
                  aria-label={"Playback speed, " + rates[rate] + " times"}
                  onClick={changeRate}
                >
                  {rates[rate]}×
                </button>
              </div>
            </>
          )}
          {(!track || failed) && (
            <p role="status">
              Audio unavailable. You can read the conversation and continue.
            </p>
          )}
        </div>
      </section>
      <section className={styles.reading} aria-label="Podcast transcript">
        <h2>Follow along</h2>
        <p>Listen or read, then put it into practice.</p>
        <ol>
          {lines.map((line, i) => (
            <li key={i}>
              <button
                onClick={() => play(track.cues[i])}
                disabled={!track}
                aria-current={highlighted && i === active ? "true" : undefined}
              >
                <span className={styles.speaker}>
                  <strong>{i % 2 === 0 ? "Mira" : "Kabir"}</strong>
                  {track && (
                    <small>
                      {playing && i === active ? (
                        <AudioLines size={15} aria-label="Speaking" />
                      ) : (
                        <Play size={11} aria-label="Play from" />
                      )}
                      {time(track.cues[i])}
                    </small>
                  )}
                </span>
                <span lang={sale?.lang}>{line}</span>
              </button>
            </li>
          ))}
        </ol>
        {error && (
          <p role="alert" className="form-alert">
            {error}
          </p>
        )}
        <button className="pill" onClick={onPractice} disabled={busy}>
          {busy ? "Opening practice…" : "Start practice"}
          <ArrowRight size={18} aria-hidden />
        </button>
      </section>
    </main>
  );
}
