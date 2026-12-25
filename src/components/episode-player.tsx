import { useState } from "react";
import {
  ArrowRight,
  AudioLines,
  ChevronDown,
  Headphones,
  Languages,
  LoaderCircle,
  Mic,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
} from "lucide-react";
import {
  spokenLanguages,
  type SpokenLanguage,
  type Profile,
} from "@/lib/profile";
import { salesLesson } from "@/lib/sales";
import { skillById, languageNames } from "./skills";
import { Companion } from "./companion";
import { usePodcast } from "./use-podcast";
import styles from "./episode-player.module.css";

type Props = {
  profile: Profile;
  lesson: number;
  busy: boolean;
  error: string;
  onPractice: () => void;
};

function time(seconds: number) {
  return (
    Math.floor(seconds / 60) +
    ":" +
    String(Math.floor(seconds % 60)).padStart(2, "0")
  );
}

export function EpisodePlayer(props: Props) {
  const { skill, language } = props.profile;
  const preference = "hunarloop.podcast." + skill + "." + language;
  const [spoken, setSpoken] = useState<SpokenLanguage>(() => {
    const initial = spokenLanguages.find((l) => l === language) ?? "en";
    try {
      const saved = sessionStorage.getItem(preference);
      return spokenLanguages.find((l) => l === saved) ?? initial;
    } catch {
      return initial;
    }
  });
  function change(next: SpokenLanguage) {
    setSpoken(next);
    try {
      sessionStorage.setItem(preference, next);
    } catch {
      /* Storage may be disabled. */
    }
  }
  return (
    <Conversation key={spoken} {...props} spoken={spoken} change={change} />
  );
}

function Conversation({
  profile,
  lesson,
  busy,
  error,
  onPractice,
  spoken,
  change,
}: Props & {
  spoken: SpokenLanguage;
  change: (next: SpokenLanguage) => void;
}) {
  const { skill, language } = profile;
  const course = skillById(skill)!;
  const sale = skill === "sales" ? salesLesson(spoken, lesson) : null;
  const lang = spoken === "hinglish" ? "hi" : spoken;
  const {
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
    rate,
    play,
    seek,
    changeRate,
    highlight,
    events,
  } = usePodcast({ skill, language, lesson, spoken });
  const offline = track?.source === "offline";
  const textOnly = !!details && !details.available && !track;
  const retry = details?.available && (failed || offline);
  const mode = !details
    ? "Checking audio…"
    : loading
      ? "Preparing voices…"
      : failed
        ? "Audio unavailable"
        : textOnly
          ? "Transcript only"
          : offline
            ? "Offline recording"
            : "Sarvam Bulbul";

  return (
    <main className={"lesson-main tone-" + skill + " " + styles.layout}>
      <section className={styles.console} aria-label="Lesson podcast">
        <div className={styles.cover}>
          <div className={styles.topline}>
            <div className={styles.label}>
              <Headphones size={18} aria-hidden />
              Lesson {lesson + 1} · Podcast
            </div>
            <label className={styles.languages}>
              <Languages size={16} aria-hidden />
              <select
                value={spoken}
                aria-label="Podcast language"
                onChange={(e) => change(e.target.value as SpokenLanguage)}
              >
                {spokenLanguages.map((id) => (
                  <option key={id} value={id}>
                    {languageNames[id]}
                  </option>
                ))}
              </select>
              <ChevronDown size={15} aria-hidden />
            </label>
          </div>
          <h1 lang={sale?.lang}>{sale?.title ?? course.lessons[lesson][0]}</h1>
          <p>
            {course.name} · {languageNames[language]}
            {skill === "sales" && language !== spoken ? " practice" : ""}
          </p>
          <div className={styles.studio} aria-hidden>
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
          <div aria-live="polite" className={styles.mode}>
            {mode}
          </div>
          <audio ref={audio} preload="metadata" {...events} />
          {textOnly ? (
            <p role="status">
              {lines.length
                ? "This language needs Sarvam for audio. Read along or switch to the English recording."
                : "We couldn’t load this transcript. Try another language."}
              <button className={styles.link} onClick={() => change("en")}>
                Switch to English
              </button>
            </p>
          ) : (
            <>
              <div className={styles.scrub}>
                <span>{time(elapsed)}</span>
                <input
                  type="range"
                  aria-label="Podcast position"
                  aria-valuetext={time(elapsed) + " of " + time(duration)}
                  min="0"
                  max={duration || 1}
                  step="0.01"
                  disabled={!track || loading}
                  value={elapsed}
                  onChange={(e) => seek(e.currentTarget.valueAsNumber)}
                  style={{
                    backgroundSize:
                      (duration ? (100 * elapsed) / duration : 0) +
                      "% 6px, 100% 6px",
                  }}
                />
                <span>{duration ? time(duration) : "–:––"}</span>
              </div>
              <div className={styles.actions}>
                <button
                  aria-label="Restart podcast"
                  disabled={!track || loading}
                  onClick={() => seek(0)}
                >
                  <RotateCcw size={19} />
                </button>
                <button
                  aria-label="Previous speaker"
                  disabled={!track || loading || active === 0}
                  onClick={() => track && seek(track.cues[active - 1])}
                >
                  <SkipBack size={20} fill="currentColor" />
                </button>
                <button
                  className={styles.listen}
                  disabled={!canPlay}
                  aria-label={
                    loading
                      ? "Preparing podcast"
                      : playing
                        ? "Pause podcast"
                        : ended
                          ? "Replay podcast"
                          : "Play podcast"
                  }
                  onClick={() =>
                    playing ? audio.current?.pause() : void play()
                  }
                >
                  {loading ? (
                    <LoaderCircle className={styles.spin} size={27} />
                  ) : playing ? (
                    <Pause size={26} fill="currentColor" />
                  ) : (
                    <Play size={25} fill="currentColor" />
                  )}
                </button>
                <button
                  aria-label="Next speaker"
                  disabled={!track || loading || active >= lines.length - 1}
                  onClick={() => track && seek(track.cues[active + 1])}
                >
                  <SkipForward size={20} fill="currentColor" />
                </button>
                <button
                  aria-label={"Playback speed, " + rate + " times"}
                  disabled={loading}
                  onClick={changeRate}
                >
                  {rate}×
                </button>
              </div>
              {failed ? (
                <p role="status">
                  Audio unavailable. You can read the conversation and continue.
                </p>
              ) : needsTap ? (
                <p role="status">Press play to start the audio.</p>
              ) : null}
              {retry && !loading && (
                <button
                  className={styles.link}
                  onClick={() => void play(undefined, true)}
                >
                  Retry Bulbul
                </button>
              )}
            </>
          )}
        </div>
      </section>
      <section className={styles.reading} aria-label="Podcast transcript">
        <h2>Follow along</h2>
        <p>
          {lines.length
            ? "Listen or read, then put it into practice."
            : details
              ? "Transcript unavailable."
              : "Loading the conversation…"}
        </p>
        <ol>
          {lines.map((line, i) => (
            <li key={i}>
              <button
                disabled={!canPlay}
                onClick={() => void play(i)}
                aria-current={highlight && i === active ? "true" : undefined}
              >
                <span className={styles.speaker}>
                  <strong>{i % 2 === 0 ? "Mira" : "Kabir"}</strong>
                  {(track || details?.available) && (
                    <small>
                      {playing && i === active ? (
                        <AudioLines size={15} aria-label="Speaking" />
                      ) : (
                        <Play size={11} aria-label="Play from" />
                      )}
                      {track && time(track.cues[i])}
                    </small>
                  )}
                </span>
                <span lang={lang}>{line}</span>
              </button>
            </li>
          ))}
        </ol>
        {error && (
          <p role="alert" className="form-alert">
            {error}
          </p>
        )}
        <button
          className="pill"
          onClick={onPractice}
          disabled={busy || !lines.length}
        >
          {busy ? "Opening practice…" : "Start practice"}
          <ArrowRight size={18} aria-hidden />
        </button>
      </section>
    </main>
  );
}
