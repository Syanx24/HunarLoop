import type { NextRequest } from "next/server";
import { z } from "zod";
import { creditUser, isCreditAdmin } from "@/server/credit-user";
import { registeredAccounts, setAccountBlocked } from "@/server/account-store";
import type { AdminReport } from "@/lib/credits";
import { guardRequest, headers, readJson } from "@/server/local-request";
import { configureCredits, CreditError, creditReport, provisionJudge, reviewTopUp } from "@/server/credit-store";
import { configured } from "@/server/sarvam";

export const runtime = "nodejs";
const id = z.string().regex(/^[a-f0-9]{32}$/);
const change = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("judge"), id }),
  z.strictObject({ action: z.enum(["block", "unblock"]), id }),
  z.strictObject({ action: z.enum(["approve", "decline"]), id, requestId: z.uuid() }),
  z.strictObject({action: z.literal("configure"), enabled: z.boolean(), dailyLimit: z.number().min(0).max(100000)}),
]);

function error(status: number) {
  return Response.json({error: "Request unavailable."}, {headers, status});
}

async function dashboard(request: NextRequest) {
  const denied = await guardRequest(request, "credits");
  if (denied) return denied;
  try {
    const userId = await creditUser(request);
    if (!userId || !isCreditAdmin(userId)) return error(403);
    if (request.method === "POST") {
      const length = Number(request.headers.get("content-length"));
      if (request.headers.get("content-type")?.split(";")[0] !== "application/json" ||
          !Number.isSafeInteger(length) || length < 1 || length > 512) return error(400);
      const body = change.safeParse(await readJson(request, 512).catch(() => null));
      if (!body.success) return error(422);
      const command = body.data;
      if (command.action === "configure") {
        if (command.enabled && command.dailyLimit <= 0) return error(422);
        await configureCredits(command.enabled, command.dailyLimit);
      } else if (command.action === "block" || command.action === "unblock") {
        if (isCreditAdmin(command.id)) return error(403);
        if (!(await setAccountBlocked(command.id, command.action === "block"))) return error(404);
      } else {
        const target = (await registeredAccounts()).find(account => account.id === command.id);
        if (!target) return error(404);
        if (target.blocked && command.action !== "decline") return error(409);
        if (command.action === "judge") await provisionJudge(command.id);
        else if ("requestId" in command) await reviewTopUp(command.id, command.requestId, command.action, userId);
      }
    }
    const accounts = (await registeredAccounts()).map(account => ({ ...account, admin: isCreditAdmin(account.id) }));
    const report: AdminReport = { ...(await creditReport(accounts.map(account => account.id))), accounts };
    return Response.json({ report, configured: configured() }, { headers });
  } catch (e) {
    return error(e instanceof CreditError ? e.status : 503);
  }
}
export { dashboard as GET, dashboard as POST };
