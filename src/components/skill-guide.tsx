import { useLayoutEffect, useRef } from "react";
import { Check, Coins, X, type LucideIcon } from "lucide-react";
import { milestoneSize } from "@/lib/profile";
import { skillGuideCopy } from "@/lib/skill-guide";
import { interviewLabels } from "@/lib/interview-copy";
import { minimumCredits } from "@/lib/credits";
import { walletCopy } from "@/lib/wallet-copy";
import { useLocale } from "./locale";
import s from "./skill-guide.module.css";

type Level = {
  title: string;
  Icon: LucideIcon;
  passed: number;
  won: boolean;
};

type Props = {
  name: string;
  levels: Level[];
  hasCalls: boolean;
  admin?: boolean;
  canInterview: boolean;
  onClose: () => void;
};

export function SkillGuide({ name, levels, hasCalls, admin, canInterview, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { locale, t } = useLocale();
  const copy = skillGuideCopy[locale];
  const close = () => dialog.current?.close();

  useLayoutEffect(() => {
    dialog.current?.showModal();
  }, []);

  return (
    <dialog
      ref={dialog}
      className={s.dialog}
      aria-labelledby="guide-title guide-skill"
      onClose={onClose}
      onClick={event => { if (event.target === event.currentTarget) close(); }}
    >
      <div className={s.content}>
        <div className={s.bar}>
          <strong id="guide-skill">{name}</strong>
          <button type="button" aria-label={walletCopy[locale].close} onClick={close}>
            <X size={19} aria-hidden />
          </button>
        </div>
        <h2 id="guide-title">{copy.guide}</h2>
        <p>{admin ? t("As an admin, you can try any step. Testing ahead leaves your progress unchanged. Credits and API costs are still tracked.") : copy.intro}</p>
        <ol className={s.levels}>
          {levels.map(({ title, Icon, passed, won }, i) => (
            <li key={title} data-earned={won}>
              <span className={s.medal}><Icon size={21} strokeWidth={2.4} aria-hidden /></span>
              <div><strong>{copy.levels[i]}</strong><span>{title}</span></div>
              <b>{won ? <><Check size={15} aria-hidden />{t("Earned")}</> : passed + " / " + milestoneSize}</b>
            </li>
          ))}
        </ol>
        <p>{copy.badges}</p>
        <div className={s.credits}>
          <strong><Coins size={18} aria-hidden />LoopCredits</strong>
          <p>{hasCalls ? copy.voice : copy.free}</p>
          <p>{copy.skip}</p>
          <p>{interviewLabels[locale].title} · {minimumCredits.interview} LoopCredits · {canInterview ? interviewLabels[locale].optional : interviewLabels[locale].locked}</p>
        </div>
        <button type="button" className="pill" onClick={close}>{copy.close}</button>
      </div>
    </dialog>
  );
}
