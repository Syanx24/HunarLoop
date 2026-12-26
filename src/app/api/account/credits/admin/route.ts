import type { NextRequest } from "next/server";
import { z } from "zod";
import { creditUser, isCreditAdmin } from "@/server/credit-user";
import { creditAccounts } from "@/server/local-accounts";
import { headers, local } from "@/server/local-request";
import { configureCredits, CreditError, creditReport, provisionJudge } from "@/server/credits";
import { configured } from "@/server/sarvam";

export const runtime = "nodejs";
const change = z.discriminatedUnion("action", [
  z.strictObject({action: z.literal("judge"), id: z.string().regex(/^[a-f0-9]{32}$/)}),
  z.strictObject({action: z.literal("configure"), enabled: z.boolean(), dailyLimit: z.number().min(0).max(100000)}),
]);

function error(status: number) {
  return Response.json({error: "Request unavailable."}, {headers, status});
}

async function dashboard(request: NextRequest) {
  if (!local(request)) return error(403);
  try {
    const userId = creditUser(request);
    if (!userId || !isCreditAdmin(userId)) return error(403);
    if (request.method === "POST") {
      const length = Number(request.headers.get("content-length"));
      if (request.headers.get("content-type")?.split(";")[0] !== "application/json" ||
          !Number.isSafeInteger(length) || length < 1 || length > 512) return error(400);
      const body = change.safeParse(await request.json().catch(() => null));
      if (!body.success) return error(422);
      const command = body.data;
      if (command.action === "judge") {
        if (!creditAccounts().includes(command.id)) return error(404);
        provisionJudge(command.id);
      } else {
        if (command.enabled && command.dailyLimit <= 0) return error(422);
        configureCredits(command.enabled, command.dailyLimit);
      }
    }
    return Response.json({report: creditReport(creditAccounts()), configured: configured()}, {headers});
  } catch (e) {
    return error(e instanceof CreditError ? e.status : 503);
  }
}
export { dashboard as GET, dashboard as POST };
