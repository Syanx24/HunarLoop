"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Coins, Sparkles, X } from "lucide-react";
import { htmlLanguage } from "@/lib/languages";
import { checkoutText } from "@/lib/mock-checkout-copy";
import type { SpokenLanguage } from "@/lib/profile";
import s from "./mock-checkout.module.css";

type Props = {
  locale: SpokenLanguage;
  remaining: number;
  onConfirm: (amount: number, requestId: string) => Promise<void>;
};

export function MockCheckout({ locale, remaining, onConfirm }: Props) {
  const t = checkoutText[locale];
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const request = useRef<{ amount: number; id: string } | null>(null);
  const submitting = useRef(false);
  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState(3);
  const [state, setState] = useState<"ready" | "pending" | "failed" | "success">("ready");
  const limit = Number.isInteger(remaining) ? Math.max(0, Math.min(10, remaining)) : 0;
  const amount = Math.min(choice, limit);
  const pending = state === "pending";
  const success = state === "success";

  useEffect(() => {
    if (open) dialog.current?.showModal();
  }, [open]);

  async function confirm() {
    if (!amount || submitting.current || success) return;
    submitting.current = true;
    setState("pending");
    try {
      // Retry with the same ID if the server applied the grant but the response was lost.
      if (request.current?.amount !== amount) {
        request.current = { amount, id: crypto.randomUUID() };
      }
      await onConfirm(amount, request.current.id);
      request.current = null;
      setChoice(amount);
      setState("success");
    } catch {
      setState("failed");
    } finally {
      submitting.current = false;
    }
  }

  return (
    <>
      <button type="button" className={s.trigger} disabled={!limit}
        aria-haspopup="dialog" onClick={() => {
          setState("ready");
          setChoice(request.current?.amount ?? 3);
          setOpen(true);
        }}>
        <Coins size={17} aria-hidden />
        {limit ? t.open : t.exhausted}
      </button>
      {open && createPortal(
        <dialog ref={dialog} lang={htmlLanguage(locale)} className={s.dialog}
          aria-labelledby={id} aria-describedby={id + "-note"}
          onClose={() => setOpen(false)}
          onCancel={(event) => { if (pending) event.preventDefault(); }}
          onClick={(event) => {
            event.stopPropagation();
            if (!pending && event.target === event.currentTarget) dialog.current?.close();
          }}>
          <div className={s.sheet}>
            <button type="button" className={s.close} disabled={pending} aria-label={t.close}
              onClick={() => dialog.current?.close()}><X size={20} aria-hidden /></button>
            <div className={s.art} data-done={success} aria-hidden>
              <Sparkles size={25} />
              <span>{success ? <Check size={34} /> : <Coins size={33} />}</span>
              <Sparkles size={18} />
            </div>
            <h2 id={id} aria-live="polite">{success ? t.success : t.open}</h2>
            <p id={id + "-note"} className={s.note}>{t.note}</p>
            {success || !limit ? (
              <>
                <strong className={s.receipt} role="status">
                  {success ? "+" + choice + " LoopCredits" : t.exhausted}
                </strong>
                <button type="button" className={s.action} onClick={() => dialog.current?.close()}>
                  {t.close}
                </button>
              </>
            ) : (
              <>
                <fieldset disabled={pending} className={s.amounts}>
                  <legend>{t.remaining} <strong>{limit}/10</strong></legend>
                  <div className={s.grid}>
                    {Array.from({ length: limit }, (_, index) => index + 1).map((n) => (
                      <label key={n}>
                        <input type="radio" name={id} value={n} checked={n === amount}
                          onChange={() => { setChoice(n); setState("ready"); }} />
                        <span>{n}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
                {state === "failed" && <p className={s.failure} role="alert">{t.failed}</p>}
                <button type="button" className={s.action} onClick={confirm} disabled={pending}>
                  {pending ? t.pending : <><span>{t.add} · +{amount}</span><span>₹0</span></>}
                </button>
              </>
            )}
          </div>
        </dialog>,
        document.body,
      )}
    </>
  );
}
