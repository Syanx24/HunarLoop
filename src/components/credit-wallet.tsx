"use client";

import { useRef } from "react";
import Link from "next/link";
import { Coins, ShieldCheck, X } from "lucide-react";
import { useLocale } from "./locale";
import { MockCheckout } from "./mock-checkout";
import { useWallet, redeemMock, refreshCredits } from "./use-credits";
import { walletCopy } from "@/lib/wallet-copy";
import type { CreditEntry } from "@/lib/credits";
import { htmlLanguage } from "@/lib/languages";
import styles from "./credits.module.css";

export function Ledger({ history }: { history: CreditEntry[] }) {
  const { locale } = useLocale();
  const copy = walletCopy[locale];
  const date = new Intl.DateTimeFormat(htmlLanguage(locale), {
    timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit",
  });
  return <ol className={styles.ledger}>
    {history.map(({ at, delta, kind }, i) => (
      <li key={at + "-" + i}>
        <div>{copy[kind]}<small>{date.format(at)} IST</small></div>
        <b data-earned={delta > 0}>{delta > 0 ? "+" : ""}{delta}</b>
      </li>
    ))}
  </ol>;
}

export function CreditWallet() {
  const { locale } = useLocale();
  const { wallet, id, admin } = useWallet();
  const copy = walletCopy[locale];
  const dialog = useRef<HTMLDialogElement>(null);
  if (!wallet) return null;
  return <>
    <button className={styles.balance} type="button" aria-haspopup="dialog"
      aria-label={wallet.balance + " LoopCredits"} title="LoopCredits"
      onClick={() => { dialog.current?.showModal(); refreshCredits(); }}>
      <Coins size={16} aria-hidden />{wallet.balance}<small>LoopCredits</small>
    </button>
    <dialog aria-labelledby="wallet-title" ref={dialog} className={styles.wallet}>
      <div className={styles.walletHead}>
        <button type="button" aria-label={copy.close} onClick={() => dialog.current?.close()}><X size={19}/></button>
        <h2 id="wallet-title">LoopCredits</h2>
        <strong><Coins size={36}/>{wallet.balance}</strong>
        <p>{copy.free} {wallet.free}/9 · {copy.mock} {wallet.mock} · {copy.judge} {wallet.judge}</p>
      </div>
      <div className={styles.body}>
        <p>{copy.evaluation} · 1 &nbsp; / &nbsp; {copy.voice} · 3</p>
        {!wallet.enabled && <p className={styles.notice}>{copy.paused}</p>}
        <MockCheckout locale={locale} remaining={wallet.remaining} onConfirm={redeemMock}/>
        {admin && <Link className={styles.admin} href="/admin"><ShieldCheck size={17}/> Admin dashboard</Link>}
        <h3>{copy.history}</h3>
        <Ledger history={wallet.history}/>
        <small className={styles.id}>{copy.account} <code>{id}</code></small>
      </div>
    </dialog>
  </>;
}
