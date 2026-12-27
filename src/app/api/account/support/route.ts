import type { NextRequest } from "next/server";
import { handleSupport } from "@/server/support-route";

export const runtime = "nodejs";

function reports(request: NextRequest) {
  return handleSupport(request, false);
}

export { reports as GET, reports as POST };
