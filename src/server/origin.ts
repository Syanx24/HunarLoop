import { timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";
import type { NextRequest } from "next/server";

const loopback = /^(?:127\.0\.0\.1|localhost|\[::1\])(?::\d{1,5})?$/i;

function publicOrigin() {
  const raw = process.env.HUNARLOOP_ORIGIN;
  if (raw === undefined) return undefined;
  try {
    const url = new URL(raw);
    if (url.protocol === "https:" && raw === url.origin && !loopback.test(url.host)) return url;
  } catch { /* Invalid deployment configuration denies all traffic. */ }
  return null;
}

// Hosted traffic must arrive from an authenticated reverse proxy. It replaces
// these headers on every request. Never select a trusted site from Forwarded.
export function trustedHost(request: NextRequest): boolean {
  const h = request.headers;
  const host = h.get("host");
  if (!host || (process.env.VERCEL !== "1" && h.has("forwarded")) ||
      (h.has("x-forwarded-host") && h.get("x-forwarded-host") !== host)) return false;
  const configured = publicOrigin();
  if (process.env.VERCEL === "1") {
    const client = h.get("x-vercel-forwarded-for");
    const allowed = configured ? [configured.host] :
      [process.env.VERCEL_URL, process.env.VERCEL_PROJECT_PRODUCTION_URL];
    return configured !== null && allowed.includes(host) && h.get("x-forwarded-proto")==="https" &&
      !!client && !client.includes("%") && !!isIP(client) &&
      !h.has("x-hunarloop-client") && !h.has("x-hunarloop-proxy");
  }
  if (configured === undefined) {
    if (process.env.HUNARLOOP_PROXY_SECRET !== undefined || process.env.HUNARLOOP_VERIFIED_IDS !== undefined ||
        h.has("x-hunarloop-proxy") || h.has("x-hunarloop-client")) return false;
    const source = h.get("x-forwarded-for");
    return loopback.test(host) && (!source || /^(?:::ffff:)?127\.0\.0\.1$|^::1$/i.test(source)) &&
      (!h.has("x-forwarded-proto") || h.get("x-forwarded-proto") + ":" === request.nextUrl.protocol);
  }
  if (!configured || configured.host !== host || h.get("x-forwarded-proto") !== "https") return false;
  const client = h.get("x-hunarloop-client");
  if (!client || client.includes("%") || !isIP(client)) return false;
  const secret = process.env.HUNARLOOP_PROXY_SECRET;
  const supplied = h.get("x-hunarloop-proxy");
  if (!secret || !supplied || !/^[0-9a-f]{64}$/.test(secret) || !/^[0-9a-f]{64}$/.test(supplied)) return false;
  return timingSafeEqual(Buffer.from(secret), Buffer.from(supplied));
}

export function sameOrigin(request: NextRequest) {
  if (!trustedHost(request)) return false;
  const site = request.headers.get("sec-fetch-site");
  const origin = request.headers.get("origin");
  const read = request.method === "GET";
  if (site && site !== "same-origin" && !(read && site === "none")) return false;
  const expected = process.env.HUNARLOOP_ORIGIN ??
    (process.env.VERCEL === "1" ? "https:" : request.nextUrl.protocol) + "//" + request.headers.get("host");
  return (read && origin === null) || origin === expected;
}

export function secureCookie(request: NextRequest) {
  return process.env.VERCEL === "1" || process.env.HUNARLOOP_ORIGIN !== undefined || request.nextUrl.protocol === "https:";
}
