import Image from "next/image";
import {
  ArrowRight, ArrowRightLeft, Check, CircleHelp, Flame, Gift, Headphones,
  Lightbulb, LockKeyhole, Medal, MessageCircle, Mic, MousePointerClick,
  Puzzle, RotateCcw, Settings2, Star, Trophy, Zap,
} from "lucide-react";
import {
  activityCount, activityXP, milestoneSize, position, treasureXP, type Profile,
} from "@/lib/profile";
import { salesLesson } from "@/lib/sales";
import { SkillArt, skillById, localizedLanguageName } from "./skills";
import { useLocale } from "./locale";
import { Companion } from "./companion";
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
  return (step % milestoneSize === 7 && ["sales", "communication"].includes(profile.skill)) ||
    (profile.skill === "communication" && step === 11);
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
  const finished = cursor === activityCount;
  const current = finished ? 0 : cursor;
  const earned = Math.floor(cursor / milestoneSize);
  const review = journey?.review.filter((step) => step < cursor) ?? [];
  const xp = cursor * activityXP + earned * treasureXP;
  const active = lessons[Math.floor(current / 4)];
  const label = (step: number) => isVoice(profile, step)
    ? t("Live practice") + " · " + (Math.floor(step / 8) % 2 ? "Sayan" : "Parthi")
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
              <span>{localizedLanguageName(language, locale)}</span>
            </div>
            <button className="round-back" aria-label={t("Practice settings")} onClick={onSettings}>
              <Settings2 size={21} />
            </button>
          </div>
          <div className={styles.stats}>
            <span><Zap size={16} fill="currentColor" /> {xp} XP</span>
            <span><Flame size={16} />{journey?.streak ?? 0} {t("Day streak")}</span>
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
            <button className="pill" data-resume onClick={() => start(current)}>
              {finished ? t("Practise again") : current ? t("Continue learning") : t("Start lesson")}
              <ArrowRight size={18} aria-hidden />
            </button>
            {review.length > 0 && (
              <button className={styles.relisten} onClick={() => start(review[0])}>
                <RotateCcw size={17} aria-hidden />{t("Review mistakes")} ({review.length})
              </button>
            )}
          </section>
          <div className={styles.badges} role="status">
            <div>
              <strong>{t("Milestones")} · {earned} / 3</strong>
              <p>{finished ? t("All badges earned") : t("Next up") + " · " + course.milestones[earned]}</p>
            </div>
            <div className={styles.medals} aria-hidden>
              {course.milestones.map((title, i) => {
                const Icon = i === 2 ? Trophy : i === 1 ? Medal : Star;
                return <span data-earned={earned > i} key={title}><Icon size={21} strokeWidth={2.4} /></span>;
              })}
            </div>
          </div>
          <button className={"nav-link " + styles.switcher} onClick={onSkill}>
            <ArrowRightLeft size={17} aria-hidden />{t("Change skill")}
          </button>
        </div>
      </div>
      <section className={styles.trail} aria-label={t("Lesson path")}>
        <div className={styles.heading}>
          <h2>{t("Lesson path")}</h2>
          <span>{cursor} / {activityCount} {t("Completed")}</span>
        </div>
        <div role="progressbar" aria-label={t("Lessons completed")} aria-valuemin={0}
          aria-valuemax={activityCount} aria-valuenow={cursor} className={styles.progress}>
          {Array.from({length: activityCount}, (_, i) => <span key={i} data-filled={i < cursor} />)}
        </div>
        {course.milestones.map((title, unit) => {
          const offset = unit * milestoneSize;
          const won = earned > unit;
          return (
            <section key={unit} className={styles.unit} data-won={won} aria-label={t("Milestone") + " " + (unit + 1)}>
              <div className={styles.ribbon}>
                <Companion
                  shape={friends[unit]}
                  pose={won ? "cheer" : unit === earned ? "guide" : "hint"}
                />
                <div><span>{t("Milestone")} {unit + 1}</span><h3>{title}</h3></div>
                <span className={styles.counter}>{won
                  ? <><Trophy size={16} aria-hidden />{t("Earned")}</>
                  : Math.max(0, cursor - offset) + " / 8"}</span>
              </div>
              <ol className={"roadmap " + styles.nodes} start={offset + 1}>
                {kinds.map((_, index) => {
                  const i = offset + index;
                  const done = i < cursor;
                  const locked = i > cursor;
                  const Icon = isVoice(profile, i) ? Mic : symbols[index];
                  const item = lessons[Math.floor(i / 4)];
                  return (
                    <li key={i}>
                      {index < 7 && (
                        <svg className={styles.curve} viewBox="0 0 200 100" fill="none" preserveAspectRatio="none" aria-hidden>
                          <path d="M0 0 C0 89 200 11 200 100" stroke={done ? "var(--teal)" : "#d7d5bf"}
                            strokeWidth="5" strokeDasharray="2 11" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                        </svg>
                      )}
                      <button disabled={locked} aria-current={i === cursor ? "step" : undefined}
                        data-step-id={i} data-done={done} onClick={() => start(i)}>
                        <span className={styles.node}>
                          <Icon aria-hidden size={24} strokeWidth={2.35} />
                          {(locked || done) && <span className={styles.state}>{done ? <Check size={13}/> : <LockKeyhole size={12}/>}</span>}
                        </span>
                        <span className={styles.caption}>
                          <small lang={lang}>{item.title}</small>
                          <strong>{label(i)}</strong>
                          <span className="sr-only">{locked ? t("Locked") : done ? t("Completed") : t("Up next")}</span>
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
      </section>
    </main>
  );
}
