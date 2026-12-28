import { randomUUID } from "node:crypto";
import { mkdtempDisposableSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GET as readAccount } from "@/app/api/account/route";
import { GET as dashboard } from "@/app/api/account/credits/admin/route";
import { GET as preview, POST as podcast } from "@/app/api/account/podcast/route";
import { POST as call } from "@/app/api/account/roleplay/route";
import type { AdminReport } from "@/lib/credits";
import { activityCount, canOpenActivity, interviewEarned, position } from "@/lib/profile";
import { configureCredits, requestTopUp, reserveSpend, settleSpend, wallet } from "./credits";
import { changeAccount, creditAccounts, currentProfile } from "./local-accounts";
import { cookieName } from "./local-request";

vi.mock("server-only", () => ({}));

const host = "127.0.0.1:3137";
const origin = "http://" + host;
const provider = vi.fn<typeof fetch>();
const track = { skill: "dsa", language: "cpp" } as const;

beforeEach(() => {
  const dir = mkdtempDisposableSync(join(tmpdir(), "hl-admin-access-"));
  vi.stubEnv("HUNARLOOP_DATA_DIR", dir.path);
  vi.stubEnv("HUNARLOOP_ADMIN_ID", "");
  vi.stubEnv("SARVAM_API_KEY", "offline-only");
  vi.stubGlobal("fetch", provider);
  return () => dir.remove();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  provider.mockReset();
});

async function register(name: string) {
  const email = name + "@example.test";
  const { token } = await changeAccount({
    action: "signup", name, email, password: "test-only", role: "student", goal: "job", ...track,
  });
  return { token: token!, id: creditAccounts(email)[0] };
}

function request(token: string, path: string, data?: object) {
  const body = JSON.stringify(data);
  return new NextRequest(origin + "/api/account/" + path, {
    method: body ? "POST" : "GET", body,
    headers: {
      host, origin, cookie: cookieName + "=" + token, "content-type": "application/json",
      "content-length": String(Buffer.byteLength(body ?? "")),
    },
  });
}

async function report(token: string): Promise<AdminReport> {
  const response = await dashboard(request(token, "credits/admin"));
  expect(response.status).toBe(200);
  return (await response.json()).report;
}

it("allows testing all four paths without skipping earned progress or trusting role claims", async () => {
  const owner = await register("owner");
  const learner = await register("learner");
  vi.stubEnv("HUNARLOOP_ADMIN_ID", owner.id);
  expect(currentProfile(owner.token)).toMatchObject({ admin: true, completed: 0 });
  expect(currentProfile(learner.token)?.admin).toBeUndefined();
  expect(currentProfile(owner.token)).not.toHaveProperty("salt");
  await expect(changeAccount({ action: "update", ...track, admin: true }, learner.token))
    .rejects.toMatchObject({ status: 422 });
  for (const path of [track, { skill: "aiml", language: "python" },
    { skill: "communication", language: "en" }, { skill: "sales", language: "bn" }]) {
    const admin = (await changeAccount({ action: "update", ...path }, owner.token)).profile!;
    const normal = (await changeAccount({ action: "update", ...path }, learner.token)).profile!;
    expect(admin.accountId).toBe(owner.id);
    expect(normal.accountId).toBe(learner.id);
    expect(owner.id).not.toBe(learner.id);
    // Profile reads must stay scoped to the signed-in account on every path.
    for (const [self, other] of [[owner, learner], [learner, owner]]) {
      const response = await readAccount(new NextRequest(origin + "/api/account?accountId=" + other.id, {
        headers: { host, cookie: cookieName + "=" + self.token },
      }));
      expect(response.headers.get("cache-control")).toContain("no-store");
      const data = await response.json();
      expect(data.profile.accountId).toBe(self.id);
      expect(JSON.stringify(data)).not.toContain(other.id);
    }
    for (let i = 0; i < activityCount; i++) {
      expect(canOpenActivity(admin, i)).toBe(true);
      expect(canOpenActivity(normal, i)).toBe(i === 0);
    }
    expect(canOpenActivity(admin, activityCount)).toBe(false);
    expect(interviewEarned(admin)).toBe(false);
    expect(interviewEarned(normal)).toBe(false);
    const test = { action: "activity", ...path, step: 23, result: "pass", score: 93 };
    await expect(changeAccount(test, learner.token)).rejects.toMatchObject({ status: 409 });
    await expect(changeAccount(test, owner.token)).resolves.toEqual({ profile: admin });
    await expect(changeAccount({ ...test, step: 22, result: "miss" }, owner.token))
      .resolves.toEqual({ profile: admin });
    const skip = { action: "activity", ...path, step: 18, result: "skip" };
    await expect(changeAccount(skip, owner.token)).resolves.toEqual({ profile: admin });
    await expect(changeAccount({ ...skip, step: 17 }, owner.token)).rejects.toMatchObject({ status: 422 });
    expect(position(currentProfile(owner.token)!)).toBe(0);
    const interview = { kind: "start", live: true, requestId: randomUUID(),
      skill: path.skill, interview: path.language, language: path.skill === "sales" ? "bn" : "en" };
    configureCredits(true, 20);
    const early = await call(request(learner.token, "roleplay", interview));
    expect(early.status).toBe(200);
    expect(wallet(learner.id).spendable).toBe(14);
    const opened = await call(request(owner.token, "roleplay", interview));
    expect(opened.status).toBe(200);
    const { id } = await opened.json();
    const end = { kind: "end", id, skill: path.skill, language: interview.language, interview: path.language };
    expect((await call(request(learner.token, "roleplay", { ...end, id: (await early.json()).id }))).status).toBe(200);
    expect(wallet(learner.id).spendable).toBe(20);
    expect((await call(request(owner.token, "roleplay", end))).status).toBe(200);
    expect(wallet(owner.id).spendable).toBe(20);
  }
  const voice = { kind: "start", lesson: 5, skill: "sales", language: "bn" };
  expect((await call(request(learner.token, "roleplay", voice))).status).toBe(409);
  expect((await call(request(owner.token, "roleplay", voice))).status).toBe(200);
  expect((await call(request(owner.token, "roleplay", { ...voice, language: "en" }))).status).toBe(409);
  const pass = { action: "activity", step: 0, skill: "sales", language: "bn", result: "pass" };
  expect((await changeAccount(pass, owner.token)).profile?.journey).toMatchObject({ cursor: 1, xp: 10 });
  vi.stubEnv("HUNARLOOP_ADMIN_ID", "");
  const revoked = currentProfile(owner.token)!;
  expect(interviewEarned(revoked)).toBe(false);
  expect(canOpenActivity(revoked, 23)).toBe(false);
  expect((await call(request(owner.token, "roleplay", voice))).status).toBe(409);
  expect(provider).not.toHaveBeenCalled();
}, 30000);

it("keeps the cost of admin testing inside the daily limit and separate from learner usage", async () => {
  const owner = await register("owner");
  const learner = await register("learner");
  vi.stubEnv("HUNARLOOP_ADMIN_ID", owner.id);
  const episode = { ...track, lesson: 4, spoken: "en" };
  const url = "podcast?skill=dsa&language=cpp&lesson=4&spoken=en";
  expect((await preview(request(learner.token, url))).status).toBe(409);
  expect((await preview(request(owner.token, url))).status).toBe(200);
  expect((await podcast(request(learner.token, "podcast", episode))).status).toBe(409);
  expect((await podcast(request(owner.token, "podcast", { ...episode, generate: true }))).status).toBe(503);
  expect((await report(owner.token)).adminUsage?.spentToday).toBe(0);
  configureCredits(true, 20);
  settleSpend(reserveSpend({ userId: owner.id, feature: "podcast" }, 500_000), 250_000);
  settleSpend(reserveSpend({ userId: learner.id, feature: "podcast" }, 500_000), 500_000);
  const first = await report(owner.token);
  expect(first.users).toHaveLength(0);
  expect(first.spentToday).toBe(0.75);
  expect(first.adminUsage).toMatchObject({ spentToday: 0.25, spentMonth: 0.25, claimed: 0 });
  expect(first.adminUsage?.features.find(f => f.feature === "podcast")?.spentToday).toBe(0.25);

  const claim = randomUUID();
  requestTopUp(owner.id, 10, claim);
  requestTopUp(owner.id, 10, claim);
  const path = { skill: "dsa", interview: "cpp", language: "en" };
  const start = { ...path, kind: "start", live: true, requestId: randomUUID() };
  const state = await (await call(request(owner.token, "roleplay", start))).json();
  const text = "I would check each element of the array once.";
  const content = JSON.stringify({
    first: true, second: true, reasoning: true, clarity: true, quote: text,
    transition: "Let's build on that.", summary: "",
  });
  provider.mockResolvedValueOnce(Response.json({ choices: [{ message: { content } }] }));
  const reply = { ...path, kind: "reply", id: state.id, text, turn: 0 };
  expect((await call(request(owner.token, "roleplay", reply))).status).toBe(200);
  expect((await call(request(owner.token, "roleplay", reply))).status).toBe(200);
  expect(provider).toHaveBeenCalledTimes(1);
  const result = await report(owner.token);
  expect(result.adminUsage?.claimed).toBe(10);
  const interviewCost = result.adminUsage!.features.find(f => f.feature === "interview")!.spentToday;
  expect(interviewCost).toBeGreaterThan(0);
  expect(result.adminUsage!.spentToday).toBeCloseTo(0.25 + interviewCost);
  expect(result.spentToday).toBeCloseTo(0.75 + interviewCost);
  expect(result.users).toMatchObject([{ id: owner.id, balance: 29, consumed: 1 }]);
  expect(result.users[0].history[0]).toMatchObject({ kind: "interview", question: 1, delta: -1 });
  expect(JSON.stringify(result)).not.toContain(text);
  configureCredits(true, 0.75);
  expect((await call(request(owner.token, "roleplay", { ...start, requestId: randomUUID() }))).status).toBe(429);
  expect(provider).toHaveBeenCalledTimes(1);
}, 30000);
