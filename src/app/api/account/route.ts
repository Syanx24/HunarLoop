import { NextResponse, type NextRequest } from "next/server";
import {
  AccountError,
  changeAccount,
  currentProfile,
  sessionSeconds,
} from "@/server/local-accounts";

import { cookieName, headers, local } from "@/server/local-request";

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
  if (!local(request)) return error("Local access only.", 403);
  try {
    const profile = currentProfile(request.cookies.get(cookieName)?.value);
    return NextResponse.json({ profile }, { headers });
  } catch (reason) {
    return failure(reason);
  }
}

export async function POST(request: NextRequest) {
  if (!local(request)) return error("Local access only.", 403);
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
    const body = await request.json().catch(() => null);
    const { profile, token } = await changeAccount(
      body,
      request.cookies.get(cookieName)?.value,
    );
    const response = NextResponse.json({ profile }, { headers });
    if (token !== undefined) {
      response.cookies.set(cookieName, token ?? "", {
        httpOnly: true,
        secure: request.nextUrl.protocol === "https:",
        sameSite: "strict",
        path: "/api",
        maxAge: token ? sessionSeconds : 0,
      });
      // Retire cookies issued before the shared practice endpoints required login.
      if (request.cookies.has(cookieName)) {
        response.headers.append("Set-Cookie", cookieName + "=; Path=/api/account; Max-Age=0; HttpOnly; SameSite=Strict");
      }
    }
    return response;
  } catch (reason) {
    return failure(reason);
  }
}
