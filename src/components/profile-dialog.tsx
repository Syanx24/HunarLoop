import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  BookOpen, BriefcaseBusiness, Check, Copy, LayoutDashboard, LockKeyhole, LogOut, Pencil,
  ShieldCheck, Target, UserRound, X,
} from "lucide-react";
import { onboardingText } from "@/lib/entry-onboarding";
import type { Profile, ProfileDetails } from "@/lib/profile";
import { requestCopy, walletCopy } from "@/lib/wallet-copy";
import { useLocale } from "./locale";
import { SupportButton } from "./support";
import s from "./profile-dialog.module.css";

const roles = { student: 0, graduate: 1, working: 2, other: 3 } as const;
const goals = { job: 0, work: 1, explore: 2 } as const;

function AccountId({ id }: { id: string }) {
  const { locale, t } = useLocale();
  const value = useRef<HTMLElement>(null);
  const [status, setStatus] = useState<"copied" | "manual" | null>(null);

  useEffect(() => {
    if (!status) return;
    const timer = window.setTimeout(() => setStatus(null), 2500);
    return () => window.clearTimeout(timer);
  }, [status]);

  async function copyId() {
    try {
      await navigator.clipboard.writeText(id);
      setStatus("copied");
    } catch {
      // Let the user copy just the ID if browser clipboard access is blocked.
      if (value.current) window.getSelection()?.selectAllChildren(value.current);
      setStatus("manual");
    }
  }

  return (
    <div className={s.accountId}>
      <div>
        <div className={s.idLabel}>
          {walletCopy[locale].account}
          <span role="status">
            {status === "copied" ? t("Copied") : status === "manual" ? t("Copy manually") : ""}
          </span>
        </div>
        <code dir="ltr" ref={value}>{id}</code>
      </div>
      <button type="button" onClick={copyId} aria-label={t("Copy account ID")} title={t("Copy account ID")}>
        {status === "copied" ? <Check size={16} aria-hidden /> : <Copy size={15} aria-hidden />}
      </button>
    </div>
  );
}

type Props = {
  profile: Profile;
  unread: number;
  skillName: string;
  busy: boolean;
  error: string;
  onSave: (details: ProfileDetails) => Promise<boolean>;
  onLogout: () => void;
  onClose: () => void;
};

export function ProfileDialog({ profile, unread, skillName, busy, error, onSave, onLogout, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const pencil = useRef<HTMLButtonElement>(null);
  const [draft, setDraft] = useState<ProfileDetails | null>(null);
  const [issue, setIssue] = useState<"needName" | "retry" | null>(null);
  const { locale, t } = useLocale();
  const copy = onboardingText[locale];
  const isAdmin = profile.admin === true;
  const details = [
    { Icon: BriefcaseBusiness, label: copy.about[0], value: copy.roles[roles[profile.role]] },
    { Icon: Target, label: copy.goal[0], value: copy.goals[goals[profile.goal]] },
    { Icon: BookOpen, label: t("Current skill"), value: skillName },
  ];

  useLayoutEffect(() => {
    dialog.current?.showModal();
  }, []);

  function cancelEdit() {
    setDraft(null);
    setIssue(null);
    requestAnimationFrame(() => pencil.current?.focus());
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || busy) return;
    const name = draft.name.trim();
    if (!name) {
      setIssue("needName");
      event.currentTarget.querySelector("input")?.focus();
      return;
    }
    setIssue(null);
    if (await onSave({ ...draft, name })) cancelEdit();
    else setIssue("retry");
  }

  return (
    <dialog
      ref={dialog}
      className={s.profile}
      aria-labelledby="profile-heading"
      onClose={onClose}
      onCancel={event => {
        if (!draft) return;
        event.preventDefault();
        if (!busy) cancelEdit();
      }}
      onClick={event => { if (!busy && event.target === event.currentTarget) event.currentTarget.close(); }}
    >
      <div className={s.sheet}>
        <div className={s.top}>
          <h2 id="profile-heading">{t("My profile")}</h2>
          <button type="button" aria-label={walletCopy[locale].close} disabled={busy} onClick={() => dialog.current?.close()}>
            <X size={19} aria-hidden />
          </button>
        </div>
        {draft ? (
          <form className={s.editor} onSubmit={submit} aria-busy={busy}>
            <div className={s.locked}>
              <LockKeyhole size={18} aria-hidden />
              <div>{copy.email}<strong dir="ltr">{profile.email}</strong></div>
            </div>
            <label>
              {copy.name}
              <input
                autoFocus
                autoComplete="name"
                name="name"
                dir="auto"
                required
                maxLength={48}
                disabled={busy}
                value={draft.name}
                aria-invalid={issue === "needName"}
                onChange={event => {
                  setDraft({ ...draft, name: event.target.value });
                  setIssue(null);
                }}
              />
            </label>
            <label>
              {copy.about[0]}
              <select
                name="role"
                value={draft.role}
                disabled={busy}
                onChange={event => setDraft({ ...draft, role: event.target.value as Profile["role"] })}
              >
                {Object.entries(roles).map(([id, index]) => (
                  <option key={id} value={id}>{copy.roles[index]}</option>
                ))}
              </select>
            </label>
            <label>
              {copy.goal[0]}
              <select
                name="goal"
                value={draft.goal}
                disabled={busy}
                onChange={event => setDraft({ ...draft, goal: event.target.value as Profile["goal"] })}
              >
                {Object.entries(goals).map(([id, index]) => (
                  <option key={id} value={id}>{copy.goals[index]}</option>
                ))}
              </select>
            </label>
            {issue && <p role="alert" className="form-alert">{copy[issue]}</p>}
            <div className={s.actions}>
              <button type="button" onClick={cancelEdit} disabled={busy}>{t("Cancel")}</button>
              <button type="submit" className="pill" disabled={busy}>
                {busy ? t("Saving…") : t("Save changes")}
              </button>
            </div>
          </form>
        ) : (
          <>
            <div className={s.identity}>
              <UserRound size={24} aria-hidden />
              <div>
                <div className={s.nameRow}>
                  <strong dir="auto">{profile.name}</strong>
                  {isAdmin && (
                    <span className={s.adminBadge}>
                      <ShieldCheck size={13} aria-hidden />{t("Admin")}
                    </span>
                  )}
                </div>
                <p dir="ltr"><span className="sr-only">{copy.email} </span>{profile.email}</p>
              </div>
              <button
                ref={pencil}
                type="button"
                aria-label={t("Edit profile")}
                title={t("Edit profile")}
                disabled={busy}
                onClick={() => setDraft({ name: profile.name, role: profile.role, goal: profile.goal })}
              >
                <Pencil size={16} aria-hidden />
              </button>
              {profile.accountId && <AccountId id={profile.accountId} />}
            </div>
            <dl className={s.details}>
              {details.map(({ Icon, label, value }) => (
                <div key={label}>
                  <dt><Icon size={18} aria-hidden />{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
            {error && <p role="alert" className="form-alert">{error}</p>}
            {isAdmin && (
              <Link href="/admin" className={s.dashboard}>
                <LayoutDashboard size={18} aria-hidden />{requestCopy[locale].admin}
              </Link>
            )}
            <SupportButton variant="profile" unread={unread} disabled={busy} />
            <button type="button" className="pill" onClick={onLogout} disabled={busy}>
              {t("Log out")} <LogOut size={18} aria-hidden />
            </button>
          </>
        )}
      </div>
    </dialog>
  );
}
