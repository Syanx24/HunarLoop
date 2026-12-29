import { randomUUID } from "node:crypto";
import { mkdtempDisposableSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { spokenLanguages, type Profile } from "@/lib/profile";
import type { RolePath, RoleState } from "@/lib/roleplay";
import { salesLesson } from "@/lib/sales";
import { POST } from "@/app/api/account/roleplay/route";
import { POST as directPost } from "@/app/api/practice/roleplay/route";
import { currentProfile } from "./local-accounts";
import { configureCredits, creditReport, wallet } from "./credits";
import { startRole, findRole, reply } from "./roleplay";
import { readFeedback } from "./feedback-ticket";
import { voices } from "./voices";

vi.mock("server-only", () => ({}));
vi.mock("./local-accounts", () => ({ currentProfile: vi.fn(), creditAccounts: () => ["learner"] }));

const provider = vi.fn<typeof fetch>();
const account: Profile = {
  name: "Ria",
  email: "ria@example.test",
  goal: "job",
  role: "student",
  skill: "sales",
  language: "bn",
  completed: 0,
  readyForPractice: false,
};
const host = "127.0.0.1:3137";
const origin = "http://" + host;
const base: RolePath = { skill: "sales", language: "bn", lesson: 0 };

function post(input: object, cookie = "A") {
  const body = JSON.stringify({ ...base, ...input });
  return POST(
    new NextRequest(origin + "/api/account/roleplay", {
      method: "POST",
      body,
      headers: {
        host, origin,
        cookie: "hunarloop_session=" + cookie,
        "content-type": "application/json",
        "content-length": String(Buffer.byteLength(body)),
      },
    }),
  );
}

function charge() {
  return { userId: "learner", requestId: randomUUID() };
}

beforeEach(() => {
  const temp = mkdtempDisposableSync(join(tmpdir(), "hunarloop-role-"));
  vi.stubEnv("HUNARLOOP_DATA_DIR", temp.path);
  configureCredits(true, 100);
  vi.stubEnv("SARVAM_API_KEY", "");
  vi.stubGlobal("fetch", provider);
  vi.mocked(currentProfile).mockReturnValue(account);
  return () => temp.remove();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  provider.mockReset();
  vi.mocked(currentProfile).mockReset();
});

it("provides six complete three-turn conversations per path, no paid calls for samples", async () => {
  vi.stubEnv("SARVAM_API_KEY", "mock-only");
  for (const skill of ["sales", "communication"] as const) {
    for (const language of spokenLanguages) {
      if (skill === "communication" && language !== "en") continue;
      for (let lesson = 0; lesson < 6; lesson++) {
        const path = { skill, language, lesson };
        let state = await startRole("A", path);
        const s = findRole("A", path, state.id);
        expect(state.live).toBe(false);
        expect(state.partner).toBe([2, 3].includes(lesson) ? "Sayan" : "Parthi");
        if (skill === "sales" && state.partner === "Sayan") {
          expect(state.goal).toContain({
            en: "Sayan", hinglish: "सायन", hi: "सायन", bn: "সায়ন", ta: "சாயன",
            pa: "ਸਾਯਨ", od: "ସାୟନ", te: "సాయన్", mr: "सायन", gu: "સાયન", kn: "ಸಾಯನ್", ml: lesson === 2 ? "സായന്റെ" : "സായൻ",
          }[language]);
        }
        for (let turn = 0; turn < 3; turn++) {
          expect(state.samples.length).toBeGreaterThan(1);
          expect(state.turns[turn].prompt.trim()).toBeTruthy();
          state = await reply(s, turn, state.samples[0], true);
          expect(state.live).toBe(false);
        }
        expect(state.samples).toEqual([]);
        expect(state.turns).toHaveLength(3);
        expect(state.report?.score).toBe(100);
        expect(state.report?.feedbackTicket).toBeUndefined();
        expect(state.report?.criteria).toHaveLength(6);
        const sum = state.report!.criteria.reduce((n, c) => n + c.points, 0);
        expect(sum).toBe(state.report?.score);
        for (const criterion of state.report!.criteria) {
          expect(state.turns.some((t) => t.answer?.includes(criterion.evidence))).toBe(true);
        }
      }
    }
  }
  expect(provider).not.toHaveBeenCalled();
});

it("reacts to actual questions, supports reversed discovery and flags an inaccurate sale", async () => {
  const path = { ...base, language: "en" } as const;
  let state = await startRole("A", path);
  const s = findRole("A", path, state.id);
  state = await reply(s, 0, "What is your budget for a plan?");
  expect(state.turns[1].prompt).toContain("250");
  expect(state.mood).toBe("interested");
  state = await reply(s, 1, "How many orders do you expect?");
  expect(state.turns[2].prompt).toContain("12");
  const wrong = state.samples[1];
  state = await reply(s, 2, wrong);
  expect(state.mood).toBe("skeptical");
  expect(state.report!.score).toBeLessThan(100);
  expect(state.report!.criteria[5].evidence).toBe(wrong);
  expect(state.report!.improved).toContain("199");
});

it("protects unlocked lessons, sessions, turn order and fixed prompt content", async () => {
  expect((await post({ kind: "start", lesson: 1 })).status).toBe(409);
  expect((await post({ kind: "start", language: "hi" })).status).toBe(409);
  const state: RoleState = await (await post({ kind: "start" })).json();
  const input = { kind: "reply", turn: 0, id: state.id, text: state.samples[0], sample: true };
  expect((await post(input, "B")).status).toBe(410);
  expect((await post({ ...input, turn: 1 })).status).toBe(409);
  expect((await post({ ...input, text: "bad" })).status).toBe(422);
  const first = await (await post(input)).json();
  expect(await (await post(input)).json()).toEqual(first);
  expect((await post({ ...input, text: state.samples[1] })).status).toBe(409);
  expect((await post({ kind: "voice", turn: 0, id: state.id, text: "custom" })).status).toBe(400);
  vi.mocked(currentProfile).mockReturnValue(null);
  expect((await post({ kind: "start" })).status).toBe(401);
  expect(provider).not.toHaveBeenCalled();
});

it("includes prior turns in the model request and discards invented evidence", async () => {
  vi.stubEnv("SARVAM_API_KEY", "mock-only");
  const path = { ...base, skill: "communication", language: "en" } as const;
  const initial = await startRole("A", path, charge());
  const session = findRole("A", path, initial.id);
  const answer = "I'm a student applying for the support role.";
  provider.mockImplementation(async (_url, init) => {
    const body = JSON.parse(String(init?.body));
    const context = JSON.parse(body.messages[1].content);
    const content = JSON.stringify({
      clarity: true, grammar: true, empathy: true, problemSolving: true,
      relevance: true, accuracy: true,
      quote: context.transcript.length === 1 ? "student" : "invented quote",
      reaction: "Your interest in support stands out.",
    });
    return Response.json({ choices: [{ message: { content } }] });
  });
  const [a, b] = await Promise.all([reply(session, 0, answer), reply(session, 0, answer)]);
  expect(a).toEqual(b);
  expect(a.turns[1].prompt).toContain("interest in support");
  expect(provider).toHaveBeenCalledTimes(1);
  const next = await reply(session, 1, "No idea.");
  expect(next.live).toBe(false);
  expect(wallet("learner")).toMatchObject({ balance: 19, consumed: 1 });
  expect(creditReport(["learner"]).spentToday).toBeGreaterThan(0);
  expect(next.mood).toBe("skeptical");
  const sent = JSON.parse(String(provider.mock.calls[1][1]?.body));
  expect(JSON.parse(sent.messages[1].content).transcript[0].answer).toBe(answer);
  expect(sent.model).toBe("sarvam-105b-conversations");
});

it("keeps the learner's project facts separate from examples and coaches on the last turn", async () => {
  vi.stubEnv("SARVAM_API_KEY", "mock-only");
  const path = { skill: "communication", language: "en", lesson: 1 } as const;
  const initial = await startRole("A", path, charge());
  const session = findRole("A", path, initial.id);
  const responses = [
    "We built a booking app because students kept losing study rooms.",
    "I spoke to six students and designed a calendar that flagged double bookings.",
    "Students liked it, but we did not measure the result.",
  ];
  const coach = "You described your design. Compare booking conflicts before and after the change.";
  provider.mockImplementation(async (_, init) => {
    const body = JSON.parse(String(init?.body));
    const input = JSON.parse(body.messages[1].content);
    const content = JSON.stringify({
      clarity: true, grammar: true, empathy: true, problemSolving: !input.final,
      relevance: true, accuracy: !input.final, quote: input.latestReply,
      reaction: "You said six instead of five.",
      ...(input.final ? { coaching: coach } : {}),
    });
    return Response.json({ choices: [{ message: { content } }] });
  });
  let state = initial;
  for (const [turn, answer] of responses.entries()) {
    state = await reply(session, turn, answer);
    const current = wallet("learner");
    expect(current).toMatchObject({ balance: 19 - turn, consumed: turn + 1 });
    expect(current.history[0]).toMatchObject({ kind: "voice", question: turn + 1, delta: -1 });
    const input = JSON.parse(String(provider.mock.calls[turn][1]?.body));
    expect(input.messages[1].content).not.toMatch(/five students|library study slots/i);
    expect(JSON.parse(input.messages[1].content)).toHaveProperty("objective");
    expect(state.turns.at(-1)?.prompt).not.toContain("instead of five");
  }
  expect(provider).toHaveBeenCalledTimes(3);
  expect(wallet("learner")).toMatchObject({ balance: 17, consumed: 3 });
  expect(await reply(session, 2, responses[2])).toEqual(state);
  expect(provider).toHaveBeenCalledTimes(3);
  expect(wallet("learner").balance).toBe(17);
  expect(state.report).toMatchObject({ liveTurns: 3, coaching: coach });
  const ticket = state.report!.feedbackTicket!;
  expect(readFeedback("learner", ticket)).toMatchObject({ source: "en", text: coach });
  expect(readFeedback("other", ticket)).toBeUndefined();
  expect(state.report?.improved).toContain("[metric]");
  expect(JSON.stringify(state.report)).not.toMatch(/five students|library study slots/i);
});

it("answers a Bengali discovery question directly, even when the model misreads a paraphrase", async () => {
  vi.stubEnv("SARVAM_API_KEY", "mock-only");
  const path = { ...base, lesson: 1 };
  const session = findRole("A", path, (await startRole("A", path, charge())).id);
  provider.mockImplementation(async (_, init) => {
    const input = JSON.parse(JSON.parse(String(init?.body)).messages[1].content);
    const content = JSON.stringify({
      clarity: false, grammar: true, empathy: true, problemSolving: false,
      relevance: false, accuracy: false, quote: input.latestReply,
      reaction: "দামের কথা ভেবে আপনি সন্তুষ্ট।",
    });
    return Response.json({ choices: [{ message: { content } }] });
  });
  const first = await reply(session, 0, "বুঝতে পারছি। বাড়তি খরচ নিয়ে আপনার চিন্তা কী?");
  expect(first.turns[1].prompt).toContain("৪৫০");
  expect(first.mood).toBe("interested");
  const second = await reply(session, 1, "ঠিক আছে, আপনার দোকানে এখন মাসে কতগুলো অর্ডার আসে?");
  expect(second.turns[2].prompt).toContain("৩৫");
  expect(second.turns[2].prompt).not.toContain("সন্তুষ্ট");
  expect(second.mood).toBe("interested");
  const last = await reply(session, 2, second.samples[0], true);
  expect(last.report?.liveTurns).toBe(2);
  expect(wallet("learner")).toMatchObject({ balance: 18, consumed: 2 });
  expect(last.report?.score).toBe(100);
});

it("does not bill a question for playing or repeating its prompt and retains provider spend", async () => {
  vi.stubEnv("SARVAM_API_KEY", "mock-only");
  const start = { kind: "start", live: true, requestId: randomUUID() };
  expect((await post({ ...start, requestId: undefined })).status).toBe(400);
  expect((await post({ ...start, amount: 0 })).status).toBe(400);
  const [first, retry] = await Promise.all([post(start), post(start)]);
  const state = await first.json();
  expect(state.live).toBe(true);
  expect(await retry.json()).toEqual(state);
  expect(wallet("learner").balance).toBe(20);
  expect(provider).not.toHaveBeenCalled();
  provider.mockResolvedValueOnce(Response.json({ audios: [wav(24_000).toString("base64")] }));
  const replay = { kind: "voice", id: state.id, turn: 0 };
  expect((await post(replay)).status).toBe(200);
  expect((await post(replay)).status).toBe(200);
  expect(provider).toHaveBeenCalledTimes(1);
  expect((await post({ kind: "end", id: state.id })).status).toBe(200);
  expect(wallet("learner").balance).toBe(20);
  expect(creditReport(["learner"]).spentToday).toBeGreaterThan(0);
  expect((await post(replay)).status).toBe(410);
  expect((await post(start)).status).toBe(409);
});

it("free calls stay local with a configured key, even with crafted actions or a disabled live budget", async () => {
  vi.stubEnv("SARVAM_API_KEY", "mock-only");
  const start = { kind: "start", live: true, requestId: randomUUID() };
  const paid = await (await post(start)).json();
  configureCredits(false, 100);
  const stopped = await post({ kind: "reply", id: paid.id, turn: 0, text: "What is your budget?" });
  expect(await stopped.json()).toMatchObject({ live: false });
  expect(wallet("learner").balance).toBe(20);
  expect((await post({ ...start, requestId: randomUUID() })).status).toBe(403);
  configureCredits(true, 100);
  const state = await (await post({ kind: "start", live: false })).json();
  expect(state.live).toBe(false);
  expect((await post({ kind: "voice", id: state.id, turn: 0 })).ok).toBe(false);
  const response = await post({ kind: "reply", id: state.id, turn: 0, text: "A custom answer." });
  expect(await response.json()).toMatchObject({ live: false });
  expect(provider).not.toHaveBeenCalled();
  expect(wallet("learner").balance).toBe(20);
});

function direct(input: object, cookie = "") {
  const body = JSON.stringify({ ...base, lesson: 1, ...input });
  return directPost(new NextRequest(origin + "/api/practice/roleplay", {
    method: "POST", body, headers: {
      host, origin, cookie, "content-type": "application/json",
      "content-length": String(Buffer.byteLength(body)),
    },
  }));
}

it("only permits guided guest previews and requires a fresh signed-in direct call", async () => {
  vi.stubEnv("SARVAM_API_KEY", "mock-only");
  const start = { kind: "start", live: true, requestId: randomUUID() };
  expect((await direct(start)).status).toBe(401);
  const guest = await direct({ kind: "start" });
  const cookie = guest.headers.get("set-cookie")!.split(";")[0];
  const state = await guest.json();
  expect(state.live).toBe(false);
  expect((await direct({ kind: "reply", id: state.id, turn: 0, text: "custom" }, cookie)).status).toBe(403);
  expect((await direct({ kind: "voice", id: state.id, turn: 0 }, cookie)).ok).toBe(false);
  const signedIn = "hunarloop_session=A";
  const signed = await direct(start, signedIn);
  expect(signed.ok).toBe(true);
  const id = (await signed.json()).id;
  expect(wallet("learner").balance).toBe(20);
  expect((await direct({ kind: "end", id }, cookie)).status).toBe(410);
  expect((await direct({ kind: "end", id }, signedIn)).status).toBe(200);
  expect(wallet("learner").balance).toBe(20);
  expect(provider).not.toHaveBeenCalled();
});

function wav(rate: number) {
  const b = Buffer.alloc(44 + 12000);
  b.write("RIFF");
  b.writeUInt32LE(b.length - 8, 4);
  b.write("WAVEfmt ", 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(2 * rate, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write("data", 36);
  b.writeUInt32LE(12000, 40);
  for (let i = 44; i < b.length; i += 2) b.writeInt16LE(Math.round(3500 * Math.sin(i / 8)), i);
  return b;
}

async function microphoneRequest(route: "account" | "practice", path: RolePath, id: string, cookie: string) {
  const form = new FormData();
  for (const [k, v] of Object.entries({ ...path, id, kind: "transcribe" }))
    form.set(k, String(v));
  form.set("audio", new Blob([new Uint8Array(wav(16_000))], { type: "audio/wav" }), "mic.wav");
  const body = new Request(origin, { method: "POST", body: form });
  const data = await body.arrayBuffer();
  return new NextRequest(origin + "/api/" + route + "/roleplay", {
    method: "POST",
    body: data,
    headers: {
      host, origin, cookie,
      "content-type": body.headers.get("content-type")!,
      "content-length": String(data.byteLength),
    },
  });
}

it.each(spokenLanguages)("uses the selected %s voice and microphone language for signed-in standalone Sales", async language => {
  vi.stubEnv("SARVAM_API_KEY", "mock-only");
  const path = { ...base, language, lesson: 1 };
  const cookie = "hunarloop_session=A";
  const lesson = salesLesson(language, path.lesson);
  const start = await direct({ ...path, kind: "start", live: true, requestId: randomUUID() }, cookie);
  expect(start.status).toBe(200);
  const state: RoleState = await start.json();
  expect(state.live).toBe(true);
  expect(state.turns[0].prompt).toBe(lesson.opening);
  expect(provider).not.toHaveBeenCalled();

  provider.mockResolvedValueOnce(Response.json({ audios: [wav(24_000).toString("base64")] }));
  const audio = await direct({ ...path, id: state.id, kind: "voice", turn: 0 }, cookie);
  expect(audio.status).toBe(200);
  expect(JSON.parse(String(provider.mock.calls[0][1]?.body))).toMatchObject({
    speaker: voices[language][0],
    language_code: language === "hinglish" ? "hi-IN" : language + "-IN",
  });

  const transcript = lesson.questions[0][0];
  provider.mockResolvedValueOnce(Response.json({ transcript }));
  const reply = await directPost(await microphoneRequest("practice", path, state.id, cookie));
  expect(await reply.json()).toEqual({ text: transcript });
  const speech = provider.mock.calls[1][1]?.body as FormData;
  expect(speech.get("language_code")).toBe(language === "hinglish" ? "unknown" : language + "-IN");
  expect(speech.get("mode")).toBe(language === "hinglish" ? "codemix" : "transcribe");
  expect((await direct({ ...path, id: state.id, kind: "end" }, cookie)).status).toBe(200);
  expect(wallet("learner")).toMatchObject({ balance: 20, spendable: 20, consumed: 0 });
  expect(provider).toHaveBeenCalledTimes(2);
});

it("shares only authored voice prompts and accepts valid short microphone audio", async () => {
  vi.stubEnv("SARVAM_API_KEY", "mock-only");
  provider.mockResolvedValueOnce(Response.json({ audios: [wav(24_000).toString("base64")] }));
  provider.mockResolvedValueOnce(Response.json({ transcript: "কত অর্ডার আসবে?" }));
  let id = "";
  for (const cookie of ["A", "B"]) {
    id = (await (await post({ kind: "start", live: true, requestId: randomUUID() }, cookie)).json()).id;
    const response = await post({ kind: "voice", id, turn: 0 }, cookie);
    expect(response.headers.get("content-type")).toBe("audio/wav");
    expect(response.status).toBe(200);
  }
  expect(provider).toHaveBeenCalledTimes(1);
  const result = await POST(await microphoneRequest("account", base, id, "hunarloop_session=B"));
  expect(await result.json()).toEqual({ text: "কত অর্ডার আসবে?" });
  const stt = provider.mock.calls[1][1]?.body as FormData;
  expect(stt.get("language_code")).toBe("bn-IN");
  expect(stt.get("model")).toBe("saaras:v4");
  expect(wallet("learner")).toMatchObject({ balance: 20, consumed: 0 });
});

function successfulMark(text: string) {
  const content = JSON.stringify({
    clarity: true, grammar: true, empathy: true, problemSolving: true,
    relevance: true, accuracy: true, quote: text, reaction: "",
  });
  return Response.json({ choices: [{ message: { content } }] });
}

it.each([1, 2])("keeps exactly %i live charges on hang-up, including a repeated reply", async count => {
  vi.stubEnv("SARVAM_API_KEY", "mock-only");
  const start = { kind: "start", live: true, requestId: randomUUID() };
  const { id } = await (await post(start)).json();
  const texts = ["আপনার দোকানের মাসে কতটা অর্ডার হয়?", "গ্রাহকের সংখ্যা কত হবে বলবেন?"];
  for (let turn = 0; turn < count; turn++) {
    const text = texts[turn];
    provider.mockResolvedValueOnce(successfulMark(text));
    const input = { kind: "reply", id, turn, text };
    const [first, retry] = await Promise.all([post(input), post(input)]);
    expect(await first.json()).toMatchObject({ live: true });
    expect(await retry.json()).toMatchObject({ live: true });
  }
  expect((await post({ kind: "end", id })).status).toBe(200);
  expect(wallet("learner")).toMatchObject({ balance: 20 - count, consumed: count });
  const history = wallet("learner").history.filter(item => item.kind === "voice");
  expect(history.map(item => item.question)).toEqual(count === 1 ? [1] : [2, 1]);
  expect(history.every(item => item.delta === -1)).toBe(true);
  expect(provider).toHaveBeenCalledTimes(count);
  expect((await post(start)).status).toBe(409);
});

it("settles exactly one successful answer when the learner hangs up during processing", async () => {
  vi.stubEnv("SARVAM_API_KEY", "mock-only");
  const { id } = await (await post({ kind: "start", live: true, requestId: randomUUID() })).json();
  const text = "আপনার দোকানের মাসে কতটা অর্ডার হয়?";
  const waiting = Promise.withResolvers<Response>();
  provider.mockReturnValueOnce(waiting.promise);
  const result = post({ kind: "reply", id, turn: 0, text });
  await vi.waitFor(() => expect(provider).toHaveBeenCalledOnce());
  const ending = post({ kind: "end", id });
  await vi.waitFor(() => expect(() => findRole("A", base, id)).toThrow());
  waiting.resolve(successfulMark(text));
  expect((await result).status).toBe(410);
  expect((await ending).status).toBe(200);
  expect(wallet("learner")).toMatchObject({ balance: 19, consumed: 1 });
});
