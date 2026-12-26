"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CircleStop, Coins, RefreshCw, ShieldCheck } from "lucide-react";
import { Ledger } from "@/components/credit-wallet";
import { refreshCredits } from "@/components/use-credits";
import type { CreditReport } from "@/lib/credits";
import s from "./admin.module.css";

const uri = "/api/account/credits/admin";
const money = new Intl.NumberFormat("en-IN", {style:"currency", currency:"INR", maximumFractionDigits:4});
const names = {voice:"Live calls", evaluation:"Custom feedback", podcast:"Podcasts"};

export default function Admin() {
  const [report, setReport] = useState<CreditReport>();
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState("");
  const [filter, setFilter] = useState("");
  const [selected, setSelected] = useState("");
  const counter = useRef(0);
  const update = useCallback(async (change?: object) => {
    const sequence = ++counter.current;
    try {
      const result = await fetch(uri, {
        cache: "no-store", signal: AbortSignal.timeout(10000),
        ...(change && { method: "POST", body: JSON.stringify(change), headers: {"Content-Type":"application/json"} }),
      });
      if (!result.ok) throw new Error(result.status === 403 ? "Administrator access required." : "Unable to load or update limits. Refresh to check.");
      const data = await result.json();
      if (sequence !== counter.current) return;
      setReady(data.configured);
      setReport(data.report);
      if (change) refreshCredits();
      setMessage(change ? "Saved." : "");
    } catch (error) {
      if (sequence !== counter.current) return;
      setReport(undefined);
      setMessage(error instanceof Error ? error.message : "Try again.");
    } finally {
      if (sequence === counter.current) setBusy(false);
    }
  }, []);
  function submit(change?: object) {
    setBusy(true);
    setMessage("");
    void update(change);
  }

  useEffect(() => {
    function clear() { counter.current++; setReport(undefined); }
    function check() { void update(); }
    // Cancel the initial refresh if navigation or the Strict Mode remount wins.
    const frame = window.requestAnimationFrame(check);
    window.addEventListener("pagehide", clear);
    window.addEventListener("focus", check);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("pagehide", clear);
      window.removeEventListener("focus", check);
    };
  }, [update]);

  const person = report?.users.find(user => user.id === selected);
  const active = report && report.enabled && ready && report.dailyLimit > report.spentToday;
  return <main className={s.page}>
    <header><Link href="/learn"><ArrowLeft size={18}/> My path</Link>
      <button disabled={busy} onClick={() => submit()}><RefreshCw size={16}/> Refresh</button>
    </header>
    <p role="status">{message || (busy ? "Checking access…" : "")}</p>
    {report && <>
      <section className={s.intro}>
        <b><ShieldCheck size={18}/> Private · {report.day} IST</b>
        <h1>LoopCredits</h1>
        <p>Estimated Sarvam spend, excluding GST. Unconfirmed requests count at their reserved cost. Check the provider invoice for actual charges.</p>
      </section>
      <section className={s.metrics}>
        {[
          ["Registered learners", report.users.length], ["Credits available", report.available],
          ["Credits used", report.consumed], ["Spent today", money.format(report.spentToday)],
          ["Spent this month", money.format(report.spentMonth)],
          ["Podcast replays this month", report.cacheHits],
        ].map(([title, value]) => <div key={title}><p>{title}</p><strong>{value}</strong></div>)}
      </section>
      <div className={s.split}>
        <section>
          <h2>Daily API budget</h2>
          <p>{!report.enabled ? "Paused" : !ready ? "Sarvam key unavailable" : active ? "Enabled" : "Daily limit reached"} · Resets at midnight in India</p>
          <progress max={report.dailyLimit || 1} value={report.spentToday}/>
          <strong>{money.format(Math.max(0, report.dailyLimit - report.spentToday))} remaining of {money.format(report.dailyLimit)}</strong>
          <form key={report.dailyLimit} onSubmit={event => {
            event.preventDefault();
            const amount = Number(new FormData(event.currentTarget).get("limit"));
            submit({action:"configure", dailyLimit:amount, enabled:true});
          }}>
            <label>Limit per day (₹)<input name="limit" required type="number" min="0.01" step="0.01" max="100000" defaultValue={report.dailyLimit || ""}/></label>
            <button disabled={busy}>{report.enabled ? "Save limit" : "Save and enable"}</button>
          </form>
          <button className={s.stop} disabled={busy || !report.enabled}
            onClick={() => submit({action:"configure", dailyLimit:report.dailyLimit, enabled:false})}>
            <CircleStop size={18}/> Stop new paid requests
          </button>
        </section>
        <section>
          <h2>Spend by feature</h2>
          <div className={s.line}><b>Feature</b><b>Today</b><b>Month</b></div>
          {report.features.map(item => <div className={s.line} key={item.feature}>
            <span>{names[item.feature]}</span><b>{money.format(item.spentToday)}</b><b>{money.format(item.spentMonth)}</b>
          </div>)}
          <div className={s.line}><span>Saved by cache</span><b>{money.format(report.savingsToday)}</b><b>{money.format(report.savingsMonth)}</b></div>
        </section>
      </div>
      <section>
        <h2>Accounts</h2>
        <p>Choose a learner by the account ID shown in their wallet.</p>
        <input aria-label="Filter by account ID" type="search" placeholder="Account ID" value={filter} onChange={e => setFilter(e.target.value.trim().toLowerCase())}/>
        <div className={s.split}>
          <div className={s.accounts}>
            {report.users.filter(u => u.id.includes(filter)).map(user => (
              <button aria-pressed={selected === user.id} key={user.id} onClick={() => setSelected(user.id)}>
                <code>{user.id}</code><b><Coins size={15}/>{user.balance}</b>
              </button>
            ))}
          </div>
          {person && <div key={person.id} className={s.details}>
            <code>{person.id}</code>
            <h3>{person.balance} available · {person.consumed} used</h3>
            <p>{money.format(person.spentToday)} today · {money.format(person.spentMonth)} this month</p>
            <button disabled={busy || person.history.some(entry => entry.kind === "judge")} onClick={() => {
              if (window.confirm("Grant the one-time judge allowance to this account?"))
                submit({action:"judge", id:person.id});
            }}>Grant 30 judge credits</button>
            <Ledger history={person.history}/>
          </div>}
        </div>
      </section>
    </>}
  </main>;
}
