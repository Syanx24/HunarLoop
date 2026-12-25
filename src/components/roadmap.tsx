import Image from "next/image";
import {
  ArrowRight,
  ArrowRightLeft,
  Check,
  Headphones,
  LockKeyhole,
  Medal,
  Settings2,
  Star,
  Trophy,
} from "lucide-react";
import { lessonCount, type Profile } from "@/lib/profile";
import { salesLesson } from "@/lib/sales";
import { SkillArt, skillById, languageNames } from "./skills";
import { Companion } from "./companion";
import styles from "./roadmap.module.css";

type Props = {
  profile: Profile;
  error: string;
  start: (index: number, resume?: boolean) => void;
  onSkill: () => void;
  onSettings: () => void;
};
const friends = ["loop", "berry", "sun"] as const;

export function Roadmap({ profile, error, start, onSkill, onSettings }: Props) {
  const { skill, completed, readyForPractice, language, name } = profile;
  const course = skillById(skill)!;
  const lessons = course.lessons.map(([title, prompt], i) =>
    skill === "sales" ? salesLesson(language, i) : { title, prompt },
  );
  const lang = skill === "sales" ? salesLesson(language, 0).lang : undefined;
  const finished = completed === lessonCount;
  const current = finished ? 0 : completed;
  const earned = Math.floor(completed / 2);
  return (
    <main className={"path-main " + styles.layout}>
      <div className={styles.summary}>
        <div className={"path-intro " + styles.greeting}>
          <p>My path</p>
          <h1>Hi, {name}!</h1>
          <Image src="/ride.svg" width={300} height={164} alt="" />
        </div>
        <div className={styles.panel}>
          <div className={"path-title " + styles.title}>
            <div>
              <strong>{course.name}</strong>
              <span>{languageNames[language]}</span>
            </div>
            <button
              className="round-back"
              aria-label="Practice settings"
              onClick={onSettings}
            >
              <Settings2 size={21} />
            </button>
          </div>
          {error && (
            <p role="alert" className="form-alert">
              {error}
            </p>
          )}
          <section className={"next-task tone-" + skill + " " + styles.feature}>
            <div className={styles.taskTop}>
              <span>
                {finished
                  ? "All lessons complete"
                  : "Lesson " + (current + 1) + " of " + lessonCount}
              </span>
              {finished ? (
                <span className="skill-art">
                  <Companion shape="sun" pose="cheer" />
                </span>
              ) : (
                <SkillArt skill={skill} />
              )}
            </div>
            <h2 lang={finished ? undefined : lang}>
              {finished ? "Path complete!" : lessons[current].title}
            </h2>
            <p lang={finished ? undefined : lang}>
              {finished
                ? "You earned all three milestones. Replay a lesson or try another skill."
                : lessons[current].prompt}
            </p>
            <button className="pill" onClick={() => start(current, true)}>
              {finished
                ? "Practise again"
                : readyForPractice
                  ? "Continue practice"
                  : current
                    ? "Continue learning"
                    : "Start lesson"}
              <ArrowRight size={18} aria-hidden />
            </button>
            {readyForPractice && !finished && (
              <button
                className={styles.relisten}
                onClick={() => start(current)}
              >
                <Headphones size={17} aria-hidden />
                Replay podcast
              </button>
            )}
          </section>
          <div className={styles.badges} role="status">
            <div>
              <strong>{earned} of 3 milestones</strong>
              <p>
                {finished
                  ? "All badges earned"
                  : earned && completed % 2 === 0
                    ? course.milestones[earned - 1] + " earned!"
                    : "Next up · " + course.milestones[earned]}
              </p>
            </div>
            <div className={styles.medals} aria-hidden>
              {course.milestones.map((title, i) => {
                const Icon = i === 2 ? Trophy : i === 1 ? Medal : Star;
                return (
                  <span data-earned={earned > i} key={title}>
                    <Icon size={21} strokeWidth={2.4} />
                  </span>
                );
              })}
            </div>
          </div>
          <button className={"nav-link " + styles.switcher} onClick={onSkill}>
            <ArrowRightLeft size={17} aria-hidden />
            Change skill
          </button>
        </div>
      </div>
      <section className={styles.trail} aria-label="Lesson path">
        <div className={styles.heading}>
          <h2>Lesson path</h2>
          <span>
            {completed} of {lessonCount} complete
          </span>
        </div>
        <div
          role="progressbar"
          aria-label="Lessons completed"
          aria-valuemin={0}
          aria-valuemax={lessonCount}
          aria-valuenow={completed}
          className={styles.progress}
        >
          {lessons.map((_, i) => (
            <span key={i} data-filled={i < completed} />
          ))}
        </div>
        {course.milestones.map((title, unit) => {
          const offset = unit * 2;
          const won = earned > unit;
          return (
            <section
              key={title}
              className={styles.unit}
              data-won={won}
              aria-label={"Milestone " + (unit + 1)}
            >
              <div className={styles.ribbon}>
                <Companion
                  shape={friends[unit]}
                  pose={won ? "cheer" : unit === earned ? "guide" : "hint"}
                />
                <div>
                  <span>Milestone {unit + 1}</span>
                  <h3>{title}</h3>
                </div>
                <span className={styles.counter}>
                  {won ? (
                    <>
                      <Trophy size={16} aria-hidden />
                      Earned
                    </>
                  ) : (
                    Math.max(0, completed - offset) + " / 2"
                  )}
                </span>
              </div>
              <ol className={"roadmap " + styles.nodes} start={offset + 1}>
                {lessons.slice(offset, offset + 2).map((item, j) => {
                  const i = offset + j;
                  const done = i < completed;
                  const locked = i > completed;
                  const Icon = done
                    ? Check
                    : locked
                      ? LockKeyhole
                      : readyForPractice
                        ? Star
                        : Headphones;
                  return (
                    <li key={i}>
                      {j === 0 && (
                        <svg
                          className={styles.curve}
                          viewBox="0 0 200 100"
                          fill="none"
                          preserveAspectRatio="none"
                          aria-hidden
                        >
                          <path
                            d="M0 0 C0 93 200 7 200 100"
                            stroke={done ? "var(--teal)" : "#d7d5bf"}
                            strokeWidth="5"
                            strokeDasharray="2 11"
                            strokeLinecap="round"
                            vectorEffect="non-scaling-stroke"
                          />
                        </svg>
                      )}
                      <button
                        disabled={locked}
                        aria-current={i === completed ? "step" : undefined}
                        data-done={done}
                        onClick={() => start(i)}
                      >
                        <span className={styles.node}>
                          <Icon aria-hidden size={25} strokeWidth={2.7} />
                        </span>
                        <span className={styles.caption}>
                          <small>
                            Lesson {i + 1}{" "}
                            <span>
                              ·{" "}
                              {locked
                                ? "Locked"
                                : done
                                  ? "Completed"
                                  : readyForPractice
                                    ? "Practice"
                                    : "Up next"}
                            </span>
                          </small>
                          <strong lang={lang}>{item.title}</strong>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </section>
          );
        })}
      </section>
    </main>
  );
}
