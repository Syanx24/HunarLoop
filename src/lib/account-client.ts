import type { Profile, ProfileDetails, Skill } from "@/lib/profile";

type Action =
  | (Omit<Profile, "admin" | "accountId" | "completed" | "readyForPractice" | "journey"> & {
      action: "signup";
      password: string;
    })
  | {
      action: "theory" | "complete";
      skill: Skill;
      language: Profile["language"];
      lesson: number;
    }
  | {
      action: "activity";
      skill: Skill;
      language: Profile["language"];
      step: number;
      result: "pass" | "miss" | "skip";
      score?: number;
    }
  | { action: "login"; email: string; password: string }
  | { action: "logout" }
  | ({ action: "editProfile" } & ProfileDetails)
  | {
      action: "update";
      skill: Skill;
      language?: Profile["language"];
    };

export async function account(
  action?: Action,
  signal?: AbortSignal,
): Promise<Profile | null> {
  const res = await fetch("/api/account", {
    method: action ? "POST" : "GET",
    cache: "no-store",
    signal: signal
      ? AbortSignal.any([signal, AbortSignal.timeout(15000)])
      : AbortSignal.timeout(15000),
    headers: action ? { "Content-Type": "application/json" } : {},
    body: action ? JSON.stringify(action) : undefined,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data || !("profile" in data))
    throw new Error(
      data?.error || "We couldn’t reach your account. Please try again.",
    );
  return data.profile;
}
