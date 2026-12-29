"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { LoadingScreen } from "./loop-mark";
import { interviewLabels } from "@/lib/interview-copy";
import { translate } from "@/lib/interface-copy";
import { htmlLanguage } from "@/lib/languages";
import { activityCount, canOpenActivity, interviewEarned, milestoneSize, position, progressStats, spokenLanguages, treasureXP, type Profile, type Skill, type SpokenLanguage } from "@/lib/profile";
import { account } from "@/lib/account-client";
import { Brand } from "./brand";
import { Roadmap, isVoice } from "./roadmap";
import { EpisodePlayer } from "./episode-player";
import {
  AppLanguageChoices,
  firstLanguage,
  LanguagePicker,
  SkillPicker,
  type Preferences,
} from "./choices";
import { skillById } from "./skills";
import { PathLocale, useLocale } from "./locale";
import { practicePartner } from "@/lib/roleplay";
import { LiveRoleplay } from "./live-roleplay";
import { MiniActivity } from "./mini-activity";
import { Companion } from "./companion";
import { Technical } from "./technical";
import { Communication } from "./communication";
import { SupportButton } from "./support";
import { Sales } from "./sales";

type View = "path" | "skill" | "settings" | "activity" | "reward" | "interview";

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
  save: (update: Pick<Profile, "skill" | "language">, display?: SpokenLanguage) => Promise<void>;
  busy: boolean;
  error: string;
}) {
  const { t, locale } = useLocale();
  const [skill, setSkill] = useState(preferred ?? profile.skill);
  const [display, setDisplay] = useState(locale);
  const editDisplay = view === "settings" && (skill === "dsa" || skill === "aiml");
  const [prefs, setPrefs] = useState<Preferences>({
    language: skill === profile.skill ? profile.language : firstLanguage(skill),
  });
  const [editingSkill, setEditingSkill] = useState(view === "skill");
  const needsLanguage = editingSkill && skill !== "communication";
  function choose(next: Skill) {
    setSkill(next);
    setPrefs({
      ...prefs,
      language: next === profile.skill ? profile.language : firstLanguage(next),
    });
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (needsLanguage) {
      setEditingSkill(false);
      window.scrollTo(0, 0);
      return;
    }
    if (prefs.language) void save({ language: prefs.language, skill }, editDisplay ? display : undefined);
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
              <>
                <LanguagePicker skill={skill} value={prefs} onChange={setPrefs} />
                {editDisplay && <AppLanguageChoices value={display} onChange={setDisplay} />}
              </>
            )}
          </div>
          {error && (
            <p role="alert" className="form-alert">
              {error}
              <SupportButton variant="issue" category="lesson" context={{ errorCode: "progress_save" }} />
            </p>
          )}
          <button
            className="pill advance"
            disabled={busy || (!editingSkill && !prefs.language)}
          >
            {busy ? t("Saving…") : needsLanguage ? t("Continue") : t("Save changes")}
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
  const [loadError, setLoadError] = useState(false);
  const router = useRouter();
  useEffect(() => {
    const ctrl = new AbortController();
    account(undefined, ctrl.signal)
      .then((p) => {
        if (!p) router.replace("/login");
        else setProfile(p);
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setLoadError(true);
      });
    return () => ctrl.abort();
  }, [router]);
  if (!profile && !loadError) return <LoadingScreen label={t("Loading your path…")} />;
  if (!profile) return (
    <main className="flow-main">
      <p role="status">{t("Please try again.")}</p>
      <SupportButton variant="issue" category="lesson" allowGuest context={{ errorCode: "lesson_load" }} />
      <button className="pill" onClick={() => window.location.reload()}>{t("Try again")}</button>
    </main>
  );

  // Communication is fixed to English. Coding tracks use the app language.
  const pathLocale = profile.skill === "communication"
    ? "en"
    : spokenLanguages.find((code) => code === profile.language) ?? locale;
  return (
    <PathLocale locale={pathLocale} supportLocale={profile.skill === "communication" ? locale : pathLocale}>
      <LoadedPath profile={profile} setProfile={setProfile} preferred={preferred} />
    </PathLocale>
  );
}

function LoadedPath({ profile, setProfile, preferred }: {
  profile: Profile;
  setProfile: (profile: Profile) => void;
  preferred?: Skill;
}) {
  const { locale, setLocale, t } = useLocale();
  const router = useRouter();
  const [view, setView] = useState<View>(preferred ? "skill" : "path");
  const [step, setStep] = useState(0);
  const [extraCall, setExtraCall] = useState(false);
  const [reportLocale, setReportLocale] = useState<SpokenLanguage>();
  const [previousScore, setPreviousScore] = useState<number>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const queue = useRef(Promise.resolve(true));
  const newlyPassed = useRef(false);
  const retry = useRef<(() => Promise<boolean>) | null>(null);

  function open(next: View) {
    setError("");
    setView(next);
    if (next !== "path") window.scrollTo({ top: 0, behavior: "instant" });
    if (preferred) router.replace("/learn", { scroll: false });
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
      // Keep profile edit errors in the dialog alongside the unsaved draft.
      if (action.action === "editProfile") return false;
      setError(reason instanceof Error ? reason.message : "Please try again.");
      return false;
    } finally {
      setBusy(false);
    }
  }
  const logout = () => void save({ action: "logout" });
  const warning = error && (locale === "en" ? error : t("We could not save your progress."));
  const { skill, language } = profile;
  const lesson = Math.floor(step / 4);
  const within = step % milestoneSize;
  const unit = Math.floor(step / milestoneSize);
  const cursor = position(profile);
  const leave = () => open("path");
  function interview() {
    if (!busy) open("interview");
  }
  function start(index: number, call = false) {
    if (busy || !canOpenActivity(profile, index)) return;
    queue.current = Promise.resolve(true);
    retry.current = null;
    newlyPassed.current = false;
    setExtraCall(call);
    setPreviousScore(profile.journey?.scores[index]);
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
    if (advance && newlyPassed.current && within === 7 && progressStats(Math.max(cursor, step + 1), profile.journey?.skipped).earned[unit]) {
      open("reward");
      return;
    }
    const testingAhead = profile.admin && step > cursor;
    if (advance && (newlyPassed.current || testingAhead) && within < 7) {
      // State from the just-finished request may not have rendered yet.
      newlyPassed.current = false;
      retry.current = null;
      setExtraCall(false);
      setPreviousScore(profile.journey?.scores[step + 1]);
      setStep(step + 1);
      window.scrollTo(0, 0);
    } else leave();
  }
  async function skip() {
    if (busy) return;
    if (extraCall) { setExtraCall(false); return; }
    if (step < cursor) { leave(); return; }
    if (!await save({action:"activity", step, skill, language, result:"skip"})) return;
    if (step + 1 >= activityCount) { leave(); return; }
    newlyPassed.current = false;
    retry.current = null;
    setPreviousScore(undefined);
    setStep(step + 1);
    window.scrollTo(0, 0);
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
  const display = (inLesson && isCall) || view === "interview" ? reportLocale ?? locale : locale;
  const course = skillById(skill, locale)!;
  return (
    <div className="journey flow-bg">
      <header>
        <div className="site-bar wrap">
          <Brand />
          {(inLesson || view === "reward" || view === "interview") && (
            <button className="nav-link back-link" lang={htmlLanguage(display)} disabled={busy} onClick={view === "interview" ? leave : back}>
              <ArrowLeft size={17} aria-hidden />{translate(display, "My path")}
            </button>
          )}
        </div>
      </header>
      {view === "skill" || view === "settings" ? (
        <EditPath view={view} profile={profile} preferred={preferred} close={leave}
          save={async (update, display) => {
            if (await save({ action: "update", ...update }, "path") && display) setLocale(display);
          }}
          busy={busy} error={warning} />
      ) : view === "reward" ? (
        <main className="victory-card">
          <Companion shape="sun" pose="cheer" />
          <p>{t("Milestone")} {unit + 1} · {t("Completed")}</p>
          <h1>{course.milestones[unit]}</h1>
          <strong>{t("Milestone reward")} · +{treasureXP} XP</strong>
          {interviewEarned(profile) && (
            <button className="pill" onClick={interview}>
              {interviewLabels[locale].title} <ArrowRight size={18} aria-hidden />
            </button>
          )}
          <button className="pill" onClick={leave}>{t("Back to my path")} <ArrowRight size={18}/></button>
        </main>
      ) : view === "interview" ? (
        <LiveRoleplay interview profile={profile} onSkip={leave} onComplete={leave} onReportLocaleChange={setReportLocale} />
      ) : inLesson ? (
        <div key={step + ":" + extraCall} data-activity={step}>
          <div className="activity-meter">
            <span lang={htmlLanguage(display)}>{translate(display, "Milestone")} {unit + 1}</span>
            <progress value={within + 1} max={8} />
            <span>{within + 1} / 8</span>
          </div>
          {busy ? <p className="save-status" role="status">{t("Saving your progress…")}</p>
            : warning && <p role="alert" className="save-status">{warning}
              <SupportButton variant="issue" category="lesson" context={{ step, errorCode: "progress_save" }} />
            </p>}
          {isCall ? (
            <LiveRoleplay onSkip={skip} profile={profile} lesson={lesson} step={step} previousScore={previousScore}
              onReportLocaleChange={setReportLocale} onPass={pass} onMistake={miss} onComplete={() => void exit(true)} />
          ) : within === 2 ? (
            <EpisodePlayer onSkip={skip} profile={profile} lesson={lesson} busy={busy} error=""
              onPractice={() => { pass(); void exit(true); }} />
          ) : within === 3 || within === 6 ? (
            <>
              {within === 3 && (skill === "communication" || skill === "sales") &&
                <button className="pill bonus-call" disabled={busy} onClick={() => start(step, true)}>
                  {t("Live practice")} · {practicePartner(lesson)} <ArrowRight size={17} />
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
        <Roadmap profile={profile} onInterview={interview} error={warning} start={start} busy={busy} onLogout={logout}
          onSaveProfile={details => save({ action: "editProfile", ...details })}
          onSkill={() => open("skill")} onSettings={() => open("settings")} />
      )}
    </div>
  );
}
