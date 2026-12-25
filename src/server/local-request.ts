import type { NextRequest } from "next/server";

export const cookieName = "hunarloop_session";
export const headers = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
};

export function local(request: NextRequest) {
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
