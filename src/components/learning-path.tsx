"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import {
  ArrowLeft,
  ArrowRight,
  ArrowRightLeft,
  Check,
  LockKeyhole,
  ChevronRight,
  Focus,
  Languages,
  LogOut,
  Settings2,
  Timer,
} from "lucide-react";
import type { Profile, Skill } from "@/lib/profile";
import { account } from "@/lib/account-client";
import { Brand } from "./brand";
import { Companion } from "./companion";
import {
  firstLanguage,
  Schedule,
  SkillPicker,
  type Preferences,
} from "./choices";
import { SkillArt, skillById, languageNames } from "./skills";
import { Practice } from "./practice";
import { Technical } from "./technical";
import { Communication } from "./communication";
import { Sales } from "./sales";
import { salesLesson } from "@/lib/sales";

type View = "path" | "skill" | "settings" | "practice";

function EditPath({
  profile,
  preferred,
  view,
  close,
  save,
  busy,
  error,
}: {
  profile: Profile;
  preferred?: Skill;
  view: "skill" | "settings";
  close: () => void;
  save: (
    update: Pick<Profile, "skill" | "language" | "minutes">,
  ) => Promise<void>;
  busy: boolean;
  error: string;
}) {
  const [skill, setSkill] = useState(preferred ?? profile.skill);
  const [prefs, setPrefs] = useState<Preferences>({
    language: skill === profile.skill ? profile.language : firstLanguage(skill),
    minutes: profile.minutes,
  });
  const [editingSkill, setEditingSkill] = useState(view === "skill");
  function choose(next: Skill) {
    setSkill(next);
    setPrefs({
      ...prefs,
      language: next === profile.skill ? profile.language : firstLanguage(next),
    });
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (editingSkill) {
      setEditingSkill(false);
      window.scrollTo(0, 0);
      return;
    }
    if (prefs.language)
      void save({ minutes: prefs.minutes, language: prefs.language, skill });
  }
  return (
    <main className="flow-main">
      <div className="flow-shell" data-step={editingSkill ? 4 : 3}>
        <div className="flow-band">
          <button
            type="button"
            className="round-back"
            aria-label="Back"
            disabled={busy}
            onClick={
              view === "skill" && !editingSkill
                ? () => setEditingSkill(true)
                : close
            }
          >
            <ArrowLeft size={20} />
          </button>
          <strong>My path</strong>
        </div>
        <form className="sheet" onSubmit={submit}>
          <div className="step-in" key={editingSkill ? "skills" : "settings"}>
            <h1>{editingSkill ? "Change skill" : skillById(skill)?.name}</h1>
            <p>
              {editingSkill
                ? "Choose your next challenge."
                : "Progress is saved separately for each language."}
            </p>
            {editingSkill ? (
              <SkillPicker skill={skill} select={choose} />
            ) : (
              <Schedule skill={skill} value={prefs} onChange={setPrefs} />
            )}
          </div>
          {error && (
            <p role="alert" className="form-alert">
              {error}
            </p>
          )}
          <button
            className="pill advance"
            disabled={busy || (!editingSkill && !prefs.language)}
          >
            {busy ? "Saving…" : editingSkill ? "Continue" : "Save changes"}
            <ArrowRight size={18} aria-hidden />
          </button>
        </form>
      </div>
    </main>
  );
}

export function LearningPath({ preferred }: { preferred?: Skill }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [view, setView] = useState<View>(preferred ? "skill" : "path");
  const [lesson, setLesson] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();
  useEffect(() => {
    const ctrl = new AbortController();
    account(undefined, ctrl.signal)
      .then((p) => {
        if (!p) router.replace("/login");
        else setProfile(p);
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setError("Couldn’t load your learning path.");
      });
    return () => ctrl.abort();
  }, [router]);
  function open(next: View) {
    setError("");
    setView(next);
    window.scrollTo(0, 0);
    if (preferred) router.replace("/learn");
  }
  async function change(
    update?:
      | Pick<Profile, "skill" | "language" | "minutes">
      | { lesson: number; skill: Skill; language: Profile["language"] },
  ) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const p = await account(
        !update
          ? { action: "logout" }
          : "lesson" in update
            ? { action: "complete", ...update }
            : { action: "update", ...update },
      );
      if (p) {
        setProfile(p);
        open("path");
        setBusy(false);
      } else router.replace("/");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Please try again.");
      setBusy(false);
    }
  }
  if (!profile)
    return (
      <main className="flow-main">
        <p role="status">{error || "Loading your path…"}</p>
        {error && (
          <button className="pill" onClick={() => window.location.reload()}>
            Try again
          </button>
        )}
      </main>
    );
  const leave = () => open("path");
  function start(index: number) {
    setLesson(index);
    open("practice");
  }
  if (view === "practice") {
    const { skill, language } = profile;
    const complete = () => void change({ skill, language, lesson });
    const status = busy ? (
      <p className="save-status" role="status">
        Saving your progress…
      </p>
    ) : error ? (
      <p role="alert" className="save-status">
        {error}
      </p>
    ) : null;
    if (skill === "communication" && lesson === 2)
      return (
        <>
          {status}
          <Practice onBack={leave} onComplete={complete} />
        </>
      );
    return (
      <>
        {status}
        <header>
          <div className="site-bar wrap">
            <Brand />
            <button className="nav-link" onClick={leave}>
              <ArrowLeft size={17} aria-hidden />
              My path
            </button>
          </div>
        </header>
        {skill === "communication" ? (
          <Communication lesson={lesson} onComplete={complete} />
        ) : (
          <main className="lesson-main">
            {skill === "sales" ? (
              <Sales
                language={language}
                lesson={lesson}
                onComplete={complete}
              />
            ) : (
              <Technical
                skill={skill}
                language={language}
                lesson={lesson}
                onComplete={complete}
              />
            )}
          </main>
        )}
      </>
    );
  }
  const skill = skillById(profile.skill)!;
  const lessons = skill.lessons.map(([title, prompt], i) =>
    profile.skill === "sales"
      ? salesLesson(profile.language, i)
      : { title, prompt },
  );
  const finished = profile.completed === lessons.length;
  const lang =
    profile.skill === "sales"
      ? salesLesson(profile.language, 0).lang
      : undefined;
  const current = finished ? 0 : profile.completed;
  return (
    <div className="journey flow-bg">
      <header>
        <div className="site-bar wrap">
          <Brand />
          <button className="nav-link" disabled={busy} onClick={() => change()}>
            Log out <LogOut size={17} aria-hidden />
          </button>
        </div>
      </header>
      {view === "skill" || view === "settings" ? (
        <EditPath
          view={view}
          profile={profile}
          preferred={preferred}
          close={leave}
          save={change}
          busy={busy}
          error={error}
        />
      ) : (
        <main className="path-main">
          <div className="path-intro">
            <p>My path</p>
            <h1>Hi, {profile.name}!</h1>
            <Image src="/ride.svg" width={300} height={164} alt="" />
          </div>
          {error && (
            <p role="alert" className="form-alert">
              {error}
            </p>
          )}
          <div className="path-plan">
            <div className="path-title">
              <h2>Your learning plan</h2>
              <button
                className="round-back"
                aria-label="Practice settings"
                onClick={() => open("settings")}
              >
                <Settings2 size={20} />
              </button>
            </div>
            <div className="path-prefs">
              <span>
                <i>
                  <Timer size={21} aria-hidden />
                </i>
                <span>
                  Daily goal<strong>{profile.minutes} minutes</strong>
                </span>
              </span>
              <span>
                <i>
                  <Languages size={21} aria-hidden />
                </i>
                <span>
                  Language
                  <strong>{languageNames[profile.language]}</strong>
                </span>
              </span>
              <span>
                <i>
                  <Focus size={21} aria-hidden />
                </i>
                <span>
                  Focus
                  <strong>
                    {
                      {
                        job: "Job prep",
                        work: "Work skills",
                        explore: "Exploring",
                      }[profile.goal]
                    }
                  </strong>
                </span>
              </span>
            </div>
            <section className={"next-task tone-" + profile.skill}>
              {finished ? (
                <span className="skill-art">
                  <Companion shape="sun" pose="cheer" />
                </span>
              ) : (
                <SkillArt skill={profile.skill} />
              )}
              <div>
                <span>
                  {skill.name} &nbsp;·&nbsp;{" "}
                  {finished
                    ? "All lessons complete"
                    : "Lesson " + (current + 1) + " of " + lessons.length}
                </span>
                <h2 lang={finished ? undefined : lang}>
                  {finished ? "Path complete!" : lessons[current].title}
                </h2>
                <p lang={finished ? undefined : lang}>
                  {finished
                    ? "Revisit a lesson or choose another skill to keep practising."
                    : lessons[current].prompt}
                </p>
                <button className="pill" onClick={() => start(current)}>
                  {finished
                    ? "Practise again"
                    : current === 0
                      ? "Start practice"
                      : "Continue practice"}{" "}
                  <ArrowRight size={18} aria-hidden />
                </button>
              </div>
            </section>
            <div className="roadmap-heading">
              <h2>Lesson path</h2>
              <span>
                {profile.completed} of {lessons.length} complete
              </span>
            </div>
            <ol className="roadmap">
              {lessons.map((item, i) => (
                <li key={i}>
                  <button
                    lang={lang}
                    onClick={() => start(i)}
                    disabled={i > profile.completed}
                    aria-current={i === profile.completed ? "step" : undefined}
                  >
                    <span>
                      {i < profile.completed ? (
                        <Check size={17} aria-label="Completed" />
                      ) : (
                        i + 1
                      )}
                    </span>
                    {item.title}
                    {i > profile.completed ? (
                      <LockKeyhole size={16} aria-label="Locked" />
                    ) : (
                      <ChevronRight size={18} aria-hidden />
                    )}
                  </button>
                </li>
              ))}
            </ol>
            <button className="nav-link" onClick={() => open("skill")}>
              <ArrowRightLeft size={17} aria-hidden /> Change skill
            </button>
          </div>
        </main>
      )}
    </div>
  );
}
