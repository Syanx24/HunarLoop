import { randomUUID } from "node:crypto";
import { mkdtempDisposableSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { POST } from "@/app/api/account/roleplay/route";
import { POST as guest } from "@/app/api/practice/roleplay/route";
import { readFeedback } from "./feedback-ticket";
import { spokenLanguages, type Profile } from "@/lib/profile";
import type { InterviewPath, RoleState } from "@/lib/roleplay";
import { currentProfile } from "./local-accounts";
import { beginDebit, chargeVoiceQuestion, configureCredits, creditReport, lastInterview, reserveSpend, reverseDebit, settleSpend, wallet } from "./credits";
import { interviewCase } from "./interview-cases";

vi.mock("server-only", () => ({}));
vi.mock("./local-accounts", () => ({ currentProfile: vi.fn(), creditAccounts: () => ["learner"] }));

const provider = vi.fn<typeof fetch>();
const account: Profile = {
  name: "Test", email: "test@example.test", goal: "job", role: "student",
  skill: "dsa", language: "cpp", completed: 0, readyForPractice: false,
};
const path: InterviewPath = { skill: "dsa", interview: "cpp", language: "en" };
const host = "127.0.0.1:3137";
const origin = "http://" + host;
const start = () => ({ kind: "start", live: true, requestId: randomUUID() });

function post(input: object, course = true, cookie = "A") {
  const body = JSON.stringify({ ...path, ...input });
  return (course ? POST : guest)(new NextRequest(origin + "/api/account/roleplay", {
    method: "POST", body, headers: {
      host, origin, cookie: "hunarloop_session=" + cookie, "content-type": "application/json",
      "content-length": String(Buffer.byteLength(body)),
    },
  }));
}

// Keep the real request-rate guard in place without coupling test cases.
let clock = Date.now();
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  clock += 21 * 60_000;
  vi.setSystemTime(clock);
  const dir = mkdtempDisposableSync(join(tmpdir(), "hl-interview-"));
  vi.stubEnv("HUNARLOOP_DATA_DIR", dir.path);
  vi.stubEnv("SARVAM_API_KEY", "offline-test");
  vi.stubGlobal("fetch", provider);
  configureCredits(true, 20);
  vi.mocked(currentProfile).mockReturnValue(account);
  return () => dir.remove();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  provider.mockReset();
  vi.mocked(currentProfile).mockReset();
});

it("requires the actual track, course route and explicit live start, and rejects a client fee override", async () => {
  vi.mocked(currentProfile).mockReturnValueOnce(null);
  expect((await post(start())).status).toBe(401);
  expect((await post({ ...start(), earnedInterview: true })).status).toBe(400);
  expect((await post({ ...start(), freeOnly: true })).status).toBe(409);
  expect((await post({ ...start(), interview: "python" })).status).toBe(403);
  expect((await post({ ...start(), lesson: 2 })).status).toBe(400);
  expect((await post({ kind: "start" })).status).toBe(400);
  expect((await post(start(), false)).status).toBe(403);
  vi.mocked(currentProfile).mockReturnValueOnce({ ...account, skill: "sales", language: "bn" });
  expect((await post({ ...start(), skill: "sales", interview: "bn" })).status).toBe(403);
  configureCredits(false, 20);
  expect((await post(start())).status).toBe(403);
  configureCredits(true, 20);
  for (let i = 0; i < 15; i++) beginDebit("learner", String(i), "evaluation");
  expect((await post(start())).status).toBe(402);
  expect(provider).not.toHaveBeenCalled();
});

it("requires credits for skipped work and offers free attempts at zero balance only after completing it", async () => {
  const journey = { cursor: 24, skipped: [7], review: [], scores: {}, xp: 0, streak: 1 };
  vi.mocked(currentProfile).mockReturnValue({ ...account, completed: 6, journey });
  const paid = await (await post(start())).json();
  expect(wallet("learner")).toMatchObject({ spendable: 14, balance: 20 });
  expect((await post({ kind: "end", id: paid.id })).status).toBe(200);
  for (let i = 0; i < 20; i++) beginDebit("learner", String(i), "evaluation");
  expect((await post(start())).status).toBe(402);
  expect((await post({ ...start(), freeOnly: true })).status).toBe(409);
  vi.mocked(currentProfile).mockReturnValue({ ...account, completed: 6, journey: { ...journey, skipped: [] } });
  configureCredits(false, 20);
  expect((await post(start())).status).toBe(403);
  configureCredits(true, 20);
  const free = await (await post({ ...start(), freeOnly: true })).json();
  expect(free).toMatchObject({ live: true, earnedInterview: true });
  expect(wallet("learner")).toMatchObject({ spendable: 0, balance: 0 });
  expect((await post({ kind: "end", id: free.id })).status).toBe(200);
  expect(provider).not.toHaveBeenCalled();
});

it("never resumes an earlier paid hold when retrying from a free preview", async () => {
  const request = start();
  const first = await (await post(request)).json();
  vi.mocked(currentProfile).mockReturnValue({ ...account, completed: 6 });
  expect((await post({ ...request, freeOnly: true })).status).toBe(409);
  expect((await post({ kind: "end", id: first.id })).status).toBe(200);
  expect(wallet("learner")).toMatchObject({ balance: 20, spendable: 20 });
  expect(provider).not.toHaveBeenCalled();
});

it("has six complete questions and varied cases in every supported skill and language", () => {
  for (const language of spokenLanguages) {
    const paths: InterviewPath[] = [
      { skill: "sales", interview: language, language },
      { skill: "aiml", interview: "python", language },
      ...(["c", "cpp", "java", "python"] as const).map(interview => ({ ...path, interview, language })),
    ];
    if (language === "en") paths.push({ skill: "communication", interview: "en", language });
    for (const p of paths) {
      const scene = interviewCase(p, "test");
      expect(scene.stages).toHaveLength(6);
      expect(new Set(scene.stages.map(q => q.prompt)).size).toBe(6);
      expect(scene.stages).not.toEqual(interviewCase(p, "test", { attempts: 1, score: 48 }).stages);
      for (const stage of scene.stages) {
        expect(stage.prompt.length).toBeGreaterThan(20);
        expect(stage.prompt).not.toMatch(/[{}]|undefined/);
        expect(stage.checks).toHaveLength(2);
      }
    }
  }
});

function mark(quote: string, second = true, summary = "") {
  const content = JSON.stringify({
    first: true, second, reasoning: true, clarity: true, quote,
    transition: summary ? "" : "Let's build on that.", summary,
  });
  return Response.json({ choices: [{ message: { content } }] });
}

it.each<InterviewPath>([
  path,
  { skill: "aiml", language: "ta", interview: "python" },
  { skill: "communication", language: "en", interview: "en" },
  { skill: "sales", language: "bn", interview: "bn" },
])("charges for early access to $skill, then grades a free retake after Advanced", async p => {
  const track = p.skill + ":" + p.interview;
  const feedback = "You explained the first step well. Give a concrete example for the second.";
  for (let attempt = 0; attempt < 2; attempt++) {
    const earned = attempt === 1;
    vi.mocked(currentProfile).mockReturnValue({
      ...account, skill: p.skill, language: p.interview, completed: earned ? 6 : 0,
    });
    const request = { ...p, ...start(), freeOnly: earned || undefined };
    let state: RoleState = await (await post(request)).json();
    const { id } = state;
    expect(state).toMatchObject({ partner: "Sayan", samples: [], live: true });
    expect((await (await post(request)).json()).id).toBe(id);
    expect(!!state.earnedInterview).toBe(earned);
    expect(wallet("learner").spendable).toBe(14);
    for (let turn = 0; turn < 6; turn++) {
      const text = "Answer number " + turn;
      provider.mockResolvedValueOnce(mark(text, turn !== 1 || attempt === 1, turn === 5 ? feedback : ""));
      const reply = { ...p, id, text, kind: "reply", turn };
      const [first, duplicate] = await Promise.all([post(reply), post(reply)]);
      state = await first.json();
      expect(await duplicate.json()).toEqual(state);
      expect(wallet("learner").balance).toBe(earned ? 14 : 20 - turn - 1);
      const chat = JSON.parse(String(provider.mock.calls.at(-1)?.[1]?.body));
      const data = JSON.parse(chat.messages[1].content);
      expect(data.transcript).toHaveLength(turn + 1);
      expect(data.latestAnswer).toBe(text);
      if (turn < 5) {
        expect(state.report).toBeUndefined();
        expect(state.turns.at(-1)?.prompt).toMatch(/^Let's build on that\./);
      }
    }
    const score = attempt ? 100 : 94;
    expect(state.report).toMatchObject({ score, coaching: feedback, liveTurns: 6 });
    expect(readFeedback("learner", state.report!.feedbackTicket!)).toMatchObject({ text: feedback });
    expect(state.report?.previousScore).toBe(attempt ? 94 : undefined);
    expect(state.report?.criteria.map(row => row.evidence)).toEqual(Array.from({ length: 6 }, (_, i) => "Answer number " + i));
    expect(lastInterview("learner", track)).toEqual({ score, attempts: attempt + 1 });
    expect(lastInterview("other", track)).toBeUndefined();
    expect(wallet("learner")).toMatchObject({ balance: 14, spendable: 14, consumed: 6 });
    expect(wallet("learner").history.filter(e => e.kind === "interview").map(e => [e.kind, e.question, e.delta]))
      .toEqual([6, 5, 4, 3, 2, 1].map(n => ["interview", n, -1]));
  }
  const spend = creditReport(["learner"]).features;
  expect(spend.find(row => row.feature === "interview")!.spentToday).toBeGreaterThan(0);
  expect(spend.find(row => row.feature === "voice")!.spentToday).toBe(0);
  expect(provider).toHaveBeenCalledTimes(12);
});

it("blocks sample answers, rejects invented evidence, allows retry and settles partial calls", async () => {
  const { id } = await (await post(start())).json();
  const reply = { id, text: "Index two", turn: 0, kind: "reply" };
  expect((await post({ ...reply, sample: true })).status).toBe(400);
  expect((await post(reply, true, "B")).status).toBe(410);
  expect((await post({ ...reply, turn: 1 })).status).toBe(409);
  provider.mockResolvedValueOnce(mark("invented"));
  expect((await post(reply)).status).toBe(503);
  expect(wallet("learner").balance).toBe(20);
  provider.mockResolvedValueOnce(mark("Index two"));
  expect((await post(reply)).status).toBe(200);
  expect((await post({ kind: "end", id })).status).toBe(200);
  expect(lastInterview("learner", "dsa:cpp")).toBeUndefined();
  expect(wallet("learner")).toMatchObject({ balance: 19, spendable: 19, consumed: 1 });
  expect(provider).toHaveBeenCalledTimes(2);
});

it("uses the spoken language for a technical interview and accepts a mic reply without a lesson number", async () => {
  const call = { interview: "cpp", skill: "dsa", language: "ta" };
  const { id } = await (await post({ ...call, ...start() })).json();
  const wav = Buffer.alloc(960_044);
  wav.write("RIFF");
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(16000, 24);
  wav.writeUInt32LE(32000, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(wav.length - 44, 40);
  const form = new FormData();
  for (const [key, value] of Object.entries({ ...call, id, kind: "transcribe" })) form.set(key, value);
  form.set("audio", new Blob([new Uint8Array(wav)], { type: "audio/wav" }), "reply.wav");
  const upload = new Request(origin, { method: "POST", body: form });
  const body = await upload.arrayBuffer();
  provider.mockResolvedValueOnce(Response.json({ transcript: "இன்டெக்ஸ் இரண்டு" }));
  const response = await POST(new NextRequest(origin + "/api/account/roleplay", {
    method: "POST", body, headers: {
      host, origin, cookie: "hunarloop_session=A", "content-type": upload.headers.get("content-type")!,
      "content-length": String(body.byteLength),
    },
  }));
  expect(await response.json()).toEqual({ text: "இன்டெக்ஸ் இரண்டு" });
  expect((provider.mock.calls[0][1]!.body as FormData).get("language_code")).toBe("ta-IN");
  expect(wallet("learner").balance).toBe(20);
  expect((await post({ ...call, id, kind: "end" })).status).toBe(200);
  expect(wallet("learner").spendable).toBe(20);
});

it("holds the full six, settles four answers when ending early and keeps the other two available", () => {
  const track = "dsa:cpp";
  const request = randomUUID();
  for (let i = 0; i < 14; i++) beginDebit("learner", "evaluation-" + i, "evaluation");
  beginDebit("learner", request, "interview");
  expect(wallet("learner")).toMatchObject({ balance: 6, spendable: 0 });
  expect(() => beginDebit("learner", "extra", "voice")).toThrow(/more LoopCredits/);
  expect(() => chargeVoiceQuestion("learner", request, 1)).toThrow();
  for (const question of [1, 2, 3, 4]) {
    chargeVoiceQuestion("learner", request, question, { track });
    chargeVoiceQuestion("learner", request, question, { track });
    expect(wallet("learner")).toMatchObject({ balance: 6 - question, spendable: 0 });
  }
  reverseDebit("learner", request);
  expect(wallet("learner")).toMatchObject({ balance: 2, spendable: 2 });
  expect(lastInterview("learner", track)).toBeUndefined();
});

it("allows the provider work for six voice questions and caps retries", () => {
  const context = { userId: "learner", feature: "interview", requestId: randomUUID() } as const;
  beginDebit("learner", context.requestId, context.feature);
  for (let n = 0; n < 24; n++) settleSpend(reserveSpend(context, 1000));
  expect(() => reserveSpend(context, 1000)).toThrow(/retry limit/);
  expect(() => chargeVoiceQuestion("learner", context.requestId, 7, { track: "dsa:cpp" })).toThrow();
  reverseDebit("learner", context.requestId);
  expect(wallet("learner").balance).toBe(20);
  expect(creditReport(["learner"]).spentToday).toBeCloseTo(0.024);
});
