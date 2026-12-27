import "server-only";
import * as local from "./local-accounts";
import * as cloud from "./pg-accounts";
import { cloudEnabled } from "./postgres";
export { AccountError } from "./account-rules";
export { sessionSeconds } from "./local-accounts";

export async function currentProfile(token?: string) {
  return cloudEnabled() ? cloud.currentProfile(token) : local.currentProfile(token);
}

export async function changeAccount(value: unknown, token?: string) {
  return cloudEnabled() ? cloud.changeAccount(value, token) : local.changeAccount(value, token);
}

export async function registeredAccounts() {
  return cloudEnabled() ? cloud.registeredAccounts() : local.registeredAccounts();
}

export async function setAccountBlocked(id: string, blocked: boolean) {
  return cloudEnabled() ? cloud.setAccountBlocked(id, blocked) : local.setAccountBlocked(id, blocked);
}
