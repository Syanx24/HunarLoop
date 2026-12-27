import type { SpokenLanguage } from "./profile";
import type { IssueCode, SupportCategory, SupportPage, SupportStatus, SupportTicket } from "./support";
import { supportCopy } from "./support-copy";

const endpoint = "/api/account/support";
export class SupportError extends Error {
  constructor(readonly status: number) {
    super("Support request failed");
  }
}

export function supportError(reason: unknown, locale: SpokenLanguage, loading = false): string {
  const copy = supportCopy[locale];
  if (reason instanceof SupportError) {
    if (reason.status === 429) return copy.limit;
    if (reason.status === 401 || reason.status === 403) return copy.signedOut;
    if ([400, 413, 415, 422].includes(reason.status)) return copy.invalid;
  }
  return loading ? copy.unavailable : copy.failed;
}

async function send<T>(path: string, body?: object, signal?: AbortSignal): Promise<T> {
  const timeout = AbortSignal.timeout(12000);
  const response = await fetch(endpoint + path, {
    cache: "no-store",
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    ...(body && {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    }),
  });
  if (!response.ok) throw new SupportError(response.status);
  return response.json();
}

type Query = {
  admin?: boolean;
  contact?: boolean;
  before?: number;
  category?: SupportCategory;
  status?: SupportStatus;
  signal?: AbortSignal;
};

export function listReports({ admin, contact, before, category, status, signal }: Query = {}) {
  const params = new URLSearchParams();
  if (contact) params.set("contact", "1");
  if (before !== undefined) params.set("before", String(before));
  if (category) params.set("category", category);
  if (status) params.set("status", status);
  return send<SupportPage>((admin ? "/admin" : "") + (params.size ? "?" + params : ""), undefined, signal);
}

export function unreadReports(signal: AbortSignal) {
  return send<{ unread: number }>("?summary=1", undefined, signal);
}

export type ReportContext = {
  step?: number;
  lesson?: number;
  interview?: boolean;
  errorCode?: IssueCode;
  context?: "direct";
};

type Submission = ReportContext & {
  category: SupportCategory;
  requestId: string;
  description: string;
  locale: SpokenLanguage;
  email?: string;
};

export async function createReport(input: Submission) {
  const data = await send<{ticket: SupportTicket}>("", { action: "create", ...input });
  return data.ticket;
}

export async function readReport(id: number, through: number) {
  const data = await send<{ticket: SupportTicket}>("", { action: "read", id, through });
  return data.ticket;
}

export async function updateReport(input: {
  id: number;
  status: SupportStatus;
  reply?: string;
  requestId: string;
}) {
  const data = await send<{ticket: SupportTicket}>("/admin", { action: "update", ...input });
  return data.ticket;
}
