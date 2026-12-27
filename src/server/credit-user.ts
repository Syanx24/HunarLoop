import "server-only";
import type { NextRequest } from "next/server";
import { creditAccounts } from "./local-accounts";
import { currentProfile } from "./account-store";
import { cookieName } from "./local-request";

export async function creditUser(request: NextRequest): Promise<string | null> {
  const profile = await currentProfile(request.cookies.get(cookieName)?.value);
  return profile ? profile.accountId ?? creditAccounts(profile.email)[0] ?? null : null;
}

export { isCreditAdmin } from "./admin-access";
