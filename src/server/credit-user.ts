import "server-only";
import type { NextRequest } from "next/server";
import { creditAccounts, currentProfile } from "./local-accounts";
import { cookieName } from "./local-request";

export function creditUser(request: NextRequest): string | null {
  const profile = currentProfile(request.cookies.get(cookieName)?.value);
  return profile ? creditAccounts(profile.email)[0] ?? null : null;
}

export { isCreditAdmin } from "./admin-access";
