import type { NextRequest } from "next/server";
import { z } from "zod";
import { creditUser, isCreditAdmin } from "@/server/credit-user";
import { guardRequest, headers, readJson } from "@/server/local-request";
import { claimWelcome, CreditError, requestTopUp, wallet } from "@/server/credit-store";
import { configured } from "@/server/sarvam";

export const runtime = "nodejs";

const command = z.union([
  z.strictObject({ action: z.literal("welcome") }),
  z.strictObject({ amount: z.int().min(1).max(10), requestId: z.uuid() }),
]);

function result(data: unknown, status = 200) {
  return Response.json(data, { status, headers });
}

async function credits(request: NextRequest) {
  const denied = await guardRequest(request, "credits");
  if (denied) return denied;
  try {
    const id = await creditUser(request);
    if (!id) return result({ wallet: null }, request.method === "GET" ? 200 : 401);
    let current;
    if (request.method === "POST") {
      const length = Number(request.headers.get("content-length"));
      if (request.headers.get("content-type")?.split(";")[0] !== "application/json" ||
          !Number.isSafeInteger(length) || length < 1 || length > 512) return result({}, 400);
      const parsed = command.safeParse(await readJson(request, 512).catch(() => null));
      if (!parsed.success) return result({}, 422);
      if ("action" in parsed.data) return result({ showWelcome: await claimWelcome(id) });
      current = await requestTopUp(id, parsed.data.amount, parsed.data.requestId);
    } else {
      current = await wallet(id);
    }
    return result({ wallet: { ...current, enabled: current.enabled && configured() }, id, admin: isCreditAdmin(id) });
  } catch (error) {
    return result({ wallet: null }, error instanceof CreditError ? error.status : 503);
  }
}
export { credits as GET, credits as POST };
