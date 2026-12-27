import { NextResponse, type NextRequest } from "next/server";
import {
  AccountError,
  changeAccount,
  currentProfile,
  sessionSeconds,
} from "@/server/local-accounts";

import { cookieName, guard, headers, rateLimited, readJson, secureCookie } from "@/server/local-request";

export const runtime = "nodejs";

function error(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers });
}

function failure(reason: unknown) {
  return reason instanceof AccountError
    ? error(reason.message, reason.status)
    : error("Local accounts are unavailable. Please try again.", 503);
}

export function GET(request: NextRequest) {
  const denied = guard(request, "account");
  if (denied) return denied;
  try {
    const profile = currentProfile(request.cookies.get(cookieName)?.value);
    return NextResponse.json({ profile }, { headers });
  } catch (reason) {
    return failure(reason);
  }
}

export async function POST(request: NextRequest) {
  const denied = guard(request, "account");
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
        (body.action === "login" || body.action === "signup") && rateLimited(request, "auth"))
      return error("Too many attempts. Please try again in a minute.", 429);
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
      });
      // Retire cookies issued before the shared practice endpoints required login.
      if (request.cookies.has(cookieName)) {
        response.headers.append("Set-Cookie", cookieName + "=; Path=/api/account; Max-Age=0; HttpOnly; SameSite=Strict" +
          (secureCookie(request) ? "; Secure" : ""));
      }
    }
    return response;
  } catch (reason) {
    return failure(reason);
  }
}
