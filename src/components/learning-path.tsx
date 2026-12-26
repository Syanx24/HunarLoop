"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, LogOut } from "lucide-react";
import { activityCount, milestoneSize, position, treasureXP, type Profile, type Skill } from "@/lib/profile";
import { account } from "@/lib/account-client";
import { Brand } from "./brand";
import { Roadmap, isVoice } from "./roadmap";
import { EpisodePlayer } from "./episode-player";
import {
  firstLanguage,
  LanguagePicker,
  SkillPicker,
  type Preferences,
} from "./choices";
import { skillById } from "./skills";
import { LanguagePicker as DisplayLanguage, useLocale } from "./locale";
import { LiveRoleplay } from "./live-roleplay";
import { MiniActivity } from "./mini-activity";
import { Companion } from "./companion";
import { Technical } from "./technical";
import { Communication } from "./communication";
import { Sales } from "./sales";

type View = "path" | "skill" | "settings" | "activity" | "reward";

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
  save: (update: Pick<Profile, "skill" | "language">) => Promise<void>;
  busy: boolean;
  error: string;
}) {
  const { t, locale } = useLocale();
  const [skill, setSkill] = useState(preferred ?? profile.skill);
  const [prefs, setPrefs] = useState<Preferences>({
    language: skill === profile.skill ? profile.language : firstLanguage(skill),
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
    if (prefs.language) void save({ language: prefs.language, skill });
  }
  return (
    <main className="flow-main">
      <div className="flow-shell" data-step={editingSkill ? 4 : 3}>
        <div className="flow-band">
          <button
            type="button"
            className="round-back"
            aria-label={t("Back")}
            disabled={busy}
            onClick={
              view === "skill" && !editingSkill
                ? () => setEditingSkill(true)
                : close
            }
          >
            <ArrowLeft size={20} />
          </button>
          <strong>{t("My path")}</strong>
        </div>
        <form className="sheet" onSubmit={submit}>
          <div className="step-in" key={editingSkill ? "skills" : "settings"}>
            <h1>{editingSkill ? t("Change skill") : skillById(skill, locale)?.name}</h1>
            <p>
              {editingSkill
                ? t("Choose your next challenge.")
                : t("Progress is saved separately for each language.")}
            </p>
            {editingSkill ? (
              <SkillPicker skill={skill} select={choose} />
            ) : (
              <LanguagePicker skill={skill} value={prefs} onChange={setPrefs} />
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
            {busy ? t("Saving…") : editingSkill ? t("Continue") : t("Save changes")}
            <ArrowRight size={18} aria-hidden />
          </button>
        </form>
      </div>
    </main>
  );
}


export function LearningPath({ preferred }: { preferred?: Skill }) {
  const { locale, t } = useLocale();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [view, setView] = useState<View>(preferred ? "skill" : "path");
  const [step, setStep] = useState(0);
  const [extraCall, setExtraCall] = useState(false);
  const [previousScore, setPreviousScore] = useState<number>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const queue = useRef(Promise.resolve(true));
  const newlyPassed = useRef(false);
  const retry = useRef<(() => Promise<boolean>) | null>(null);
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
  async function save(action: NonNullable<Parameters<typeof account>[0]>, next?: View) {
    setBusy(true);
    setError("");
    try {
      const p = await account(action);
      if (!p) {
        router.replace(action.action === "logout" ? "/" : "/login");
        return false;
      }
      setProfile(p);
      if (next) open(next);
      return true;
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Please try again.");
      return false;
    } finally {
      setBusy(false);
    }
  }
  const warning = error && (locale === "en" ? error : t("We could not save your progress."));
  if (!profile) return (
    <main className="flow-main">
      <p role="status">{error ? t("Please try again.") : t("Loading your path…")}</p>
      {error && <button className="pill" onClick={() => window.location.reload()}>{t("Try again")}</button>}
    </main>
  );
  const { skill, language } = profile;
  const lesson = Math.floor(step / 4);
  const within = step % milestoneSize;
  const unit = Math.floor(step / milestoneSize);
  const cursor = position(profile);
  const leave = () => open("path");
  function start(index: number, call = false) {
    if (index > cursor || index >= activityCount || busy) return;
    queue.current = Promise.resolve(true);
    retry.current = null;
    newlyPassed.current = false;
    setExtraCall(call);
    setPreviousScore(profile?.journey?.scores[index]);
    setStep(index);
    open("activity");
  }
  // A quick retry may finish before its mistake has been written.
  // Keep writes in order and wait for the last save before moving ahead.
  function record(result: "pass" | "miss", score?: number) {
    if (extraCall) return;
    if (result === "pass" && step === cursor) newlyPassed.current = true;
    const run = () => save({ action: "activity", step, skill, language, result, score });
    retry.current = run;
    queue.current = queue.current.then(run);
  }
  async function exit(advance: boolean) {
    if (!(await queue.current) && retry.current) {
      queue.current = retry.current();
      if (!(await queue.current)) return;
    }
    if (advance && newlyPassed.current && within === 7) {
      open("reward");
      return;
    }
    if (advance && newlyPassed.current && within < 7) {
      // State from the just-finished request may not have rendered yet.
      newlyPassed.current = false;
      retry.current = null;
      setExtraCall(false);
      setPreviousScore(profile?.journey?.scores[step + 1]);
      setStep(step + 1);
      window.scrollTo(0, 0);
    } else leave();
  }
  const back = () => void exit(false);
  const pass = (score?: number) => record("pass", score);
  const miss = (score?: number) => record("miss", score);
  const exercise = {
    onPass: () => pass(), onMistake: () => miss(),
    onComplete: within === 7 ? () => void exit(true) : back,
  };
  const inLesson = view === "activity";
  const isCall = extraCall || isVoice(profile, step);
  const course = skillById(skill, locale)!;
  return (
    <div className="journey flow-bg">
      <header>
        <div className="site-bar wrap">
          <Brand />
          <DisplayLanguage />
          {inLesson || view === "reward" ? (
            <button className="nav-link" disabled={busy} onClick={back}>
              <ArrowLeft size={17} aria-hidden />{t("My path")}
            </button>
          ) : (
            <button className="nav-link" disabled={busy} onClick={() => void save({ action: "logout" })}>
              {t("Log out")} <LogOut size={17} aria-hidden />
            </button>
          )}
        </div>
      </header>
      {view === "skill" || view === "settings" ? (
        <EditPath view={view} profile={profile} preferred={preferred} close={leave}
          save={async (update) => { await save({ action: "update", ...update }, "path"); }}
          busy={busy} error={warning} />
      ) : view === "reward" ? (
        <main className="victory-card">
          <Companion shape="purple" pose="cheer" />
          <p>{t("Milestone")} {unit + 1} · {t("Completed")}</p>
          <h1>{course.milestones[unit]}</h1>
          <strong>{t("Milestone reward")} · +{treasureXP} XP</strong>
          <button className="pill" onClick={leave}>{t("Back to my path")} <ArrowRight size={18}/></button>
        </main>
      ) : inLesson ? (
        <div key={step + ":" + extraCall} data-activity={step}>
          <div className="activity-meter">
            <span>{t("Milestone")} {unit + 1}</span>
            <progress value={within + 1} max={8} />
            <span>{within + 1} / 8</span>
          </div>
          {busy ? <p className="save-status" role="status">{t("Saving your progress…")}</p>
            : warning && <p role="alert" className="save-status">{warning}</p>}
          {isCall ? (
            <LiveRoleplay profile={profile} lesson={lesson} previousScore={previousScore}
              onPass={pass} onMistake={miss} onComplete={() => void exit(true)} />
          ) : within === 2 ? (
            <EpisodePlayer profile={profile} lesson={lesson} busy={busy} error=""
              onPractice={() => { pass(); void exit(true); }} />
          ) : within === 3 || within === 6 ? (
            <>
              {within === 3 && (skill === "communication" || skill === "sales") &&
                <button className="pill bonus-call" disabled={busy} onClick={() => start(step, true)}>
                  {t("Live practice")} · {unit === 1 ? "Sayan" : "Parthi"} <ArrowRight size={17} />
                </button>}
              {skill === "communication" ? (
                <Communication {...exercise} lesson={lesson} />
              ) : (
                <main className="lesson-main">
                  {skill === "sales" ? (
                    <Sales {...exercise} language={language} lesson={lesson} />
                  ) : (
                    <Technical {...exercise} skill={skill} language={language} lesson={lesson} />
                  )}
                </main>
              )}
            </>
          ) : (
            <main className="lesson-main">
              <MiniActivity profile={profile} step={step} onPass={() => pass()} onMistake={() => miss()} onComplete={() => void exit(true)} />
            </main>
          )}
        </div>
      ) : (
        <Roadmap profile={profile} error={warning} start={start}
          onSkill={() => open("skill")} onSettings={() => open("settings")} />
      )}
    </div>
  );
}
