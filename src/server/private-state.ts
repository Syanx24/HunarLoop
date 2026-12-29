import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { cloudEnabled } from "./postgres";

const testKey = process.env.NODE_ENV === "test" ? randomBytes(32) : null;
function key() {
  if (testKey) return testKey;
  const raw = process.env.HUNARLOOP_STATE_KEY;
  // Local, single-process SQLite can issue short-lived feedback tickets
  // without a cloud secret. Separate Next route bundles share the same key.
  if (!raw && !cloudEnabled()) {
    const local = globalThis as typeof globalThis & { hunarloopLocalKey?: Buffer };
    return local.hunarloopLocalKey ??= randomBytes(32);
  }
  if (!raw || !/^[0-9a-f]{64}$/i.test(raw)) throw new Error("Missing private state key.");
  return Buffer.from(raw, "hex");
}

export function seal(value: unknown): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([cipher.update(JSON.stringify(value),"utf8"),cipher.final()]);
  return Buffer.concat([iv,cipher.getAuthTag(),body]).toString("base64url");
}

export function unseal<T>(payload: string): T {
  const bytes = Buffer.from(payload,"base64url");
  const cipher = createDecipheriv("aes-256-gcm", key(), bytes.subarray(0,12));
  cipher.setAuthTag(bytes.subarray(12,28));
  return JSON.parse(Buffer.concat([cipher.update(bytes.subarray(28)),cipher.final()]).toString("utf8")) as T;
}
