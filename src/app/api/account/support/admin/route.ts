import type { NextRequest } from "next/server";
import { handleSupport } from "@/server/support-route";

export const runtime = "nodejs";

function supportInbox(request: NextRequest) {
  return handleSupport(request, true);
}

export { supportInbox as GET, supportInbox as POST };
