import { NextRequest } from "next/server";
import { afterEach, expect, it, vi } from "vitest";
import { directCalls, type RoleState } from "@/lib/roleplay";
import { spokenLanguages } from "@/lib/profile";
import { salesLesson } from "@/lib/sales";
import { copy } from "@/server/roleplay-scenes";
import { POST } from "./route";

vi.mock("server-only", () => ({}));

const host = "127.0.0.1:3137";
const origin = "http://" + host;

function post(data: object, cookie = "", source = origin) {
  const body = JSON.stringify(data);
  return POST(new NextRequest(origin + "/api/practice/roleplay", {
    method: "POST", body,
    headers: { host, origin: source, cookie, "content-type": "application/json",
      "content-length": String(Buffer.byteLength(body)) },
  }));
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it.each(Object.values(directCalls("bn")))("opens a guided $skill guest session and rejects metered calls without login", async (path) => {
  vi.stubEnv("SARVAM_API_KEY", "mock-only");
  const provider = vi.fn();
  vi.stubGlobal("fetch", provider);
  const start = { ...path, kind: "start" };
  expect((await post({ ...start, lesson: 4 })).status).toBe(403);
  expect((await post({ ...start, language: "fr" })).status).toBe(400);
  expect((await post(start, "", "https://example.test")).status).toBe(403);
  const first = await post(start);
  const second = await post(start);
  const session = first.headers.get("set-cookie")!;
  expect(session).toMatch(/HttpOnly/i);
  expect(session).toMatch(/SameSite=strict/i);
  const state = await first.json();
  expect(state.live).toBe(false);
  expect((await post({ ...start, live:true, requestId:crypto.randomUUID() })).status).toBe(401);
  const request = { ...path, kind: "reply", turn: 0, id: state.id, text: state.samples[0], sample: true };
  expect((await post(request)).status).toBe(410);
  expect((await post(request, second.headers.get("set-cookie")!.split(";")[0])).status).toBe(410);
  const own = await post(request, session.split(";")[0]);
  expect((await own.json()).turns).toHaveLength(2);
  expect(provider).not.toHaveBeenCalled();
});

it.each(spokenLanguages)("keeps standalone Sales prompts, replies and the report in %s", async language => {
  const provider = vi.fn();
  vi.stubGlobal("fetch", provider);
  const path = directCalls(language).sales;
  const first = await post({ ...path, kind: "start" });
  expect(first.status).toBe(200);
  const cookie = first.headers.get("set-cookie")!.split(";")[0];
  let state: RoleState = await first.json();
  const lesson = salesLesson(language, 1);
  expect(state.turns[0].prompt).toBe(lesson.opening);
  expect(state.samples).toContain(lesson.questions[0][0]);
  for (let turn = 0; turn < 3; turn++) {
    const input = { ...path, kind: "reply", id: state.id, turn, text: state.samples[0], sample: true };
    if (turn === 0) {
      const other = language === "en" ? "bn" : "en";
      expect((await post({ ...input, language: other }, cookie)).status).toBe(410);
    }
    const result = await post(input, cookie);
    expect(result.status).toBe(200);
    state = await result.json();
  }
  expect(state.report?.criteria.map(item => item.label)).toEqual(copy[language].labels);
  expect(provider).not.toHaveBeenCalled();
});

it("rejects every non-English Communication preview", async () => {
  for (const language of spokenLanguages) {
    if (language === "en") continue;
    const path = directCalls(language).communication;
    expect(path.language).toBe("en");
    expect((await post({ ...path, language, kind: "start" })).status).toBe(403);
  }
});
