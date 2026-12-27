"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { CheckCircle2, ChevronDown, Clock3, Coins, Send, X } from "lucide-react";
import { useLocale } from "./locale";
import { useWallet, claimWelcome, refreshCredits } from "./use-credits";
import { interviewLabels } from "@/lib/interview-copy";
import { voiceCreditsCopy } from "@/lib/voice-credits-copy";
import { claimCopy, requestCopy, walletCopy } from "@/lib/wallet-copy";
import type { CreditEntry, Wallet } from "@/lib/credits";
import { htmlLanguage } from "@/lib/languages";
import styles from "./credits.module.css";

function indiaTime(locale: string) {
  return new Intl.DateTimeFormat(htmlLanguage(locale), {
    timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit",
  });
}

export function Ledger({ history }: { history: CreditEntry[] }) {
  const { locale } = useLocale();
  const copy = { ...walletCopy[locale], interview: interviewLabels[locale].title, admin: claimCopy[locale].ledger };
  const date = indiaTime(locale);
  return <ol className={styles.ledger}>
    {history.map(({ at, delta, kind, question }, i) => (
      <li key={at + "-" + i}>
        <div>
          {copy[kind]}{question && " · " + voiceCreditsCopy[locale].question + " " + question}
          <small>{date.format(at)} IST</small>
        </div>
        <b data-earned={delta > 0}>{delta > 0 ? "+" : ""}{delta}</b>
      </li>
    ))}
  </ol>;
}

type CreditNotice = { kind: "welcome" } | { kind: "sent" | "claimed"; amount: number };

type CreditRequestProps = {
  wallet: Wallet;
  admin?: boolean;
  requestCredits: ReturnType<typeof useWallet>["requestCredits"];
  onNotice: (notice: CreditNotice) => void;
};

function CreditRequest({ wallet, admin, requestCredits, onNotice }: CreditRequestProps) {
  const { pending, remaining } = wallet;
  const { locale, t } = useLocale();
  const copy = requestCopy[locale];
  const claim = admin ? claimCopy[locale] : null;
  const [expanded, setExpanded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const lock = useRef(false);
  const attempt = useRef<{ amount: number; id: string } | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amount = Number(new FormData(event.currentTarget).get("amount"));
    if (lock.current || !Number.isInteger(amount) || amount < 1 || amount > remaining) return;
    lock.current = true;
    setBusy(true);
    setFailed(false);
    try {
      // Retrying after an uncertain network result must reuse the same ID.
      if (attempt.current?.amount !== amount) attempt.current = { amount, id: crypto.randomUUID() };
      const kind = await requestCredits(amount, attempt.current.id);
      if (kind) onNotice({ kind, amount });
      attempt.current = null;
      setExpanded(false);
    } catch {
      setFailed(true);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  if (!admin && pending) return <div className={styles.pending} data-credit-pending role="status">
    <Clock3 size={20} aria-hidden />
    <div>
      <strong>{copy.pending} · {pending.amount} LoopCredits</strong>
      <small>{copy.expires} {indiaTime(locale).format(pending.expiresAt)} IST</small>
    </div>
  </div>;
  if (!remaining) return <p className={styles.limit} data-credit-limit>{copy.limit}</p>;
  return <section className={styles.request}>
    <button className={styles.action} type="button" disabled={busy}
      aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
      <Coins size={18} aria-hidden />{claim?.title ?? copy.request}<ChevronDown size={17} aria-hidden />
    </button>
    {expanded && <form onSubmit={submit} aria-busy={busy}>
      <label>
        {claim?.amount ?? copy.amount}
        <select name="amount" defaultValue={remaining} disabled={busy}>
          {Array.from({ length: remaining }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
        </select>
      </label>
      <p>{claim?.hint ?? copy.review}</p>
      {failed && <p role="alert">{t("Please try again.")}</p>}
      <button type="submit" disabled={busy} className={styles.action}>
        {admin ? <Coins size={16} aria-hidden /> : <Send size={16} aria-hidden />}
        {busy ? t("Saving…") : claim?.submit ?? copy.send}
      </button>
    </form>}
  </section>;
}

function useCreditNotice() {
  const { locale } = useLocale();
  const messages = requestCopy[locale];
  const copy = walletCopy[locale];
  const [notice, setNotice] = useState<CreditNotice | null>(null);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 5000);
    return () => window.clearTimeout(timer);
  }, [notice]);
  const toast = notice && <div data-credit-toast={notice.kind} className={styles.toast}>
    {notice.kind === "welcome" ? <Coins size={23} aria-hidden /> : <CheckCircle2 size={22} aria-hidden />}
    <div role="status" aria-atomic="true">
      <strong>{notice.kind === "claimed"
        ? claimCopy[locale].added + " · +" + notice.amount
        : messages[notice.kind]}</strong>
      {notice.kind === "sent" && <p>{messages.review}</p>}
    </div>
    <button type="button" aria-label={copy.close} onClick={() => setNotice(null)}>
      <X size={17} aria-hidden />
    </button>
  </div>;
  return { toast, notice: notice?.kind, setNotice };
}

type RequestSource = Pick<ReturnType<typeof useWallet>, "wallet" | "id" | "admin" | "requestCredits"> & { low: boolean };

export function InlineCreditRequest({ wallet, id, admin, low, requestCredits }: RequestSource) {
  const { toast, setNotice } = useCreditNotice();
  if (!wallet) return null;
  return <>
    {toast && createPortal(<div className={styles.floating}>{toast}</div>, document.body)}
    {low && <CreditRequest key={id} wallet={wallet} admin={admin} requestCredits={requestCredits} onNotice={setNotice} />}
  </>;
}

export function CreditWallet() {
  const { locale } = useLocale();
  const { wallet, id, admin, requestCredits } = useWallet();
  const copy = walletCopy[locale];
  const dialog = useRef<HTMLDialogElement>(null);
  const claimed = useRef<string | null>(null);
  const { notice, setNotice, toast } = useCreditNotice();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!id || !wallet?.welcomePending || claimed.current === id) return;
    // Keep the original claim alive across Strict Mode's effect replay. Only
    // the tab granted the claim by the server may show the welcome message.
    claimed.current = id;
    void claimWelcome().then(show => {
      if (show && claimed.current === id) setNotice({ kind: "welcome" });
    }).catch(() => { if (claimed.current === id) claimed.current = null; });
  }, [id, wallet?.welcomePending, setNotice]);

  if (!wallet) return null;
  return <>
    {toast && (!open || notice === "welcome") && createPortal(
      <div className={styles.floating}>{toast}</div>, document.body,
    )}
    <button className={styles.balance} type="button" aria-haspopup="dialog"
      aria-label={wallet.balance + " LoopCredits"} title="LoopCredits"
      onClick={() => { dialog.current?.showModal(); setOpen(true); refreshCredits(); }}>
      <Coins size={16} aria-hidden />{wallet.balance}<small>LoopCredits</small>
    </button>
    <dialog aria-labelledby="wallet-title" ref={dialog} className={styles.wallet} onClose={() => setOpen(false)}>
      <div className={styles.walletHead}>
        <button type="button" aria-label={copy.close} onClick={() => dialog.current?.close()}><X size={19} aria-hidden /></button>
        <h2 id="wallet-title">LoopCredits</h2>
        <strong><Coins size={36} aria-hidden />{wallet.balance}</strong>
        <p>{copy.free} {wallet.free} · {copy.mock} {wallet.mock} · {copy.judge} {wallet.judge}</p>
      </div>
      <div className={styles.body}>
        <p>{copy.evaluation} · 1 LoopCredit</p>
        <p>{copy.voice} · {voiceCreditsCopy[locale].rate}</p>
        {!wallet.enabled && <p className={styles.notice}>{copy.paused}</p>}
        {open && notice !== "welcome" && toast}
        <CreditRequest key={id} wallet={wallet} admin={admin} requestCredits={requestCredits} onNotice={setNotice} />
        <h3>{copy.history}</h3>
        <Ledger history={wallet.history} />
      </div>
    </dialog>
  </>;
}
