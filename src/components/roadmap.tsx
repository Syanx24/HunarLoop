import { useLayoutEffect, useRef } from "react";
import Image from "next/image";
import {
  ArrowRight, ArrowRightLeft, Check, CircleHelp, Flame, Gift, Headphones,
  Languages, Lightbulb, LockKeyhole, Medal, MessageCircle, Mic, MousePointerClick,
  Pencil, Puzzle, RotateCcw, Star, Trophy, Zap,
} from "lucide-react";
import {
  activitiesPerLesson, activityCount, progressStats, isVoiceStep, milestoneSize, position, treasureXP, type Profile,
} from "@/lib/profile";
import { nativeNames } from "@/lib/languages";
import { practicePartner } from "@/lib/roleplay";
import { salesLesson } from "@/lib/sales";
import { SkillArt, skillById, localizedLanguageName } from "./skills";
import { useLocale } from "./locale";
import { Companion } from "./companion";
import { CreditWallet } from "./credit-wallet";
import { walletCopy } from "@/lib/wallet-copy";
import styles from "./roadmap.module.css";

type Props = {
  profile: Profile;
  error: string;
  start: (step: number) => void;
  onSkill: () => void;
  onSettings: () => void;
};

const friends = ["green", "white", "purple"] as const;
const kinds = ["Quick lesson", "Quiz", "Podcast", "Practice", "Complete the task", "Quiz", "Practice", "Challenge"] as const;
const symbols = [Lightbulb, CircleHelp, Headphones, MousePointerClick, Puzzle, CircleHelp, MessageCircle, Trophy];

export function isVoice(profile: Profile, step: number) {
  return isVoiceStep(profile.skill, step);
}

export function Roadmap({ profile, error, start, onSkill, onSettings }: Props) {
  const { skill, language, name, journey } = profile;
  const { locale, t } = useLocale();
  const course = skillById(skill, locale)!;
  const lessons = course.lessons.map(([title, prompt], i) =>
    skill === "sales" ? salesLesson(language, i) : { title, prompt },
  );
  const lang = skill === "sales" ? salesLesson(language, 0).lang : undefined;
  const cursor = position(profile);
  const viewport = useRef<HTMLDivElement>(null);
  const currentStep = useRef<HTMLLIElement>(null);
  const skipped = journey?.skipped ?? [];
  const { completed, earned: badges, count: earned, xp } = progressStats(cursor, skipped);
  const nextUnit = badges.findIndex(complete => !complete);
  const current = cursor === activityCount ? skipped[0] ?? 0 : cursor;
  const scrollTarget = cursor === activityCount && skipped.length ? current : Math.min(cursor, activityCount - 1);

  // The roadmap remounts after an activity. Position it once, then leave
  // the learner free to browse earlier steps without snapping back.
  useLayoutEffect(() => {
    const map = viewport.current;
    const step = currentStep.current;
    if (!map || !step) return;

    const desktop = window.matchMedia("(min-width: 791px)");
    const centerStep = () => {
      // Read the layout position, independent of the lesson's entrance animation.
      const center = step.offsetTop + step.offsetHeight / 2;
      if (desktop.matches) {
        map.scrollTop = center - map.clientHeight / 2;
      } else {
        const top = window.scrollY + map.getBoundingClientRect().top + center - window.innerHeight / 2;
        window.scrollTo({ top, behavior: "instant" });
      }
    };
    centerStep();

    // A late font can change line wrapping, especially in translated lessons.
    const initialTop = desktop.matches ? map.scrollTop : window.scrollY;
    let active = true;
    void document.fonts.ready.then(() => {
      if (active && initialTop === (desktop.matches ? map.scrollTop : window.scrollY)) centerStep();
    });
    desktop.addEventListener("change", centerStep);
    return () => {
      active = false;
      desktop.removeEventListener("change", centerStep);
    };
  }, [cursor, skill, language, locale, scrollTarget]);

  const finished = completed === activityCount;
  const review = journey?.review.filter((step) => step < cursor) ?? [];
  const active = lessons[Math.floor(current / 4)];
  const label = (step: number) => skipped.includes(step) ? walletCopy[locale].skipped : isVoice(profile, step)
    ? t("Live practice") + " · " + practicePartner(Math.floor(step / activitiesPerLesson))
    : t(kinds[step % milestoneSize]);
  return (
    <main className={"path-main " + styles.layout}>
      <div className={styles.summary}>
        <div className={"path-intro " + styles.greeting}>
          <p>{t("My path")}</p>
          <h1>{t("Hi")}, {name}!</h1>
          <Image src="/ride.svg" width={300} height={164} alt="" />
        </div>
        <div className={styles.panel}>
          <div className={"path-title " + styles.title}>
            <div>
              <strong>{course.name}</strong>
              {skill !== "sales" && <span>{localizedLanguageName(language, locale)}</span>}
            </div>
            {skill !== "communication" && (
              <button
                className="display-language"
                aria-label={t("Practice settings") + " · " + nativeNames[locale]}
                title={t("Practice settings")}
                onClick={onSettings}
              >
                <Languages size={17} aria-hidden />
                {nativeNames[locale]}
                <Pencil size={14} aria-hidden />
              </button>
            )}
          </div>
          <div className={styles.stats}>
            <span><Zap size={16} fill="currentColor" /> {xp} XP</span>
            <span><Flame size={16} />{journey?.streak ?? 0} {t("Day streak")}</span>
            <CreditWallet />
          </div>
          {error && <p role="alert" className="form-alert">{error}</p>}
          <section className={"next-task tone-" + skill + " " + styles.feature}>
            <div className={styles.taskTop}>
              <span>{finished ? t("All lessons complete") : label(current)}</span>
              {finished ? (
                <span className="skill-art">
                  <Companion shape="purple" pose="cheer" />
                </span>
              ) : (
                <SkillArt skill={skill} />
              )}
            </div>
            <h2 lang={finished ? undefined : lang}>
              {finished ? t("Path complete!") : active.title}
            </h2>
            <p lang={finished ? undefined : lang}>
              {finished ? t("You earned all three milestones. Replay a lesson or try another skill.") : active.prompt}
            </p>
            <div className={styles.actions}>
              <button className="pill" data-resume onClick={() => start(current)}>
                {finished ? t("Practise again") : current ? t("Continue learning") : t("Start lesson")}
                <ArrowRight size={18} aria-hidden />
              </button>
              {review.length > 0 && (
                <button className={styles.relisten} onClick={() => start(review[0])}>
                  <RotateCcw size={17} aria-hidden />{t("Review mistakes")} ({review.length})
                </button>
              )}
            </div>
          </section>
          <div className={styles.badges} role="status">
            <div>
              <strong>{t("Milestones")} · {earned} / 3</strong>
              <p>{finished ? t("All badges earned") : t("Next up") + " · " + course.milestones[nextUnit]}</p>
            </div>
            <div className={styles.medals} aria-hidden>
              {course.milestones.map((title, i) => {
                const Icon = i === 2 ? Trophy : i === 1 ? Medal : Star;
                return <span data-earned={badges[i]} key={title}><Icon size={21} strokeWidth={2.4} /></span>;
              })}
            </div>
          </div>
          <button className={"nav-link " + styles.switcher} onClick={onSkill}>
            <ArrowRightLeft size={17} aria-hidden />{t("Change skill")}
          </button>
        </div>
      </div>
      <section className={styles.trail}>
        <div className={styles.heading}>
          <h2>{t("Lesson path")}</h2>
          <span>{completed} / {activityCount} {t("Completed")}</span>
        </div>
        <div role="progressbar" aria-label={t("Lessons completed")} aria-valuemin={0}
          aria-valuemax={activityCount} aria-valuenow={completed} className={styles.progress}>
          {Array.from({length: activityCount}, (_, i) => <span key={i} data-filled={i < cursor && !skipped.includes(i)} />)}
        </div>
        <div ref={viewport} className={styles.steps} data-roadmap-scroll
          role="region" aria-label={t("Lesson path")} tabIndex={0}>
          {course.milestones.map((title, unit) => {
            const offset = unit * milestoneSize;
            const won = badges[unit];
              const passed = Math.min(8, Math.max(0, cursor - offset)) -
                skipped.filter(i => i >= offset && i < offset + milestoneSize).length;
            return (
              <section key={unit} className={styles.unit} data-won={won} aria-label={t("Milestone") + " " + (unit + 1)}>
                <div className={styles.ribbon}>
                  <Companion
                    shape={friends[unit]}
                    pose={won ? "cheer" : unit === nextUnit ? "guide" : "hint"}
                  />
                  <div><span>{t("Milestone")} {unit + 1}</span><h3>{title}</h3></div>
                  <span className={styles.counter}>{won
                    ? <><Trophy size={16} aria-hidden />{t("Earned")}</>
                    : passed + " / 8"}</span>
                </div>
                <ol className={"roadmap " + styles.nodes} start={offset + 1}>
                  {kinds.map((_, index) => {
                    const i = offset + index;
                    const done = i < cursor && !skipped.includes(i);
                    const locked = i > cursor;
                    const Icon = isVoice(profile, i) ? Mic : symbols[index];
                    const item = lessons[Math.floor(i / 4)];
                    return (
                      <li key={i} ref={i === scrollTarget ? currentStep : undefined}>
                        {index < 7 && (
                          <svg className={styles.curve} viewBox="0 0 200 100" fill="none" preserveAspectRatio="none" aria-hidden>
                            <path d="M0 0 C0 89 200 11 200 100" stroke={done ? "var(--teal)" : "#d7d5bf"}
                              strokeWidth="5" strokeDasharray="2 11" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                          </svg>
                        )}
                        <button disabled={locked} aria-current={!finished && i === current ? "step" : undefined}
                          data-step-id={i} data-done={done} data-skipped={skipped.includes(i)} onClick={() => start(i)}>
                          <span className={styles.node}>
                            <Icon aria-hidden size={24} strokeWidth={2.35} />
                            {(locked || done) && <span className={styles.state}>{done ? <Check size={13}/> : <LockKeyhole size={12}/>}</span>}
                          </span>
                          <span className={styles.caption}>
                            <small lang={lang}>{item.title}</small>
                            <strong>{label(i)}</strong>
                            <span className="sr-only">{locked ? t("Locked") : done ? t("Completed") : skipped.includes(i) ? "" : t("Up next")}</span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ol>
                <div className={styles.reward}>
                  <Gift size={24} aria-hidden />{t("Milestone reward")} · +{treasureXP} XP
                  {won ? <Check size={20}/> : <LockKeyhole size={15}/>}
                </div>
              </section>
            );
          })}
        </div>
      </section>
    </main>
  );
}
