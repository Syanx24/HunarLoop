"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { ChevronRight, Inbox, RefreshCw, Send, X } from "lucide-react";
import { onboardingText } from "@/lib/entry-onboarding";
import {
  categories, statuses, supportTextLimit,
  type SupportCategory, type SupportPage, type SupportStatus, type SupportTicket,
} from "@/lib/support";
import { listReports, SupportError, supportError, updateReport } from "@/lib/support-client";
import { supportCopy } from "@/lib/support-copy";
import { walletCopy } from "@/lib/wallet-copy";
import { useLocale } from "./locale";
import { reportTime, SupportDetails, TicketStatus } from "./support-details";
import s from "./support-inbox.module.css";

function accessLost(reason: unknown) {
  return reason instanceof SupportError && (reason.status === 401 || reason.status === 403);
}

type EditorProps = {
  ticket: SupportTicket;
  onClose: () => void;
  onSaved: (next: SupportTicket) => void;
  onDenied: () => void;
};

function TicketEditor({ ticket, onClose, onSaved, onDenied }: EditorProps) {
  const { locale, t } = useLocale();
  const copy = supportCopy[locale];
  const dialog = useRef<HTMLDialogElement>(null);
  const [status, setStatus] = useState(ticket.status);
  const [reply, setReply] = useState("");
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const attempt = useRef<{ status: SupportStatus; reply: string; requestId: string } | null>(null);
  const text = reply.trim();
  const changed = status !== ticket.status || !!text;

  useLayoutEffect(() => {
    dialog.current?.showModal();
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current || !changed) return;
    lock.current = true;
    setBusy(true);
    setSaved(false);
    setError("");
    try {
      // Retry an uncertain delivery with the original request ID.
      if (attempt.current?.status !== status || attempt.current.reply !== text) {
        attempt.current = { status, reply: text, requestId: crypto.randomUUID() };
      }
      const updated = await updateReport({
        id: ticket.id, status, reply: text || undefined, requestId: attempt.current.requestId,
      });
      attempt.current = null;
      setReply("");
      setStatus(updated.status);
      setSaved(true);
      onSaved(updated);
    } catch (reason) {
      if (accessLost(reason)) onDenied();
      else setError(supportError(reason, locale));
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }

  return (
    <dialog
      ref={dialog} className={s.dialog} aria-labelledby="ticket-heading" onClose={onClose}
      onCancel={event => { if (busy) event.preventDefault(); }}
      onClick={event => { if (!busy && event.target === event.currentTarget) event.currentTarget.close(); }}
    >
      <div className={s.sheet}>
        <div className={s.bar}>
          <h2 id="ticket-heading">{copy.details} <span className="sr-only">{ticket.reference}</span></h2>
          <button className={s.close} type="button" aria-label={walletCopy[locale].close}
            disabled={busy} onClick={() => dialog.current?.close()}>
            <X size={18} aria-hidden />
          </button>
        </div>
        <div className={s.owner}>
          {ticket.accountId
            ? <div>{walletCopy[locale].account}<code dir="ltr">{ticket.accountId}</code></div>
            : <strong>{copy.guestLabel}</strong>}
          {ticket.email && <div>{onboardingText[locale].email}<bdi dir="ltr">{ticket.email}</bdi></div>}
        </div>
        <SupportDetails ticket={ticket} />
        <form className={s.editor} onSubmit={submit} aria-busy={busy}
          onChange={() => { setSaved(false); setError(""); }}>
          <label>
            {copy.reply}
            <textarea rows={3} maxLength={supportTextLimit} autoComplete="off" dir="auto"
              disabled={busy} value={reply} onChange={event => setReply(event.target.value)} />
          </label>
          <div className={s.editorActions}>
            <label>
              {copy.status}
              <select value={status} disabled={busy}
                onChange={event => setStatus(event.target.value as SupportStatus)}>
                {statuses.map(value => <option key={value} value={value}>{copy.statuses[value]}</option>)}
              </select>
            </label>
            <button type="submit" disabled={!changed || busy}>
              <Send size={17} aria-hidden />{busy ? t("Saving…") : copy.update}
            </button>
          </div>
          {error && <p role="alert">{error}</p>}
          {saved && <p role="status">{copy.saved}</p>}
        </form>
      </div>
    </dialog>
  );
}

export function SupportInbox() {
  const { locale } = useLocale();
  const copy = supportCopy[locale];
  const [category, setCategory] = useState<SupportCategory | "">("");
  const [status, setStatus] = useState<SupportStatus | "">("");
  const [page, setPage] = useState<SupportPage>();
  const [current, setCurrent] = useState<SupportTicket>();
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const request = useRef<AbortController | null>(null);

  const load = useCallback(async (before?: number) => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError("");
    try {
      const next = await listReports({
        admin: true, category: category || undefined, status: status || undefined,
        before, signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      setPage(previous => before && previous
        ? { ...next, tickets: [...previous.tickets, ...next.tickets] }
        : next);
    } catch (reason) {
      if (controller.signal.aborted) return;
      if (!before || accessLost(reason)) setPage(undefined);
      setError(supportError(reason, locale, true));
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }, [category, status, locale]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => void load());
    return () => {
      cancelAnimationFrame(frame);
      request.current?.abort();
    };
  }, [load]);

  function updated(next: SupportTicket) {
    setCurrent(next);
    setPage(previous => {
      if (!previous || !current) return previous;
      const delta = Number(current.status === "resolved") - Number(next.status === "resolved");
      return {
        ...previous, unresolved: previous.unresolved + delta,
        tickets: previous.tickets.map(row => row.id === next.id ? next : row),
      };
    });
  }

  const rows = page?.tickets.filter(row => !status || row.status === status) ?? [];
  const next = page?.next;
  return (
    <section className={s.inbox} aria-labelledby="inbox-title">
      <div className={s.bar}>
        <h2 id="inbox-title"><Inbox size={24} aria-hidden />{copy.inbox}</h2>
        {page && <span className={s.count} aria-live="polite">{copy.unresolved} · {page.unresolved}</span>}
        <button type="button" className={s.refresh} onClick={() => void load()} disabled={busy}
          aria-label={copy.refresh + " · " + copy.inbox}>
          <RefreshCw size={16} aria-hidden />{copy.refresh}
        </button>
      </div>
      <div className={s.filters}>
        <label>
          {copy.category}
          <select value={category} onChange={event => setCategory(event.target.value as SupportCategory | "")}>
            <option value="">{copy.allCategories}</option>
            {categories.map(value => <option key={value} value={value}>{copy.categories[value]}</option>)}
          </select>
        </label>
        <label>
          {copy.status}
          <select value={status} onChange={event => setStatus(event.target.value as SupportStatus | "")}>
            <option value="">{copy.allStatuses}</option>
            {statuses.map(value => <option key={value} value={value}>{copy.statuses[value]}</option>)}
          </select>
        </label>
      </div>
      {!!rows.length && (
        <ul className={s.tickets} aria-busy={busy}>
          {rows.map(ticket => (
            <li key={ticket.id}>
              <button type="button" className={s.ticket} aria-haspopup="dialog" disabled={busy}
                onClick={() => setCurrent(ticket)}>
                <span className={s.subject}>
                  <span>{ticket.reference}</span>
                  <strong>{copy.categories[ticket.category]}</strong>
                  <time dateTime={new Date(ticket.updatedAt).toISOString()}>{reportTime(ticket.updatedAt, locale)} IST</time>
                </span>
                <span className={s.state}><TicketStatus status={ticket.status} /></span>
                <ChevronRight size={18} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
      {busy && <p role="status">{copy.loading}</p>}
      {error && <p role="alert">{error}</p>}
      {!busy && !error && !rows.length && <p role="status">{copy.noMatches}</p>}
      {next != null && (
        <button className={s.more} type="button" onClick={() => void load(next)} disabled={busy}>
          {copy.more}
        </button>
      )}
      {current && (
        <TicketEditor key={current.id} ticket={current} onSaved={updated}
          onClose={() => setCurrent(undefined)}
          onDenied={() => { setCurrent(undefined); setPage(undefined); setError(copy.signedOut); }} />
      )}
    </section>
  );
}
