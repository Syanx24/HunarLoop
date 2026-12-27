import { supabaseCA } from "./supabase-ca";
import "server-only";
import { Pool } from "pg";

export type Db = {
  query<T = Record<string, unknown>>(sql: string, values?: unknown[]): Promise<{rows:T[]; rowCount:number|null}>;
};

export function cloudEnabled() {
  // Never let a misconfigured deployment silently create an empty local wallet.
  return process.env.VERCEL === "1" || process.env.HUNARLOOP_BACKEND === "supabase" ||
    (process.env.HUNARLOOP_BACKEND !== "sqlite" && process.env.HUNARLOOP_DATABASE_URL !== undefined);
}

export function poolOptions(raw = process.env.HUNARLOOP_DATABASE_URL, project = process.env.NEXT_PUBLIC_SUPABASE_URL) {
  try {
    const url = new URL(raw ?? "");
    const ref = /^https:\/\/([a-z0-9]+)\.supabase\.co\/?$/.exec(project ?? "")?.[1];
    if (ref && ["postgres:", "postgresql:"].includes(url.protocol) &&
      /^[a-z0-9-]+\.pooler\.supabase\.com$/.test(url.hostname) &&
      url.username === "postgres." + ref && url.port === "6543" && url.pathname === "/postgres" &&
      url.password && !/\[YOUR-|\[PASSWORD/i.test(decodeURIComponent(url.password)) && !url.hash) {
      return {
        host:url.hostname, port:6543, user:url.username, password:decodeURIComponent(url.password),
        database:"postgres", ssl:{ca:supabaseCA, rejectUnauthorized:true, servername:url.hostname},
        max:3, idleTimeoutMillis:10000, connectionTimeoutMillis:8000, allowExitOnIdle:true,
      };
    }
  } catch { /* Never return a URL or parser exception containing credentials. */ }
  throw new Error("Configure the matching Supabase transaction pooler.");
}

const state = globalThis as typeof globalThis & { hlPool?:Pool };
export async function transaction<T>(work:(db:Db)=>Promise<T>): Promise<T> {
  if (!cloudEnabled() || process.env.NODE_ENV === "test") throw new Error("Real database access disabled.");
  if (!state.hlPool) {
    state.hlPool = new Pool(poolOptions());
    state.hlPool.on("error", () => console.error("Database pool connection unavailable."));
  }
  const client = await state.hlPool.connect();
  let discard = false;
  try {
    await client.query("BEGIN");
    await client.query("SET LOCAL search_path=pg_catalog,hunarloop");
    await client.query("SET LOCAL statement_timeout='8s'");
    await client.query("SET LOCAL lock_timeout='5s'");
    const value = await work(client as Db);
    await client.query("COMMIT");
    return value;
  } catch (error) {
    try { await client.query("ROLLBACK"); } catch { discard = true; }
    throw error;
  } finally {
    client.release(discard);
  }
}
