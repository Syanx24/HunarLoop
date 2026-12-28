import { MessageCircle } from "lucide-react";
import { interviewLabels } from "@/lib/interview-copy";
import { htmlLanguage } from "@/lib/languages";
import type { SpokenLanguage } from "@/lib/profile";
import type { SupportTicket } from "@/lib/support";
import { supportCopy } from "@/lib/support-copy";
import { useLocale } from "./locale";
import { skillById, localizedLanguageName } from "./skills";
import s from "./support-details.module.css";

export function reportTime(at: number, locale: SpokenLanguage) {
  return new Intl.DateTimeFormat(locale === "hinglish" ? "en-IN" : htmlLanguage(locale) + "-IN", {
    day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit",
    timeZone: "Asia/Kolkata",
  }).format(at);
}

export function TicketStatus({ status }: { status: SupportTicket["status"] }) {
  const { locale } = useLocale();
  return <span className={s.state} data-status={status}>{supportCopy[locale].statuses[status]}</span>;
}

export function SupportDetails({ ticket }: { ticket: SupportTicket }) {
  const { locale } = useLocale();
  const c = supportCopy[locale];
  const course = ticket.skill ? skillById(ticket.skill, locale) : null;
  const language = localizedLanguageName(ticket.locale, locale);
  const courseLanguage = ticket.language && ticket.language !== ticket.locale
    ? localizedLanguageName(ticket.language, locale) : null;
  return (
    <div className={s.ticket} data-support-details>
      <div className={s.meta}>
        <strong>{ticket.reference}</strong>
        <TicketStatus status={ticket.status} />
      </div>
      <div className={s.category}>{c.categories[ticket.category]}</div>
      <time dateTime={new Date(ticket.createdAt).toISOString()}>{reportTime(ticket.createdAt, locale)} IST</time>
      <div className={s.message} dir="auto">{ticket.description}</div>
      <div className={s.context} aria-label={c.context} role="group">
        {course && <span>{course.name}</span>}
        {ticket.interview && <span>{interviewLabels[locale].title}</span>}
        {ticket.lesson != null && <span>{c.lesson} {ticket.lesson + 1}</span>}
        {ticket.step != null && <span>{c.step} {ticket.step + 1}</span>}
        <span>{c.language} · {[courseLanguage, language].filter(Boolean).join(" · ")}</span>
        {ticket.errorCode && <span>{c.errorCode} · <code>{ticket.errorCode}</code></span>}
      </div>
      {ticket.replies.map(reply => (
        <div className={s.reply} key={reply.id}>
          <div className={s.author}><MessageCircle size={16} aria-hidden /> {c.adminReply}</div>
          <div className={s.message} dir="auto">{reply.text}</div>
          <time dateTime={new Date(reply.createdAt).toISOString()}>{reportTime(reply.createdAt, locale)} IST</time>
        </div>
      ))}
    </div>
  );
}
