"use client";

import { useEffect, useState } from "react";
import type { Wallet } from "@/lib/credits";

type Details = { wallet: Wallet | null; id?: string; admin?: boolean };
const endpoint = "/api/account/credits";
const changed = "hunarloop:wallet";

export function refreshCredits() {
  window.dispatchEvent(new Event(changed));
  try {
    localStorage.setItem(changed, String(Date.now()));
  } catch { /* Private browsing may disable cross-tab updates. */ }
}

export function useWallet() {
  const [details, setDetails] = useState<Details>({wallet: null});
  useEffect(() => {
    let controller: AbortController | undefined;
    function load() {
      controller?.abort();
      const next = new AbortController();
      controller = next;
      fetch(endpoint, { cache: "no-store", signal: next.signal })
        .then(async res => {
          if (!res.ok) throw new Error();
          const value = await res.json();
          if (!next.signal.aborted) setDetails(value);
        })
        .catch(() => { if (!next.signal.aborted) setDetails({wallet:null}); });
    }
    function storage(e: StorageEvent) { if (e.key === changed) load(); }
    load();
    window.addEventListener(changed, load);
    window.addEventListener("focus", load);
    window.addEventListener("storage", storage);
    return () => {
      controller?.abort();
      window.removeEventListener(changed, load);
      window.removeEventListener("focus", load);
      window.removeEventListener("storage", storage);
    };
  }, []);
  return details;
}

export function useCredits() {
  return useWallet().wallet;
}

export async function redeemMock(amount: number, requestId: string) {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {"Content-Type":"application/json"},
    body: JSON.stringify({amount, requestId}),
    signal: AbortSignal.timeout(10000),
  });
  refreshCredits();
  if (!response.ok) throw new Error("Mock credit request failed.");
}
