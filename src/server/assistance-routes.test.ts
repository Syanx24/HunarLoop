import { mkdtempDisposableSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { POST as dictate } from "@/app/api/account/support/dictate/route";
import { POST as translate } from "@/app/api/account/feedback/translate/route";
import { configureCredits, creditReport } from "./credits";
import { feedbackTicket } from "./feedback-ticket";
import { changeAccount } from "./local-accounts";
import { cookieName } from "./local-request";
import { spokenLanguages } from "@/lib/profile";
import { communicationSuggestions } from "./communication-suggestions";
import { gapReferences, gapReport, gapWording } from "./roleplay-grading";
import { roleScene } from "./roleplay-scenes";
import { refundCopy } from "./sarvam";
import { reportCopy } from "./feedback-copy";
import { interviewQuestions } from "./interview-cases";

vi.mock("server-only", () => ({}));
const provider = vi.fn<typeof fetch>();
const host = "127.0.0.1:3137";
const origin = "http://" + host;

async function register(name: string) {
  const { profile, token } = await changeAccount({
    action: "signup", name, email: name + "@example.test", password: "offline-only",
    skill: "communication", language: "en", goal: "job", role: "student",
  });
  return { id: profile!.accountId!, token: token! };
}

function post(path: string, token: string, input: object, from = origin) {
  const audio = input instanceof Uint8Array;
  const body = audio ? new Blob([new Uint8Array(input)]) : JSON.stringify(input);
  return new NextRequest(origin + "/api/account/" + path, {
    method: "POST", body,
    headers: {
      host, origin: from, cookie: cookieName + "=" + token,
      "content-type": audio ? "audio/wav" : "application/json",
      "content-length": String(typeof body === "string" ? Buffer.byteLength(body) : body.size),
    },
  });
}

function wav(seconds = 1) {
  const clip = Buffer.alloc(44 + seconds * 32_000);
  clip.write("RIFF");
  clip.writeUInt32LE(clip.length - 8, 4);
  clip.write("WAVEfmt ", 8);
  clip.writeUInt32LE(16, 16);
  clip.writeUInt16LE(1, 20);
  clip.writeUInt16LE(1, 22);
  clip.writeUInt32LE(16000, 24);
  clip.writeUInt32LE(32000, 28);
  clip.writeUInt16LE(2, 32);
  clip.writeUInt16LE(16, 34);
  clip.write("data", 36);
  clip.writeUInt32LE(clip.length - 44, 40);
  return clip;
}

beforeEach(() => {
  const dir = mkdtempDisposableSync(join(tmpdir(), "hl-assistance-"));
  vi.stubEnv("HUNARLOOP_DATA_DIR", dir.path);
  vi.stubEnv("SARVAM_API_KEY", "offline-test");
  vi.stubGlobal("fetch", provider);
  configureCredits(true, 5);
  return () => dir.remove();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  provider.mockReset();
});

const mic = "support/dictate?locale=bn";
const feedback = "feedback/translate";

it("only accepts valid same-origin audio from members and returns just the editable text", async () => {
  const { id, token } = await register("owner");
  expect((await dictate(post(mic, "", wav()))).status).toBe(401);
  expect((await dictate(post(mic, token, wav(), "https://other.example"))).status).toBe(403);
  expect((await dictate(post(mic + "&locale=hi", token, wav()))).status).toBe(400);
  expect((await dictate(post(mic, token, { file: "a" }))).status).toBe(415);
  expect((await dictate(post(mic, token, new Uint8Array(3200)))).status).toBe(422);
  expect((await dictate(post(mic, token, wav(31)))).status).toBe(413);
  expect(provider).not.toHaveBeenCalled();
  provider.mockResolvedValueOnce(Response.json({ text: "শব্দ আসছে না।", transcript: "private", degraded: null }));
  const response = await dictate(post(mic, token, wav(30)));
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toContain("no-store");
  expect(await response.json()).toEqual({ text: "শব্দ আসছে না।" });
  expect(creditReport([id])).toMatchObject({ spentToday: 0.25, users: [], consumed: 0 });
  provider.mockResolvedValueOnce(Response.json({ text: "" }));
  expect((await dictate(post(mic, token, wav()))).status).toBe(422);
});

it("translates only the signed-in learner's current feedback and preserves the original for free", async () => {
  const { id, token } = await register("owner");
  const other = await register("other");
  const text = "Offer a date.";
  const ticket = feedbackTicket(id, "en", text)!;
  const selection = { ticket, target: "bn" };
  expect((await translate(post(feedback, "", selection))).status).toBe(401);
  expect((await translate(post(feedback, other.token, selection))).status).toBe(403);
  expect((await translate(post(feedback, token, { ...selection, text }))).status).toBe(400);
  expect((await translate(post(feedback, token, { ...selection, target: "fr" }))).status).toBe(400);
  expect((await translate(post(feedback, token, { ...selection, ticket: "bad" }))).status).toBe(403);
  expect(await (await translate(post(feedback, token, { ticket, target: "en" }))).json()).toEqual({ text });
  expect(provider).not.toHaveBeenCalled();
  provider.mockResolvedValueOnce(Response.json({ translated_text: "একটি তারিখ দিন।" }));
  const result = await translate(post(feedback, token, selection));
  expect(result.headers.get("cache-control")).toContain("no-store");
  expect(await result.json()).toEqual({ text: "একটি তারিখ দিন।" });
  expect(provider).toHaveBeenCalledTimes(1);
  expect(creditReport([id])).toMatchObject({ spentToday: 0.026, users: [], consumed: 0 });
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.advanceTimersByTime(61 * 60_000);
  expect((await translate(post(feedback, token, selection))).status).toBe(403);
  expect(provider).toHaveBeenCalledTimes(1);
});

it("translates a complete readiness report with one coaching request, without sending answers or scores", async () => {
  const { id, token } = await register("speaker");
  const marks = [0, 1, 2].map(stage => ({
    stage, passed: [true, true, true, stage === 0, true, true], quote: "My original answer " + stage,
  }));
  const path = { skill: "communication", lesson: 1 } as const;
  const report = gapReport(roleScene({ ...path, language: "en" }), marks);
  const refs = gapReferences(marks, report.criteria);
  const ticket = feedbackTicket(id, "en", "Describe your role.", {
    ...path, kind: "readiness", hasCoaching: true, retries: [false, false], reversed: false, ...refs,
  });
  provider.mockResolvedValueOnce(Response.json({ translated_text: "আপনার ভূমিকা ব্যাখ্যা করুন।" }));
  const response = await translate(post(feedback, token, { ticket, target: "bn" }));
  const body = await response.json();
  expect(body.text).toBe("আপনার ভূমিকা ব্যাখ্যা করুন।");
  expect(body.gap.criteria.map((row: { label: string }) => row.label))
    .toEqual(["স্পষ্টতা", "ব্যাকরণ", "সহমর্মিতা", "সমাধান", "প্রাসঙ্গিকতা", "নির্ভুলতা"]);
  expect(body.gap.criteria[3].advice).toContain(communicationSuggestions.bn[1][1]);
  expect(body.gap.improved).toBe(communicationSuggestions.bn[1][1]);
  expect(body.gap.next).toContain("সমাধান");
  expect(JSON.stringify(body)).not.toMatch(/My original answer|evidence|points|score|Try saying/);
  expect(provider).toHaveBeenCalledOnce();
  expect(JSON.parse(String(provider.mock.calls[0][1]?.body)).input).toBe("Describe your role.");
});

it("covers every example and criterion in all six lessons, even with no AI summary", async () => {
  const { id, token } = await register("learner");
  const refs = { misses: [0, 1, 2, 0, 1, 2], weakest: 3, improvementStage: 2 };
  for (const language of spokenLanguages) {
    for (let lesson = 0; lesson < 6; lesson++) {
      for (const skill of ["communication", "sales"] as const) {
        const scene = roleScene({ skill, language, lesson });
        const examples = skill === "communication" && language !== "en"
          ? communicationSuggestions[language][lesson] : scene.stages.map(stage => stage.template ?? stage.example);
        expect(examples).toHaveLength(3);
        const wording = gapWording(scene, refs, examples);
        expect(wording.improved).toBe(examples[2]);
        expect(wording.next).toContain(scene.language.labels[3]);
        for (const [i, row] of wording.criteria.entries()) {
          expect(row.label).toBe(scene.language.labels[i]);
          expect(row.advice).toContain(examples[i % 3]);
          if (language !== "en") expect(row.advice).not.toContain("Try saying");
        }
      }
    }
  }
  const ticket = feedbackTicket(id, "bn", "পরের ধাপ", {
    kind: "readiness", lesson: 1, skill: "sales", hasCoaching: false, retries: [false, true], reversed: true, ...refs,
  });
  configureCredits(false, 0);
  const body = await (await translate(post(feedback, token, { ticket, target: "ta" }))).json();
  const target = roleScene({ skill: "sales", language: "ta", lesson: 1 });
  expect(body.gap).toEqual(gapWording(target, refs));
  expect(body.questions[1]).toContain(target.sales!.questions[1][1]);
  expect(body.questions[2]).toContain(target.sales!.questions[0][1]);
  expect(body.text).toBe(body.gap.next);
  expect(provider).not.toHaveBeenCalled();
});

it("uses localized refund copy and translates only the custom customer line when present", async () => {
  const { id, token } = await register("callback");
  const copy = refundCopy("en", "accurate");
  const local = refundCopy("bn", "accurate");
  for (const reply of [copy.reply, "Can we follow up on R42?"]) {
    const ticket = feedbackTicket(id, "en", copy.feedback, { kind: "refund", verdict: "accurate", reply });
    const custom = reply !== copy.reply;
    provider.mockResolvedValueOnce(Response.json({ translated_text: custom ? "খবর নেব?" : "ভালো হয়েছে।" }));
    const body = await (await translate(post(feedback, token, { ticket, target: "bn" }))).json();
    expect(body).toEqual(custom ? { text: local.feedback, reply: "খবর নেব?" } : { text: "ভালো হয়েছে।", reply: local.reply });
    expect(JSON.parse(String(provider.mock.calls.at(-1)?.[1]?.body)).input).toBe(custom ? reply : copy.feedback);
  }
  expect(provider).toHaveBeenCalledTimes(2);
});

it.each(spokenLanguages)("reconstructs question order, retries and both interview variants in %s", language => {
  for (let lesson = 0; lesson < 6; lesson++) {
    const path = {
      kind: "readiness", skill: "communication", lesson, hasCoaching: true, reversed: false,
      misses: Array(6).fill(null), weakest: 5, improvementStage: null,
    } as const;
    const regular = reportCopy(language, "Summary", { ...path, retries: [false, false] });
    const retry = reportCopy(language, "Summary", { ...path, retries: [true, true] });
    const lines = [...regular.questions!, ...retry.questions!.slice(1)];
    expect(new Set(lines).size).toBe(5);
    expect(lines.every(line => line?.trim().length > 8)).toBe(true);
    expect(regular.gap?.improved).toBe("");
    expect(regular.gap?.next).toBe(roleScene({ ...path, language }).language.strength);
  }
  for (const alternate of [true, false]) {
    for (const skill of ["dsa", "aiml", "communication", "sales"] as const) {
      const track = skill === "dsa" ? "cpp" : skill === "aiml" ? "python" : "en";
      const { questions } = reportCopy(language, "Summary", { kind: "interview", track, skill, alternate });
      expect(questions).toHaveLength(6);
      expect(questions!.every(line => line?.trim().length > 8 && !/[{}]|undefined/.test(line))).toBe(true);
      const script = interviewQuestions({ skill, interview: track, language }, alternate);
      if (skill === "communication" && language !== "en") expect(questions).not.toEqual(script);
      else expect(questions).toEqual(script);
    }
  }
});

it("meters both language legs and stops when the admin budget runs out", async () => {
  const { id, token } = await register("owner");
  const ticket = feedbackTicket(id, "bn", "ভালো")!;
  const selection = { ticket, target: "pa" };
  provider.mockResolvedValueOnce(Response.json({ translated_text: "Good" }))
    .mockResolvedValueOnce(Response.json({ translated_text: "ਵਧੀਆ" }));
  expect(await (await translate(post(feedback, token, selection))).json()).toEqual({ text: "ਵਧੀਆ", english: { text: "Good" } });
  expect(provider).toHaveBeenCalledTimes(2);
  configureCredits(true, 0.03);
  provider.mockResolvedValueOnce(Response.json({ translated_text: "Good" }));
  expect((await translate(post(feedback, token, selection))).ok).toBe(false);
  expect(provider).toHaveBeenCalledTimes(3);
  configureCredits(false, 0);
  expect((await dictate(post(mic, token, wav()))).ok).toBe(false);
  expect((await translate(post(feedback, token, selection))).ok).toBe(false);
  expect(provider).toHaveBeenCalledTimes(3);
});
