"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CircleStop, Coins, RefreshCw, ShieldCheck } from "lucide-react";
import { SupportInbox } from "@/components/support-inbox";
import { Ledger } from "@/components/credit-wallet";
import { refreshCredits } from "@/components/use-credits";
import type { AdminAccount, AdminReport, CreditFeature } from "@/lib/credits";
import s from "./admin.module.css";

const uri = "/api/account/credits/admin";
const money = new Intl.NumberFormat("en-IN", {style:"currency", currency:"INR", maximumFractionDigits:4});
const time = new Intl.DateTimeFormat("en-IN", {
  day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata",
});
const names: Record<CreditFeature, string> = {
  voice: "Live calls", evaluation: "Custom feedback", podcast: "Podcasts",
  interview: "Grand interviews", dictate: "Dictation", translation: "Translation",
};

function Identity({ account }: { account: AdminAccount }) {
  return <span className={s.identity}>
    <strong><bdi>{account.name}</bdi></strong>
    <span dir="ltr">{account.email}</span>
    {account.blocked && <span className={s.blocked}>Blocked</span>}
    {account.admin && <span className={s.admin}>Admin account</span>}
  </span>;
}

export default function Admin() {
  const [report, setReport] = useState<AdminReport>();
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
      if (!result.ok) {
        if (result.status === 403) throw new Error("Administrator access required.");
        if (result.status === 409) throw new Error("The account or request has changed. Refresh to check.");
        throw new Error("Unable to update the dashboard. Refresh to check.");
      }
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

  const accounts = report?.accounts ?? [];
  const byId = new Map(accounts.map(account => [account.id, account]));
  const wallets = new Map(report?.users.map(user => [user.id, user]));
  const adminWallets = (report?.users ?? []).filter(user => byId.get(user.id)?.admin);
  const usage = report?.adminUsage;
  const query = filter.trim().toLowerCase();
  const matches = accounts.filter(({ name, email, id }) =>
    [name, email, id].some(value => value.toLowerCase().includes(query))
  );
  const person = matches.find(user => user.id === selected);
  const wallet = person && wallets.get(person.id);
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
          ["Registered users", accounts.length], ["Credits available", report.available],
          ["Credits used", report.consumed], ["Spent today", money.format(report.spentToday)],
          ["Spent this month", money.format(report.spentMonth)],
          ["Podcast replays this month", report.cacheHits],
        ].map(([title, value]) => <div key={title}><p>{title}</p><strong>{value}</strong></div>)}
      </section>
      <SupportInbox />
      <section aria-labelledby="requests-title">
        <h2 id="requests-title">Credit requests</h2>
        {report.requests.length === 0 ? <p>No pending requests.</p> : (
          <ul className={s.requests}>
            {report.requests.map(({ id, requestId, amount, expiresAt }) => {
              const requester = byId.get(id);
              return <li key={id + requestId}>
                <div className={s.requester}>
                  {requester ? <Identity account={requester}/> : <code>{id}</code>}
                  <b><Coins size={17} aria-hidden />{amount} LoopCredits</b>
                  <small>Review by <time dateTime={new Date(expiresAt).toISOString()}>{time.format(expiresAt)} IST</time></small>
                </div>
                <div className={s.decisions}>
                  <button disabled={busy || !requester || requester.blocked} onClick={() => submit({action:"approve", id, requestId})}>Approve</button>
                  <button disabled={busy} onClick={() => submit({action:"decline", id, requestId})}>Decline</button>
                </div>
              </li>;
            })}
          </ul>
        )}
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
      {usage && <section aria-labelledby="admin-usage-title" className={s.adminUsage}>
        <div>
          <h2 id="admin-usage-title">Admin usage</h2>
          <p>Estimated API costs for all admins count toward the shared daily budget.</p>
          <div className={s.creditStats}>
            <span><strong>{adminWallets.reduce((sum, user) => sum + user.balance, 0)}</strong> Available</span>
            <span><strong>{usage.claimed}</strong> Claimed</span>
            <span><strong>{adminWallets.reduce((sum, user) => sum + user.consumed, 0)}</strong> Used</span>
          </div>
          <small>Claimed and used are lifetime totals for current admin accounts.</small>
          {adminWallets.map(user => <details key={user.id}>
            <summary>Credit history · <bdi>{byId.get(user.id)?.name}</bdi></summary>
            <Ledger history={user.history} />
          </details>)}
        </div>
        <div>
          <div className={s.line}><b>Feature</b><b>Today</b><b>Month</b></div>
          {usage.features.map(item => <div key={item.feature} className={s.line}>
            <span>{names[item.feature]}</span><span>{money.format(item.spentToday)}</span><span>{money.format(item.spentMonth)}</span>
          </div>)}
          <div className={s.line}><b>Total</b><b>{money.format(usage.spentToday)}</b><b>{money.format(usage.spentMonth)}</b></div>
        </div>
      </section>}
      <section aria-labelledby="accounts-title">
        <h2 id="accounts-title">Accounts</h2>
        <p>Select a user to manage access and view credit history.</p>
        <input aria-label="Search by name, email or account ID" type="search" placeholder="Name, email or account ID"
          value={filter} onChange={e => setFilter(e.target.value)}/>
        <div className={s.split}>
          <div className={s.accounts}>
            {matches.length === 0 && <p>No matching accounts.</p>}
            {matches.map(user => (
              <button aria-pressed={selected === user.id} key={user.id} onClick={() => setSelected(user.id)}>
                <Identity account={user}/>
                {wallets.has(user.id) && <b><Coins size={15} aria-hidden/>{wallets.get(user.id)?.balance}</b>}
              </button>
            ))}
          </div>
          {person && <div key={person.id} className={s.details}>
            <Identity account={person}/>
            <code>{person.id}</code>
            {!person.admin && <button className={person.blocked ? s.restore : s.stop} disabled={busy} onClick={() => {
              const question = person.blocked
                ? "Unblock " + person.email + "? They can sign in again."
                : "Block " + person.email + "? This signs them out on all devices and prevents sign-in. Their progress and credits will be kept.";
              if (window.confirm(question))
                submit({ action: person.blocked ? "unblock" : "block", id: person.id });
            }}>{person.blocked ? "Unblock user" : "Block user"}</button>}
            {wallet ? <>
              <h3>{wallet.balance} available · {wallet.consumed} used</h3>
              <p>{money.format(wallet.spentToday)} today · {money.format(wallet.spentMonth)} this month</p>
              <button disabled={busy || person.blocked || wallet.history.some(entry => entry.kind === "judge")} onClick={() => {
                if (window.confirm("Grant the one-time judge allowance to this account?"))
                  submit({action:"judge", id:person.id});
              }}>Grant 30 judge credits</button>
              <Ledger history={wallet.history}/>
            </> : <p>Wallet not yet activated.</p>}
          </div>}
        </div>
      </section>
    </>}
  </main>;
}
