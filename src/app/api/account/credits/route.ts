import type { NextRequest } from "next/server";
import { z } from "zod";
import { creditUser, isCreditAdmin } from "@/server/credit-user";
import { headers, local } from "@/server/local-request";
import { CreditError, mockPurchase, wallet } from "@/server/credits";
import { configured } from "@/server/sarvam";

export const runtime = "nodejs";

const checkout = z.strictObject({
  amount: z.int().min(1).max(10),
  requestId: z.uuid(),
});

function result(data: unknown, status = 200) {
  return Response.json(data, { status, headers });
}

async function credits(request: NextRequest) {
  if (!local(request)) return result({ wallet: null }, 403);
  try {
    const id = creditUser(request);
    if (!id) return result({ wallet: null }, request.method === "GET" ? 200 : 401);
    let current;
    if (request.method === "POST") {
      const length = Number(request.headers.get("content-length"));
      if (request.headers.get("content-type")?.split(";")[0] !== "application/json" ||
          !Number.isSafeInteger(length) || length < 1 || length > 512) return result({}, 400);
      const parsed = checkout.safeParse(await request.json().catch(() => null));
      if (!parsed.success) return result({}, 422);
      current = mockPurchase(id, parsed.data.amount, parsed.data.requestId);
    } else {
      current = wallet(id);
    }
    return result({ wallet: { ...current, enabled: current.enabled && configured() }, id, admin: isCreditAdmin(id) });
  } catch (error) {
    return result({ wallet: null }, error instanceof CreditError ? error.status : 503);
  }
}
export { credits as GET, credits as POST };
