import {createHash} from "node:crypto";
import {cloudEnabled,transaction} from "./postgres";
import type { NextRequest } from "next/server";
import { sameOrigin } from "./origin";

export { secureCookie } from "./origin";
export const cookieName = "hunarloop_session";
export const headers = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
};

const limits = {
  account: 120, auth: 8, support: 60, contact: 12, credits: 90, podcast: 24, voice: 90, evaluation: 45,
  dictate: 6, translation: 12,
};
type Group = keyof typeof limits;

// The single Node process shares this bounded window between route bundles.
// The edge must also limit connections and reject oversized or slow uploads.
const state = globalThis as typeof globalThis & {
  hunarLoopRates?: Map<string, { count: number; expires: number }>;
};
const windows = state.hunarLoopRates ??= new Map();
let sweepAt = 0;

export function rateLimited(request: NextRequest, group: Group) {
  if (process.env.HUNARLOOP_ORIGIN === undefined) return false;
  const client = request.headers.get("x-hunarloop-client");
  if (!client) return true;
  const now = Date.now();
  if (now >= sweepAt) {
    for (const [key, entry] of windows) if (entry.expires <= now) windows.delete(key);
    sweepAt = now + 15_000;
  }
  const key = group + "/" + client;
  const entry = windows.get(key);
  if (entry && now < entry.expires) {
    if (entry.count >= limits[group]) return true;
    entry.count++;
    return false;
  }
  if (!entry && windows.size >= 8192) return true;
  windows.set(key, { count: 1, expires: now + 60_000 });
  return false;
}

export function guard(request: NextRequest, group: Group) {
  if (!sameOrigin(request)) return Response.json({ error: "Request denied." }, { status: 403, headers });
  if (rateLimited(request, group)) return Response.json({ error: "Please try again later." }, {
    status: 429, headers: { ...headers, "Retry-After": "60" },
  });
  return null;
}

// Independently bound bytes received even if a proxy misreports Content-Length.
export async function boundedBody(request: NextRequest, max: number) {
  const length = request.headers.get("content-length") ?? "";
  const size = Number(length);
  if (!/^[1-9]\d{0,7}$/.test(length) || size > max || !request.body ||
      request.headers.has("content-encoding") || request.headers.has("transfer-encoding"))
    throw new Error("Invalid body.");
  const reader = request.body.getReader();
  const data = new Uint8Array(size);
  let used = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (used + value.length > size) {
        void reader.cancel().catch(() => {});
        throw new Error("Invalid body.");
      }
      data.set(value, used);
      used += value.length;
    }
  } finally {
    reader.releaseLock();
  }
  if (used !== size) throw new Error("Incomplete body.");
  return data;
}

export async function readJson(request: NextRequest, max: number): Promise<unknown> {
  const data = await boundedBody(request, max);
  return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(data));
}

export async function readForm(request: NextRequest, max: number) {
  const data = await boundedBody(request, max);
  const form = await new Response(data, {
    headers: { "Content-Type": request.headers.get("content-type") ?? "" },
  }).formData();
  if (new Set(form.keys()).size !== Array.from(form.keys()).length) throw new Error("Duplicate form field.");
  return form;
}

// The platform replaces x-vercel-forwarded-for. Never take a client identity
// from a caller-supplied forwarding chain.
export async function guardRequest(request: NextRequest, group: Group) {
  if (!cloudEnabled()) return guard(request, group);
  if (!sameOrigin(request)) return Response.json({ error: "Request denied." }, { status: 403, headers });
  if (process.env.HUNARLOOP_ORIGIN === undefined && process.env.VERCEL !== "1") return null;
  const ip = request.headers.get(process.env.VERCEL === "1" ? "x-vercel-forwarded-for" : "x-hunarloop-client");
  if (!ip) return Response.json({ error: "Request denied." }, {status:403,headers});
  try {
    const key = createHash("sha256").update(ip).digest("hex");
    const allowed = await transaction(async db => {
      await db.query("delete from rate_buckets where expires_at <= now()");
      const {rows} = await db.query(`
        insert into rate_buckets (scope,bucket_key,hits,expires_at)
        values ($1,$2,1,now()+interval '1 minute')
        on conflict (scope,bucket_key) do update set hits=rate_buckets.hits+1
        where rate_buckets.hits < $3 returning hits`,[group,key,limits[group]]);
      return rows.length>0;
    });
    return allowed ? null : Response.json({error:"Please try again later."},{status:429,headers:{...headers,"Retry-After":"60"}});
  } catch {
    return Response.json({error:"Service unavailable."},{status:503,headers});
  }
}
