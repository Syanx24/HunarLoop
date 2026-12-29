"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import dynamic from "next/dynamic";
import {
  ArrowLeft, CheckCircle2, ChevronRight, Inbox, LifeBuoy, RefreshCw, Send, X,
} from "lucide-react";
import type { SpokenLanguage } from "@/lib/profile";
import { categories, supportTextLimit, type SupportCategory, type SupportPage, type SupportTicket } from "@/lib/support";
import {
  createReport, listReports, readReport, SupportError, supportError, unreadReports, type ReportContext,
} from "@/lib/support-client";
import { supportCopy } from "@/lib/support-copy";
import { walletCopy } from "@/lib/wallet-copy";
import { htmlLanguage } from "@/lib/languages";
import { LocaleProvider, useLocale } from "./locale";
import { reportTime, SupportDetails, TicketStatus } from "./support-details";
import s from "./support.module.css";

const unreadChanged = "hunarloop:support";
const SupportDictation = dynamic(() => import("./support-dictation"), { loading: () => null });

export function useReportUnread() {
  const [count, setCount] = useState(0);
  useEffect(() => {
    let request: AbortController | undefined;
    function refresh() {
      request?.abort();
      if (document.hidden) return;
      const controller = request = new AbortController();
      unreadReports(controller.signal).then(({ unread }) => {
        if (!controller.signal.aborted) setCount(unread);
      }).catch(() => {
        if (!controller.signal.aborted) setCount(0);
      });
    }
    refresh();
    const timer = window.setInterval(refresh, 45000);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    window.addEventListener(unreadChanged, refresh);
    return () => {
      request?.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
      window.removeEventListener(unreadChanged, refresh);
    };
  }, []);
  return count;
}

type Props = {
  variant: "profile" | "contact" | "issue";
  category?: SupportCategory;
  context?: ReportContext;
  language?: SpokenLanguage;
  unread?: number;
  disabled?: boolean;
  allowGuest?: boolean;
  visible?: boolean;
};

export function SupportButton(props: Props) {
  const { supportLocale: locale } = useLocale();
  const c = supportCopy[locale];
  // Freeze the safe context while the dialog is open, even if a player recovers.
  const [active, setActive] = useState<Props | null>(null);
  const { variant, unread = 0 } = props;
  return <>
    {props.visible !== false && (
      <button type="button" className={s.trigger} lang={htmlLanguage(locale)} data-variant={variant} disabled={props.disabled}
        aria-haspopup="dialog" onClick={() => setActive(props)}>
        <LifeBuoy size={variant === "profile" ? 19 : 16} aria-hidden />
        {variant === "contact" ? c.contact : variant === "issue" ? c.shortcut : c.help}
        {unread > 0 && <span className={s.unread}>{c.unread} · {unread}</span>}
        {variant === "profile" && <ChevronRight size={17} aria-hidden />}
      </button>
    )}
    {active && createPortal(
      <LocaleProvider initial={locale}>
        <SupportDialog {...active} onClose={() => setActive(null)} />
      </LocaleProvider>, document.body,
    )}
  </>;
}

function SupportDialog({
  variant, category: initial, language, context, unread, allowGuest, onClose,
}: Props & { onClose: () => void }) {
  const { locale, t } = useLocale();
  const c = supportCopy[locale];
  const close = walletCopy[locale].close;
  const title = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const request = useRef<AbortController | null>(null);
  const inFlight = useRef(false);
  const submission = useRef<{ key: string; id: string } | null>(null);
  const contact = variant === "contact" || !!allowGuest;
  const [page, setPage] = useState<SupportPage | null>(null);
  const [showList, setShowList] = useState(!!unread);
  const [selected, setSelected] = useState<number | null>(null);
  const [category, setCategory] = useState<SupportCategory>(initial ?? (contact ? "account" : "lesson"));
  const [description, setDescription] = useState("");
  const [dictating, setDictating] = useState(false);
  const overflow = description.length > supportTextLimit;
  const [email, setEmail] = useState("");
  const [receipt, setReceipt] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const current = page?.tickets.find(ticket => ticket.id === selected);
  const detailBack = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);

  useLayoutEffect(() => {
    if (dialog.current) dialog.current.scrollTop = 0;
    if (selected !== null) detailBack.current?.focus();
  }, [showList, selected]);

  useEffect(() => {
    if (!receipt) return;
    const timer = window.setTimeout(() => setReceipt(""), 5000);
    return () => window.clearTimeout(timer);
  }, [receipt]);

  const load = useCallback(async (before?: number) => {
    request.current?.abort();
    const controller = request.current = new AbortController();
    const { signal } = controller;
    try {
      const data = await listReports({ contact, before, signal });
      if (signal.aborted) return;
      setError("");
      setPage(prev => {
        if (before === undefined || !prev || data.guest !== prev.guest) return data;
        const ids = new Set(prev.tickets.map(item => item.id));
        return { ...data, tickets: [...prev.tickets, ...data.tickets.filter(item => !ids.has(item.id))] };
      });
      if (!data.guest) window.dispatchEvent(new Event(unreadChanged));
    } catch (reason) {
      if (signal.aborted) return;
      if (reason instanceof SupportError && [401, 403].includes(reason.status)) setPage(null);
      setError(supportError(reason, locale, true));
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }, [contact, locale]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => void load());
    return () => {
      cancelAnimationFrame(frame);
      request.current?.abort();
    };
  }, [load]);

  function reload(before?: number) {
    setLoading(true);
    setError("");
    void load(before);
  }

  function changeView(list: boolean) {
    setSelected(null);
    setShowList(list);
    setError("");
    if (list && !showList) reload();
  }

  function showSaveError(reason: unknown) {
    if (reason instanceof SupportError && [401, 403, 404].includes(reason.status)) {
      setSelected(null);
      setPage(null);
      setReceipt("");
      setError(page?.guest ? c.cookieError : c.signedOut);
    } else {
      setError(supportError(reason, locale));
    }
  }

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    event.stopPropagation();
    if (!page || !description.trim() || inFlight.current || loading || dictating || overflow) return;
    inFlight.current = true;
    setSaving(true);
    setError("");
    try {
      const fields = {
        category, description: description.trim(), locale: language ?? locale,
        ...(page.guest ? { errorCode: context?.errorCode, email: email.trim() || undefined } : context),
      };
      const key = JSON.stringify(fields);
      if (key !== submission.current?.key) submission.current = { key, id: crypto.randomUUID() };
      const ticket = await createReport({ ...fields, requestId: submission.current.id });
      submission.current = null;
      setDescription("");
      setEmail("");
      setReceipt(ticket.reference);
      setPage({ ...page, tickets: [ticket, ...page.tickets.filter(item => item.id !== ticket.id)] });
      setShowList(true);
    } catch (reason) {
      showSaveError(reason);
    } finally {
      setSaving(false);
      inFlight.current = false;
    }
  }

  async function openReport(ticket: SupportTicket) {
    setSelected(ticket.id);
    setError("");
    const latest = ticket.replies.at(-1);
    if (!ticket.unread || !latest || inFlight.current) return;
    inFlight.current = true;
    setSaving(true);
    try {
      const updated = await readReport(ticket.id, latest.id);
      setPage(prev => prev && ({
        ...prev, unread: Math.max(0, prev.unread - (updated.unread ? 0 : 1)),
        tickets: prev.tickets.map(item => item.id === ticket.id ? updated : item),
      }));
      if (!page?.guest) window.dispatchEvent(new Event(unreadChanged));
    } catch (reason) {
      showSaveError(reason);
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  return (
    <dialog ref={dialog} lang={htmlLanguage(locale)} aria-labelledby={title} className={s.supportDialog}
      onClose={event => event.stopPropagation()}
      onCancel={event => { event.preventDefault(); event.stopPropagation(); onClose(); }}
      onClick={event => {
        event.stopPropagation();
        if (event.target === event.currentTarget) onClose();
      }}>
      <div className={s.sheetBody}>
        <header className={s.top}>
          <span className={s.buoy}><LifeBuoy size={23} aria-hidden /></span>
          <h2 id={title}>{variant === "contact" ? c.contact : c.help}</h2>
          <button type="button" aria-label={close} onClick={onClose}><X size={19} aria-hidden /></button>
        </header>
        {page && !current && (
          <div className={s.switcher}>
            <button type="button" aria-pressed={!showList} disabled={saving || loading || dictating}
              onClick={() => changeView(false)}>{c.report}</button>
            <button type="button" aria-pressed={showList} disabled={saving || loading || dictating}
              onClick={() => changeView(true)}>
              {c.mine}
              {page.unread > 0 && <span className={s.unread} aria-label={c.unread + " " + page.unread}>{page.unread}</span>}
            </button>
          </div>
        )}
        {receipt && (
          <div className={s.receipt} role="status">
            <CheckCircle2 size={20} aria-hidden />
            <div><strong>{c.sent} · {receipt}</strong><p>{c.review}</p></div>
            <button type="button" aria-label={close} onClick={() => setReceipt("")}><X size={16} aria-hidden /></button>
          </div>
        )}
        {page?.guest && <p className={s.guest}>{c.guest}</p>}
        {loading && <p role="status">{c.loading}</p>}
        {error && (
          <div role="alert" className={s.failure}>
            {error}
            {!page && <button type="button" onClick={() => reload()}>{t("Try again")}</button>}
            {current && <button type="button" onClick={() => openReport(current)}>{t("Try again")}</button>}
          </div>
        )}
        {page && (current ? (
          <div className={s.detail}>
            <button type="button" className={s.lightButton} ref={detailBack} disabled={saving}
              onClick={() => changeView(true)}><ArrowLeft size={16} aria-hidden />{c.mine}</button>
            <SupportDetails ticket={current} />
          </div>
        ) : showList ? (
          <>
            <div className={s.listTools}>
              {page.unread > 0 && <strong>{c.unread} · {page.unread}</strong>}
              <button type="button" disabled={loading} className={s.lightButton} onClick={() => reload()}>
                <RefreshCw size={15} aria-hidden />{c.refresh}
              </button>
            </div>
            {page.tickets.map(ticket => (
              <button key={ticket.id} type="button" className={s.reportRow} disabled={loading}
                onClick={() => openReport(ticket)}>
                <span className={s.rowHead}><strong>{ticket.reference}</strong><TicketStatus status={ticket.status} /></span>
                <strong>{c.categories[ticket.category]}</strong>
                <span className={s.preview} dir="auto">{ticket.description}</span>
                <span className={s.rowFoot}>
                  <time dateTime={new Date(ticket.createdAt).toISOString()}>{reportTime(ticket.createdAt, locale)}</time>
                  {ticket.unread && <span className={s.unread}>{c.unread}</span>}
                  <ChevronRight size={16} aria-hidden />
                </span>
              </button>
            ))}
            {!page.tickets.length && !loading && <p className={s.empty}><Inbox size={32} aria-hidden />{c.empty}</p>}
            {page.next != null && <button type="button" disabled={loading} className={s.lightButton}
              onClick={() => reload(page.next ?? undefined)}>{c.more}</button>}
          </>
        ) : (
          <form className={s.reportForm} onSubmit={send}>
            <label>{c.category}
              <select value={category} disabled={saving} onChange={event => setCategory(event.target.value as SupportCategory)}>
                {categories.map(value => <option key={value} value={value}>{c.categories[value]}</option>)}
              </select>
            </label>
            {page.guest && (
              <label>{c.email}
                <input type="email" autoComplete="email" maxLength={254} disabled={saving}
                  value={email} onChange={event => setEmail(event.target.value)} />
              </label>
            )}
            <label>
              <span>{c.description} <small>{description.length} / {supportTextLimit}</small></span>
              <textarea autoComplete="off" value={description} onChange={event => setDescription(event.target.value)} required
                maxLength={overflow ? undefined : supportTextLimit} aria-invalid={overflow}
                placeholder={c.placeholder} disabled={saving} dir="auto" />
            </label>
            {!page.guest && (
              <SupportDictation disabled={saving || loading} overflow={overflow} onBusy={setDictating}
                onText={text => setDescription(draft => draft ? draft + "\n" + text : text)} />
            )}
            <p>{c.privacy}</p>
            <button className="pill" type="submit" disabled={saving || loading || dictating || overflow || !description.trim()}>
              {saving ? t("Saving…") : c.send}<Send size={17} aria-hidden />
            </button>
          </form>
        ))}
      </div>
    </dialog>
  );
}
