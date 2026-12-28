"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { minimumCredits, type DebitFeature, type Wallet } from "@/lib/credits";
import type { SpokenLanguage } from "@/lib/profile";
import { voiceCreditsCopy } from "@/lib/voice-credits-copy";

type Details = { wallet: Wallet | null; id?: string; admin?: boolean };
const endpoint = "/api/account/credits";
const changed = "hunarloop:wallet";

export function refreshCredits() {
  window.dispatchEvent(new Event(changed));
  try {
    localStorage.setItem(changed, String(Date.now()));
  } catch { /* Private browsing may disable cross-tab updates. */ }
}

async function post(body: { action: "welcome" } | { amount: number; requestId: string }) {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) {
    if ([401, 409, 422].includes(response.status)) refreshCredits();
    throw new Error("Credit request unavailable.");
  }
  return response;
}

export async function claimWelcome() {
  const response = await post({ action: "welcome" });
  return (await response.json()).showWelcome === true;
}

export function useWallet() {
  const [details, setDetails] = useState<Details>({ wallet: null });
  const expiresAt = details.wallet?.pending?.expiresAt;
  const controller = useRef<AbortController | null>(null);
  const reload = useCallback(async () => {
    controller.current?.abort();
    const next = new AbortController();
    controller.current = next;
    try {
      const res = await fetch(endpoint, {
        cache: "no-store", signal: AbortSignal.any([next.signal, AbortSignal.timeout(10_000)]),
      });
      if (!res.ok) throw new Error();
      const value: Details = await res.json();
      if (next.signal.aborted) return;
      setDetails(value);
      return value;
    } catch {
      if (!next.signal.aborted) setDetails({ wallet: null });
    }
  }, []);
  useEffect(() => {
    function load() { void reload(); }
    function storage(e: StorageEvent) { if (e.key === changed) load(); }
    load();
    window.addEventListener(changed, load);
    window.addEventListener("focus", load);
    window.addEventListener("storage", storage);
    return () => {
      controller.current?.abort();
      window.removeEventListener(changed, load);
      window.removeEventListener("focus", load);
      window.removeEventListener("storage", storage);
    };
  }, [reload]);

  // Ask the server to check expiry even when the learner leaves this tab open.
  useEffect(() => {
    if (!expiresAt) return;
    const timer = window.setTimeout(refreshCredits, Math.max(1000, expiresAt - Date.now() + 250));
    return () => window.clearTimeout(timer);
  }, [expiresAt]);

  async function requestCredits(amount: number, requestId: string): Promise<"sent" | "claimed" | null> {
    const response = await post({ amount, requestId });
    const next: Details = await response.json();
    if (!next.wallet || next.id !== details.id) throw new Error("Wallet changed.");
    setDetails(next);
    refreshCredits();
    if (next.admin && !next.wallet.pending) return "claimed";
    return next.wallet.pending?.requestId === requestId ? "sent" : null;
  }

  return { ...details, requestCredits, reload };
}

function available(wallet: Wallet) {
  return wallet.spendable ?? wallet.balance;
}

export function usePaidStart(feature: DebitFeature, locale: SpokenLanguage, earnedInterview = false) {
  const { wallet, id, admin, reload, requestCredits } = useWallet();
  const [attempt, setAttempt] = useState(0);
  const [checking, setChecking] = useState(false);
  const hintId = useId();
  const minimum = feature === "interview" && earnedInterview ? 0 : minimumCredits[feature];
  const balance = wallet ? available(wallet) : 0;
  const low = !!wallet && balance < minimum;
  const canStart = !!wallet?.enabled && balance >= minimum;
  const copy = voiceCreditsCopy[locale];
  const requirement = feature === "evaluation" ? copy.evaluationLow : copy.low(minimum);
  const warning = low && attempt > 0;
  const message = (warning ? copy.insufficient + " " : "") + requirement + " " + copy.available + " · " + balance;

  function explain() {
    setAttempt(n => n + 1);
  }

  // Live calls perform this check atomically on Start. Feedback only bills
  // on its first provider request, so check again before opening the recorder.
  async function verifyFeedback() {
    if (!canStart || checking) return false;
    setChecking(true);
    try {
      const fresh = await reload();
      if (!fresh?.wallet || fresh.id !== id) return false;
      if (available(fresh.wallet) < minimum) {
        explain();
        return false;
      }
      return fresh.wallet.enabled;
    } finally {
      setChecking(false);
    }
  }

  return { wallet, id, admin, requestCredits, balance, low, canStart, hintId, message, warning, attempt, explain, checking, verifyFeedback };
}
