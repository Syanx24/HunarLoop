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
import { skillCards } from "./skills";
import { LanguagePicker as AppLanguagePicker, useLocale } from "./locale";
import { accountIssue, onboardingText, type AccountIssue } from "@/lib/entry-onboarding";
import styles from "./entry.module.css";

export function Onboarding({
  login = false,
  preferred,
}: {
  login?: boolean;
  preferred?: Skill;
}) {
  const { locale } = useLocale();
  const t = onboardingText[locale];
  const steps = [t.account, t.about, t.goal, t.skill, t.path];
  const roles = [
    { id: "student", label: t.roles[0], icon: BookOpen },
    { id: "graduate", label: t.roles[1], icon: GraduationCap },
    { id: "working", label: t.roles[2], icon: BriefcaseBusiness },
    { id: "other", label: t.roles[3], icon: Sparkles },
  ] as const;
  const goals = [
    { id: "job", label: t.goals[0], icon: Search },
    { id: "work", label: t.goals[1], icon: Rocket },
    { id: "explore", label: t.goals[2], icon: Compass },
  ] as const;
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
  const [error, setError] = useState<AccountIssue>();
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
    setError(undefined);
    setStep(index);
    setShow(false);
  }
  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || !ready) return;
    if (!login && !step && !name.trim())
      return setError("needName");
    if (!login && !last) return move(step + 1);
    setBusy(true);
    setError(undefined);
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
      setError(accountIssue(reason));
    }
  }
  return (
    <div className={"journey flow-bg " + styles.page} data-entry-locale={locale}>
      <header>
        <div className="site-bar wrap">
          <Brand />
          <div className="access">
            <AppLanguagePicker />
            <Link className="nav-link" href={login ? "/signup" : "/login"}>
              {login ? t.signup : t.login}
              <ArrowRight size={17} aria-hidden />
            </Link>
          </div>
        </div>
      </header>
      <main className="flow-main">
        <div className="flow-shell" data-step={login ? "login" : step}>
          <div className="flow-band friendly-band">
            <Companion key={step} pose="peek" />
            {step === 0 ? (
              <Link href="/" className="round-back" aria-label={t.home}>
                <ArrowLeft size={19} />
              </Link>
            ) : (
              <button
                type="button"
                className="round-back"
                aria-label={t.back}
                onClick={() => move(step - 1)}
                disabled={busy}
              >
                <ArrowLeft size={19} />
              </button>
            )}
            {login ? (
              <strong>{t.login}</strong>
            ) : (
              <>
                <div
                  className="step-track"
                  aria-label={t.step + " " + (step + 1) + " / " + steps.length}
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
                {login
                  ? t.welcome
                  : last
                    ? skillCards(locale).find((item) => item.id === skill)?.name
                    : title}
              </h1>
              <p>
                {login
                  ? t.loginHint
                  : last && firstLanguage(skill)
                    ? t.ready
                    : hint}
              </p>
              {step === 0 && (
                <div className="fields">
                  {!login && (
                    <label>
                      {t.name}
                      <input
                        name="name"
                        required
                        maxLength={48}
                        autoComplete="name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder={t.yourName}
                      />
                    </label>
                  )}
                  <label>
                    {t.email}
                    <input
                      type="email"
                      name="email"
                      required
                      pattern=".+@.+\..+"
                      title={t.email + " · you@example.com"}
                      maxLength={254}
                      autoComplete="username"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                    />
                  </label>
                  <div>
                    <label htmlFor="password">{t.password}</label>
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
                        placeholder={login ? t.enter : t.length}
                      />
                      <button
                        type="button"
                        aria-label={show ? t.hide : t.show}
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
                {t[error]}
              </p>
            )}
            <button
              className="pill advance"
              type="submit"
              disabled={busy || !ready}
            >
              {busy
                ? t.save
                : login
                  ? t.login
                  : last
                    ? t.create
                    : t.next}
              <ArrowRight size={19} aria-hidden />
            </button>
            {step === 0 && (
              <p className="account-switch">
                {login ? t.newUser : t.existing}{" "}
                <Link href={login ? "/signup" : "/login"}>
                  {login ? t.signup : t.login}
                </Link>
              </p>
            )}
          </form>
        </div>
      </main>
    </div>
  );
}
