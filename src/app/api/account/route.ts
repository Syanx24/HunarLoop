import { NextResponse, type NextRequest } from "next/server";
import {
  AccountError,
  changeAccount,
  currentProfile,
  sessionSeconds,
} from "@/server/local-accounts";

export const runtime = "nodejs";

const cookieName = "hunarloop_session";
const headers = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
};

function local(request: NextRequest) {
  const host = request.headers.get("host");
  const site = request.headers.get("sec-fetch-site");
  const origin = request.headers.get("origin");
  // Next normalizes numeric loopback URLs to localhost. Match the browser's
  // original Host, including its port, when checking the Origin instead.
  return (
    !!host &&
    /^(?:127\.0\.0\.1|localhost|\[::1\])(?::\d{1,5})?$/.test(host) &&
    (!site ||
      site === "same-origin" ||
      (request.method === "GET" && site === "none")) &&
    ((request.method === "GET" && !origin) ||
      origin === request.nextUrl.protocol + "//" + host)
  );
}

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
        path: "/api/account",
        maxAge: token ? sessionSeconds : 0,
      });
    }
    return response;
  } catch (reason) {
    return failure(reason);
  }
}
