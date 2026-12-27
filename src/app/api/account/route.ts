import { cloudEnabled } from "@/server/postgres";
import { NextResponse, type NextRequest } from "next/server";
import {
  AccountError,
  changeAccount,
  currentProfile,
  sessionSeconds,
} from "@/server/account-store";

import { cookieName, guardRequest, headers, readJson, secureCookie } from "@/server/local-request";

export const runtime = "nodejs";

function error(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers });
}

function failure(reason: unknown) {
  return reason instanceof AccountError
    ? error(reason.message, reason.status)
    : error("Accounts are unavailable. Please try again.", 503);
}

export async function GET(request: NextRequest) {
  const denied = await guardRequest(request, "account");
  if (denied) return denied;
  try {
    const profile = await currentProfile(request.cookies.get(cookieName)?.value);
    return NextResponse.json({ profile }, { headers });
  } catch (reason) {
    return failure(reason);
  }
}

export async function POST(request: NextRequest) {
  const denied = await guardRequest(request, "account");
  if (denied) return denied;
  const type = request.headers
    .get("content-type")
    ?.split(";")[0]
    .trim()
    .toLowerCase();
  if (type !== "application/json") return error("Expected JSON.", 415);
  const size = Number(request.headers.get("content-length"));
  if (!Number.isSafeInteger(size) || size <= 0 || size > 4096)
    return error("Check the request size.", 413);
  try {
    const body = await readJson(request, 4096).catch(() => null);
    if (body && typeof body === "object" && "action" in body &&
        (body.action === "login" || body.action === "signup")) {
      const rate = await guardRequest(request, "auth");
      if (rate) return rate;
    }
    const { profile, token } = await changeAccount(
      body,
      request.cookies.get(cookieName)?.value,
    );
    const response = NextResponse.json({ profile }, { headers });
    if (token !== undefined) {
      response.cookies.set(cookieName, token ?? "", {
        httpOnly: true,
        secure: secureCookie(request),
        sameSite: "strict",
        path: "/api",
        maxAge: token ? sessionSeconds : 0,
        ...(token ? {} : {expires:new Date(0)}),
      });
      // Only SQLite ever used /api/account. In Supabase mode a second cookie
      // with this name shadows the new /api marker when Next merges cookies.
      if (!cloudEnabled() && request.cookies.has(cookieName)) {
        response.headers.append("Set-Cookie", cookieName + "=; Path=/api/account; Max-Age=0; HttpOnly; SameSite=Strict" +
          (secureCookie(request) ? "; Secure" : ""));
      }
    }
    return response;
  } catch (reason) {
    return failure(reason);
  }
}
