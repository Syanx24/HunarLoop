import { useState } from "react";
import {
  ArrowRight,
  AudioLines,
  ChevronDown,
  Headphones,
  Languages,
  Mic,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
} from "lucide-react";
import { LoopMark } from "./loop-mark";
import {
  spokenLanguages,
  type SpokenLanguage,
  type Profile,
} from "@/lib/profile";
import { salesLesson } from "@/lib/sales";
import { skillById, localizedLanguageName } from "./skills";
import { useLocale } from "./locale";
import { HostCharacter } from "./host-character";
import { usePodcast } from "./use-podcast";
import { walletCopy } from "@/lib/wallet-copy";
import styles from "./episode-player.module.css";

type Props = {
  profile: Profile;
  lesson: number;
  busy: boolean;
  error: string;
  onPractice: () => void;
  onSkip: () => void;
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
  const { locale } = useLocale();
  const preference = "hunarloop.podcast." + skill + "." + language + "." + locale;
  const [spoken, setSpoken] = useState<SpokenLanguage>(() => {
    if (skill === "communication") return "en";
    // A previous audio override must not silently change a saved Sales path.
    if (skill === "sales") return locale;
    try {
      const saved = sessionStorage.getItem(preference);
      return spokenLanguages.find((l) => l === saved) ?? locale;
    } catch {
      return locale;
    }
  });
  function change(next: SpokenLanguage) {
    setSpoken(next);
    if (skill === "sales") return;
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
  onSkip,
  spoken,
  change,
}: Props & {
  spoken: SpokenLanguage;
  change: (next: SpokenLanguage) => void;
}) {
  const { skill, language } = profile;
  const { t, locale } = useLocale();
  const course = skillById(skill, locale)!;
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
  const generate = details?.available && !details.cached && track?.source !== "bulbul";
  const retry = details?.cached && (failed || offline);
  const copy = walletCopy[locale];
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
      <section className={styles.console} aria-label={t("Lesson podcast")}>
        <div className={styles.cover}>
          <div className={styles.topline}>
            <div className={styles.label}>
              <Headphones size={18} aria-hidden />
              {t("Lesson")} {lesson + 1} · {t("Podcast")}
            </div>
            {skill !== "communication" && (
              <label className={styles.languages}>
                <Languages size={16} aria-hidden />
                <select
                  value={spoken}
                  aria-label={t("Podcast language")}
                  onChange={(e) => change(e.target.value as SpokenLanguage)}
                >
                  {spokenLanguages.map((id) => (
                    <option key={id} value={id}>
                      {localizedLanguageName(id, locale)}
                    </option>
                  ))}
                </select>
                <ChevronDown size={15} aria-hidden />
              </label>
            )}
          </div>
          <h1 lang={sale?.lang}>{sale?.title ?? course.lessons[lesson][0]}</h1>
          <p>
            {course.name} · {localizedLanguageName(language, locale)}
            {skill === "sales" && language !== spoken ? " " + t("Practice") : ""}
          </p>
          <div className={styles.studio} aria-hidden>
            <HostCharacter name="Parthi" audio={audio} speaking={playing && active % 2 === 0} listening={playing} />
            <span>
              <Mic size={40} strokeWidth={2.4} />
            </span>
            <HostCharacter name="Sayan" audio={audio} speaking={playing && active % 2 === 1} listening={playing} />
          </div>
        </div>
        <div className={styles.controls}>
          <div className={styles.hosts}>
            <AudioLines size={21} aria-hidden />
            Parthi &amp; Sayan
          </div>
          <div aria-live="polite" className={styles.mode}>
            {mode === "Sarvam Bulbul" ? mode : t(mode)}
          </div>
          {generate && !loading && (
            <button className={styles.link} onClick={() => void play(undefined, true)}>
              {copy.generate} · 0 LoopCredits
            </button>
          )}
          <audio ref={audio} preload="metadata" {...events} />
          {textOnly ? (
            <p role="status">
              {lines.length
                ? (locale === "en" && spoken !== "en" ? "Read the conversation or switch to the English recording." : t("Transcript only"))
                : t("Transcript unavailable.")}
              {spoken !== "en" && (
                <button className={styles.link} onClick={() => change("en")}>
                  {t("Switch to English")}
                </button>
              )}
            </p>
          ) : (
            <>
              <div className={styles.scrub}>
                <span>{time(elapsed)}</span>
                <input
                  type="range"
                  aria-label={t("Podcast position")}
                  aria-valuetext={time(elapsed) + " / " + time(duration)}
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
                  aria-label={t("Restart podcast")}
                  disabled={!track || loading}
                  onClick={() => seek(0)}
                >
                  <RotateCcw size={19} />
                </button>
                <button
                  aria-label={t("Previous speaker")}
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
                      ? t("Preparing podcast")
                      : playing
                        ? t("Pause podcast")
                        : ended
                          ? t("Replay podcast")
                          : t("Play podcast")
                  }
                  onClick={() =>
                    playing ? audio.current?.pause() : void play()
                  }
                >
                  {loading ? (
                    <LoopMark loading width={34} />
                  ) : playing ? (
                    <Pause size={26} fill="currentColor" />
                  ) : (
                    <Play size={25} fill="currentColor" />
                  )}
                </button>
                <button
                  aria-label={t("Next speaker")}
                  disabled={!track || loading || active >= lines.length - 1}
                  onClick={() => track && seek(track.cues[active + 1])}
                >
                  <SkipForward size={20} fill="currentColor" />
                </button>
                <button
                  aria-label={t("Playback speed") + ", " + rate + (locale === "en" ? " times" : "×")}
                  disabled={loading}
                  onClick={changeRate}
                >
                  {rate}×
                </button>
              </div>
              {failed ? (
                <p role="status">
                  {t("Audio unavailable")} · {t("Listen or read, then put it into practice.")}
                </p>
              ) : needsTap ? (
                <p role="status">{t("Press play to start the audio.")}</p>
              ) : null}
              {retry && !loading && (
                <button
                  className={styles.link}
                  onClick={() => void play(undefined, true)}
                >
                  {t("Retry Bulbul")}
                </button>
              )}
            </>
          )}
        </div>
      </section>
      <section className={styles.reading} aria-label={t("Podcast transcript")}>
        <h2>{t("Follow along")}</h2>
        <p>
          {lines.length
            ? t("Listen or read, then put it into practice.")
            : details
              ? t("Transcript unavailable.")
              : t("Loading the conversation…")}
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
                  <strong>{i % 2 === 0 ? "Parthi" : "Sayan"}</strong>
                  {(track || details?.available) && (
                    <small>
                      {playing && i === active ? (
                        <AudioLines size={15} aria-label={t("Speaking")} />
                      ) : (
                        <Play size={11} aria-label={t("Play from")} />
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
        <button className={styles.link} data-skip-podcast onClick={onSkip} disabled={busy || loading}>
          {copy.skip}
        </button>
        <button
          className="pill"
          onClick={onPractice}
          disabled={busy || !lines.length}
        >
          {busy ? t("Saving…") : t("Start practice")}
          <ArrowRight size={18} aria-hidden />
        </button>
      </section>
    </main>
  );
}
