"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, LogOut } from "lucide-react";
import type { Profile, Skill } from "@/lib/profile";
import { account } from "@/lib/account-client";
import { Brand } from "./brand";
import { Roadmap } from "./roadmap";
import { EpisodePlayer } from "./episode-player";
import {
  firstLanguage,
  LanguagePicker,
  SkillPicker,
  type Preferences,
} from "./choices";
import { skillById } from "./skills";
import { Practice } from "./practice";
import { Technical } from "./technical";
import { Communication } from "./communication";
import { Sales } from "./sales";

type View = "path" | "skill" | "settings" | "theory" | "practice";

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
  const pending = useRef<Promise<boolean> | null>(null);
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
  async function save(
    action: NonNullable<Parameters<typeof account>[0]>,
    next?: View,
  ) {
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
  const { skill, language, completed, readyForPractice } = profile;
  const leave = () => open("path");
  function start(index: number, resume = false) {
    if (index > completed || busy) return;
    pending.current = null;
    setLesson(index);
    open(
      resume && readyForPractice && index === completed ? "practice" : "theory",
    );
  }
  if (view === "practice") {
    // Save the first successful answer, even when the learner stays to read feedback.
    function pass() {
      if (lesson < completed || pending.current) return;
      pending.current = save({ action: "complete", skill, language, lesson });
    }
    async function back() {
      if (pending.current && !(await pending.current)) {
        pending.current = null;
        pass();
        if (!(await pending.current)) return;
      }
      leave();
    }
    const complete = () => void back();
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
          <Practice onBack={complete} onPass={pass} onComplete={complete} />
        </>
      );
    return (
      <>
        {status}
        <header>
          <div className="site-bar wrap">
            <Brand />
            <button className="nav-link" onClick={complete}>
              <ArrowLeft size={17} aria-hidden />
              My path
            </button>
          </div>
        </header>
        {skill === "communication" ? (
          <Communication onPass={pass} lesson={lesson} onComplete={complete} />
        ) : (
          <main className="lesson-main">
            {skill === "sales" ? (
              <Sales
                onPass={pass}
                language={language}
                lesson={lesson}
                onComplete={complete}
              />
            ) : (
              <Technical
                onPass={pass}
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
  return (
    <div className="journey flow-bg">
      <header>
        <div className="site-bar wrap">
          <Brand />
          {view === "theory" ? (
            <button className="nav-link" disabled={busy} onClick={leave}>
              <ArrowLeft size={17} aria-hidden />
              My path
            </button>
          ) : (
            <button
              className="nav-link"
              disabled={busy}
              onClick={() => void save({ action: "logout" })}
            >
              Log out <LogOut size={17} aria-hidden />
            </button>
          )}
        </div>
      </header>
      {view === "skill" || view === "settings" ? (
        <EditPath
          view={view}
          profile={profile}
          preferred={preferred}
          close={leave}
          save={async (update) => {
            await save({ action: "update", ...update }, "path");
          }}
          busy={busy}
          error={error}
        />
      ) : view === "theory" ? (
        <EpisodePlayer
          profile={profile}
          lesson={lesson}
          busy={busy}
          error={error}
          onPractice={() =>
            void save({ action: "theory", skill, language, lesson }, "practice")
          }
        />
      ) : (
        <Roadmap
          profile={profile}
          error={error}
          start={start}
          onSkill={() => open("skill")}
          onSettings={() => open("settings")}
        />
      )}
    </div>
  );
}
