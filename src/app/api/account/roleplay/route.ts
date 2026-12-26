import type { NextRequest } from "next/server";
import { handleRoleplay } from "@/server/roleplay-route";

export const runtime = "nodejs";

export function POST(request: NextRequest) {
  return handleRoleplay(request, "course");
}
