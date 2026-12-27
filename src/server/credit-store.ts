import "server-only";

import * as local from "./credits";
import * as cloud from "./pg-credits";
import { cloudEnabled } from "./postgres";

export { CreditError, type SpendContext } from "./credits";

// Keep local operations synchronous. Both implementations share the route contract.
// Never retry a failed PostgreSQL operation against a local wallet.
const store = () => cloudEnabled() ? cloud : local;

export const spendBlockReason = (...args: Parameters<typeof local.spendBlockReason>) => store().spendBlockReason(...args);
export const spendEnabled = (...args: Parameters<typeof local.spendEnabled>) => store().spendEnabled(...args);
export const claimWelcome = (...args: Parameters<typeof local.claimWelcome>) => store().claimWelcome(...args);
export const wallet = (...args: Parameters<typeof local.wallet>) => store().wallet(...args);
export const requestTopUp = (...args: Parameters<typeof local.requestTopUp>) => store().requestTopUp(...args);
export const reviewTopUp = (...args: Parameters<typeof local.reviewTopUp>) => store().reviewTopUp(...args);
export const provisionJudge = (...args: Parameters<typeof local.provisionJudge>) => store().provisionJudge(...args);
export const configureCredits = (...args: Parameters<typeof local.configureCredits>) => store().configureCredits(...args);
export const beginDebit = (...args: Parameters<typeof local.beginDebit>) => store().beginDebit(...args);
export const lastInterview = (...args: Parameters<typeof local.lastInterview>) => store().lastInterview(...args);
export const chargeVoiceQuestion = (...args: Parameters<typeof local.chargeVoiceQuestion>) => store().chargeVoiceQuestion(...args);
export const requireDebit = (...args: Parameters<typeof local.requireDebit>) => store().requireDebit(...args);
export const finishDebit = (...args: Parameters<typeof local.finishDebit>) => store().finishDebit(...args);
export const reverseDebit = (...args: Parameters<typeof local.reverseDebit>) => store().reverseDebit(...args);
export const reserveSpend = (...args: Parameters<typeof local.reserveSpend>) => store().reserveSpend(...args);
export const settleSpend = (...args: Parameters<typeof local.settleSpend>) => store().settleSpend(...args);
export const recordSavings = (...args: Parameters<typeof local.recordSavings>) => store().recordSavings(...args);
export const creditReport = (...args: Parameters<typeof local.creditReport>) => store().creditReport(...args);
