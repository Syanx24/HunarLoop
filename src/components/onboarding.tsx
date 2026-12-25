"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  BriefcaseBusiness,
  Compass,
  Eye,
  EyeOff,
  GraduationCap,
  Rocket,
  Search,
  Sparkles,
} from "lucide-react";
import type { Profile, Skill } from "@/lib/profile";
import { account } from "@/lib/account-client";
import { Brand } from "./brand";
import { Companion } from "./companion";
import {
  Choices,
  firstLanguage,
  LanguagePicker,
  SkillPicker,
  type Preferences,
} from "./choices";
import { skillById } from "./skills";

const roles = [
  { id: "student", label: "I’m a student", icon: BookOpen },
  { id: "graduate", label: "I recently graduated", icon: GraduationCap },
  { id: "working", label: "I’m working", icon: BriefcaseBusiness },
  { id: "other", label: "Something else", icon: Sparkles },
] as const;
const goals = [
  { id: "job", label: "Prepare for a new job", icon: Search },
  { id: "work", label: "Get better at my current job", icon: Rocket },
  { id: "explore", label: "Explore a new skill", icon: Compass },
] as const;
const steps = [
  [
    "Account",
    "Create your account",
    "Save your learning preferences on this computer.",
  ],
  ["About you", "What do you do?", "Pick the option that fits you best."],
  [
    "Your goal",
    "What brings you here?",
    "Choose your main reason for learning.",
  ],
  [
    "First skill",
    "What do you want to learn?",
    "Choose a skill to start your learning path.",
  ],
  ["Practice plan", "Set up your path", "Choose a language for your lessons."],
];

export function Onboarding({
  login = false,
  preferred,
}: {
  login?: boolean;
  preferred?: Skill;
}) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [role, setRole] = useState<Profile["role"]>();
  const [goal, setGoal] = useState<Profile["goal"]>();
  const [prefs, setPrefs] = useState<Preferences>({
    language: firstLanguage(preferred),
  });
  const [skill, setSkill] = useState(preferred);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const [label, title, hint] = steps[step];
  const last = step === steps.length - 1;
  const ready = [true, role, goal, skill, prefs.language][step];
  useEffect(() => {
    const ctrl = new AbortController();
    account(undefined, ctrl.signal)
      .then((profile) => {
        if (profile)
          router.replace(preferred ? "/learn?skill=" + preferred : "/learn");
      })
      .catch(() => {});
    return () => ctrl.abort();
  }, [router, preferred]);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [step]);

  function move(index: number) {
    setError("");
    setStep(index);
    setShow(false);
  }
  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || !ready) return;
    if (!login && !step && !name.trim())
      return setError("Enter your name to continue.");
    if (!login && !last) return move(step + 1);
    setBusy(true);
    setError("");
    try {
      if (login) await account({ action: "login", email, password });
      else if (role && goal && skill && prefs.language)
        await account({
          action: "signup",
          name,
          email,
          password,
          role,
          goal,
          language: prefs.language,
          skill,
        });
      else {
        move(0);
        setBusy(false);
        return;
      }
      setPassword("");
      router.replace("/learn");
    } catch (reason) {
      setBusy(false);
      if (!login) move(0);
      setError(reason instanceof Error ? reason.message : "Please try again.");
    }
  }
  return (
    <div className="journey flow-bg">
      <header>
        <div className="site-bar wrap">
          <Brand />
          <Link className="nav-link" href={login ? "/signup" : "/login"}>
            {login ? "Sign up" : "Log in"}
            <ArrowRight size={17} aria-hidden />
          </Link>
        </div>
      </header>
      <main className="flow-main">
        <div className="flow-shell" data-step={login ? "login" : step}>
          <div className="flow-band friendly-band">
            <Companion key={step} pose="peek" />
            {step === 0 ? (
              <Link href="/" className="round-back" aria-label="Back to home">
                <ArrowLeft size={19} />
              </Link>
            ) : (
              <button
                type="button"
                className="round-back"
                aria-label="Back"
                onClick={() => move(step - 1)}
                disabled={busy}
              >
                <ArrowLeft size={19} />
              </button>
            )}
            {login ? (
              <strong>Log in</strong>
            ) : (
              <>
                <div
                  className="step-track"
                  aria-label={"Step " + (step + 1) + " of " + steps.length}
                  role="progressbar"
                  aria-valuenow={step + 1}
                  aria-valuemax={steps.length}
                  aria-valuemin={1}
                >
                  {steps.map(([s], i) => (
                    <span key={s} data-active={i <= step} />
                  ))}
                </div>
                <strong>
                  {step + 1} / {steps.length}
                </strong>
              </>
            )}
          </div>
          <form className="sheet" onSubmit={handleSubmit} method="post">
            <div className="step-in" key={step}>
              <h1 tabIndex={-1} ref={heading}>
                {login ? "Welcome back" : last ? skillById(skill)?.name : title}
              </h1>
              <p>
                {login
                  ? "Log in to continue your practice."
                  : last && firstLanguage(skill)
                    ? "Your lessons and practice are ready in this language."
                    : hint}
              </p>
              {step === 0 && (
                <div className="fields">
                  {!login && (
                    <label>
                      Your name
                      <input
                        name="name"
                        required
                        maxLength={48}
                        autoComplete="name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="First name or nickname"
                      />
                    </label>
                  )}
                  <label>
                    Email address
                    <input
                      type="email"
                      name="email"
                      required
                      pattern=".+@.+\..+"
                      title="Use a full email address such as you@example.com"
                      maxLength={254}
                      autoComplete="username"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                    />
                  </label>
                  <div>
                    <label htmlFor="password">Password</label>
                    <div className="password-field">
                      <input
                        id="password"
                        name="password"
                        type={show ? "text" : "password"}
                        required
                        minLength={8}
                        maxLength={128}
                        autoComplete={
                          login ? "current-password" : "new-password"
                        }
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={
                          login
                            ? "Enter your password"
                            : "At least 8 characters"
                        }
                      />
                      <button
                        type="button"
                        aria-label={show ? "Hide password" : "Show password"}
                        onClick={() => setShow(!show)}
                      >
                        {show ? <EyeOff size={20} /> : <Eye size={20} />}
                      </button>
                    </div>
                  </div>
                </div>
              )}
              {step === 1 && (
                <Choices
                  label={label}
                  items={roles}
                  value={role}
                  select={setRole}
                />
              )}
              {step === 2 && (
                <Choices
                  label={label}
                  items={goals}
                  value={goal}
                  select={setGoal}
                />
              )}
              {step === 3 && (
                <SkillPicker
                  skill={skill}
                  select={(next) => {
                    setSkill(next);
                    setPrefs({ ...prefs, language: firstLanguage(next) });
                  }}
                />
              )}
              {last && skill && (
                <LanguagePicker
                  skill={skill}
                  value={prefs}
                  onChange={setPrefs}
                />
              )}
            </div>
            {error && (
              <p role="alert" className="form-alert">
                {error}
              </p>
            )}
            <button
              className="pill advance"
              type="submit"
              disabled={busy || !ready}
            >
              {busy
                ? "Saving…"
                : login
                  ? "Log in"
                  : last
                    ? "Create account"
                    : "Continue"}
              <ArrowRight size={19} aria-hidden />
            </button>
            {step === 0 && (
              <p className="account-switch">
                {login ? "New to HunarLoop?" : "Already have an account?"}{" "}
                <Link href={login ? "/signup" : "/login"}>
                  {login ? "Sign up" : "Log in"}
                </Link>
              </p>
            )}
          </form>
        </div>
      </main>
    </div>
  );
}
