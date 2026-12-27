import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { trustedHost } from "./server/origin";

export function proxy(request: NextRequest) {
  if (!trustedHost(request)) {
    return new NextResponse("Forbidden", {
      status: 403,
      headers: { "Cache-Control": "no-store" },
    });
  }

  const hosted = process.env.HUNARLOOP_ORIGIN !== undefined || process.env.VERCEL === "1";
  const dev = process.env.NODE_ENV === "development" && !hosted;
  const nonce = randomBytes(18).toString("base64");
  const policy = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    `style-src 'self' ${dev ? "'unsafe-inline'" : `'nonce-${nonce}'`}`,
    // React renders dynamic progress, waveform and animation styles on elements.
    "style-src-attr 'unsafe-inline'",
    dev ? `connect-src 'self' ws://${request.headers.get("host")}` : "connect-src 'self'",
    "img-src 'self' data:",
    "font-src 'self'",
    "media-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-src 'none'",
    "frame-ancestors 'none'",
  ];
  if (hosted) policy.push("upgrade-insecure-requests");
  const csp = policy.join("; ");

  // Next extracts the nonce from the request CSP during dynamic rendering.
  const headers = new Headers(request.headers);
  headers.delete("x-hunarloop-proxy");
  headers.delete("x-hunarloop-client");
  headers.delete("x-forwarded-for");
  headers.set("x-nonce", nonce);
  headers.set("Content-Security-Policy", csp);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", csp);
  response.headers.set("Cache-Control", "private, no-store");
  if (hosted) response.headers.set("Strict-Transport-Security", "max-age=31536000");
  return response;
}

export const config = {
  // API handlers authenticate the original proxy headers themselves.
  matcher: "/((?!api(?:/|$)|_next/|episodes/|.*\\.(?:ico|svg|png)$).*)",
};
