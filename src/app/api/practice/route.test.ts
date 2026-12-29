import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { beginDebit, finishDebit, requireDebit, reverseDebit } from "@/server/credits";
import { withSpend } from "@/server/meter";
import { readFeedback } from "@/server/feedback-ticket";
import { POST } from "./route";
import { assess, transcribe, synthesize } from "@/server/sarvam";
import { validRecording } from "@/server/audio";
import { fixedPromptAudio } from "@/server/podcast";
import { spokenLanguages } from "@/lib/profile";
import { question } from "@/lib/scenario";
import { customerVoice } from "@/server/voices";

vi.mock("server-only", () => ({}));
const creditUser = vi.hoisted(() => vi.fn<() => string | null>(() => "learner-1"));
vi.mock("@/server/credit-user", () => ({ creditUser }));
vi.mock("@/server/credits", () => ({
  CreditError: class extends Error {},
  beginDebit: vi.fn(),
  requireDebit: vi.fn(),
  finishDebit: vi.fn(),
  reverseDebit: vi.fn(),
}));
vi.mock("@/server/meter", () => ({
  withSpend: vi.fn((_context: unknown, callback: () => Promise<unknown>) => callback()),
}));
afterEach(() => { vi.clearAllMocks(); });

vi.mock("@/server/podcast", () => ({
  fixedPromptAudio: vi.fn(async () => Buffer.from("mock WAV")),
}));

vi.mock("@/server/sarvam", () => ({
  configured: () => true,
  transcribe: vi.fn(async () => "Test transcript"),
  assess: vi.fn(async () => ({
    verdict: "accurate",
    reply: "Can I use R42?",
    feedback: "Yes.",
  })),
  synthesize: vi.fn(async () => new Uint8Array([1, 2, 3])),
}));
const host = "127.0.0.1:3000";
const origin = "http://" + host;

async function send(input: object, id: string = crypto.randomUUID()) {
  const form = input instanceof FormData;
  const req = new NextRequest(origin + "/api/practice", {
    method: "POST",
    headers: {
      host,
      origin,
      "Idempotency-Key": id,
      "X-LoopCredit-Action": "evaluation",
      ...(form ? {} : { "Content-Type": "application/json" }),
    },
    body: form ? input : JSON.stringify(input),
  });
  req.headers.set(
    "Content-Length",
    String((await req.clone().arrayBuffer()).byteLength),
  );
  return POST(req);
}
function wav(samples: number) {
  const buffer = new ArrayBuffer(44 + samples * 2);
  const bytes = Buffer.from(buffer);
  bytes.write("RIFF");
  bytes.writeUInt32LE(buffer.byteLength - 8, 4);
  bytes.write("WAVEfmt ", 8);
  bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20);
  bytes.writeUInt16LE(1, 22);
  bytes.writeUInt32LE(16000, 24);
  bytes.writeUInt32LE(32000, 28);
  bytes.writeUInt16LE(2, 32);
  bytes.writeUInt16LE(16, 34);
  bytes.write("data", 36);
  bytes.writeUInt32LE(samples * 2, 40);
  return buffer;
}
describe("callback credit boundaries", () => {
  it("keeps guest and unconsented requests out of paid paths", async () => {
    const action = { kind: "answer", language: "en", text: "test" };
    creditUser.mockReturnValueOnce(null);
    expect((await send(action)).status).toBe(401);
    const noIntent = new NextRequest(origin + "/api/practice", {
      method: "POST",
      headers: { origin, host, "Idempotency-Key": crypto.randomUUID() },
      body: JSON.stringify(action),
    });
    expect((await POST(noIntent)).status).toBe(400);
    expect(beginDebit).not.toHaveBeenCalled();
    expect(withSpend).not.toHaveBeenCalled();
  });
  it("fails closed on unavailable credit storage", async () => {
    vi.mocked(beginDebit).mockImplementationOnce(() => { throw new Error("disk locked"); });
    const res = await send({ kind: "answer", language: "en", text: "test" });
    expect(res.status).toBe(503);
    expect(withSpend).not.toHaveBeenCalled();
    expect(assess).not.toHaveBeenCalled();
  });
  it.each(spokenLanguages)("shares only the authored %s opening through the prompt cache", async (language) => {
    const audio = await send({ kind: "speech", speechId: "prompt", language });
    expect(audio.status).toBe(200);
    expect(audio.headers.get("content-type")).toBe("audio/wav");
    expect(fixedPromptAudio).toHaveBeenLastCalledWith(expect.objectContaining({
      text: question[language],
      language_code: (language === "hinglish" ? "hi" : language) + "-IN",
      speaker: customerVoice(language),
    }), false);
    expect(beginDebit).not.toHaveBeenCalled();
    expect(withSpend).not.toHaveBeenCalled();
  });
  it("verifies PCM and enforces the time limit", () => {
    expect(validRecording(wav(320000))).toBe(true);
    expect(validRecording(wav(320001))).toBe(false);
    expect(validRecording(wav(0))).toBe(false);
    const bad = wav(16000);
    new DataView(bad).setUint16(22, 2, true);
    expect(validRecording(bad)).toBe(false);
  });
  it("rejects a renamed file before calling Saaras", async () => {
    const data = new FormData();
    data.set("language", "en");
    data.set("file", new Blob(["broken"], { type: "audio/wav" }), "audio.wav");
    expect((await send(data)).status).toBe(422);
    expect(transcribe).not.toHaveBeenCalled();
    data.set(
      "file",
      new Blob([wav(16000)], { type: "audio/wav" }),
      "valid.wav",
    );
    const id = crypto.randomUUID();
    expect((await send(data, id)).status).toBe(200);
    expect((await send(data, id)).status).toBe(200);
    expect(transcribe).toHaveBeenCalledOnce();
    expect((await send({ kind: "answer", language: "en", text: "Test transcript" }, id)).status).toBe(200);
    expect(beginDebit).toHaveBeenCalledExactlyOnceWith("learner-1", id, "evaluation");
    expect(requireDebit).toHaveBeenCalledExactlyOnceWith("learner-1", id, "evaluation");
    expect(finishDebit).toHaveBeenCalledExactlyOnceWith("learner-1", id);
    expect(withSpend).toHaveBeenCalledTimes(2);
  });
  it("meters the first uncached prompt and releases the hold if cancelled", async () => {
    const id = crypto.randomUUID();
    vi.mocked(fixedPromptAudio).mockRejectedValueOnce(new Error("miss"));
    expect((await send({ kind: "speech", speechId: "prompt", language: "en" }, id)).status).toBe(200);
    expect(beginDebit).toHaveBeenCalledExactlyOnceWith("learner-1", id, "evaluation");
    expect(withSpend).toHaveBeenCalledExactlyOnceWith(
      { userId: "learner-1", feature: "evaluation", requestId: id }, expect.any(Function),
    );
    expect(fixedPromptAudio).toHaveBeenLastCalledWith(expect.anything(), true);
    for (let i = 0; i < 2; i++)
      expect((await send({ kind: "cancel", language: "en" }, id)).status).toBe(200);
    expect(reverseDebit).toHaveBeenCalledExactlyOnceWith("learner-1", id);
    expect((await send({ kind: "answer", language: "en", text: "test" }, id)).status).toBe(409);
    expect(assess).not.toHaveBeenCalled();
  });
  it("releases the credit if cancellation races a pending transcript", async () => {
    const id = crypto.randomUUID();
    const data = new FormData();
    data.set("language", "en");
    data.set("file", new Blob([wav(16000)], { type: "audio/wav" }), "clip.wav");
    let complete!: (value: string) => void;
    vi.mocked(transcribe).mockImplementationOnce(() => new Promise<string>(resolve => { complete = resolve; }));
    const pending = send(data, id);
    await vi.waitFor(() => expect(transcribe).toHaveBeenCalledOnce(), { timeout: 5000 });
    expect((await send({ kind: "cancel", language: "en" }, id)).status).toBe(200);
    complete("Discard this transcript");
    expect((await pending).status).toBe(409);
    expect(reverseDebit).toHaveBeenCalledExactlyOnceWith("learner-1", id);
    expect(finishDebit).not.toHaveBeenCalled();
  });
  it("deduplicates concurrent turns and voices only the stored reply", async () => {
    const key = crypto.randomUUID();
    const act = { kind: "answer", language: "en", text: "An SMS by six." };
    const [a, b] = await Promise.all([send(act, key), send(act, key)]);
    const { speechId, feedbackTicket } = await a.json();
    expect(await b.json()).toMatchObject({ speechId, feedbackTicket });
    expect(readFeedback("learner-1", feedbackTicket)).toMatchObject({ text: "Yes.", source: "en" });
    expect(assess).toHaveBeenCalledOnce();
    expect((await send({ ...act, text: "Changed" }, key)).status).toBe(409);
    expect(
      (await send({ kind: "speech", speechId, language: "hinglish" })).status,
    ).toBe(404);
    expect(
      (
        await send({
          kind: "speech",
          speechId,
          language: "en",
          text: "untrusted",
        })
      ).status,
    ).toBe(422);
    expect(synthesize).not.toHaveBeenCalled();
    const speech = { kind: "speech", speechId, language: "en" };
    creditUser.mockReturnValueOnce("stranger");
    expect((await send(speech, key)).status).toBe(404);
    const audio = await send(speech, key);
    expect((await send(speech, key)).status).toBe(200);
    expect(synthesize).toHaveBeenCalledOnce();
    expect(beginDebit).toHaveBeenCalledExactlyOnceWith("learner-1", key, "evaluation");
    expect(finishDebit).toHaveBeenCalledExactlyOnceWith("learner-1", key);
    expect(reverseDebit).not.toHaveBeenCalled();
    expect(audio.headers.get("content-type")).toBe("audio/mpeg");
    expect(synthesize).toHaveBeenCalledWith("Can I use R42?", "en");
  });
  it("doesn't return provider errors or a fabricated grade", async () => {
    vi.mocked(assess).mockRejectedValueOnce(new Error("private diagnostic"));
    const res = await send({
      kind: "answer",
      language: "hinglish",
      text: "test",
    });
    expect(res.status).toBe(503);
    expect(await res.text()).not.toMatch(/private|verdict/);
    expect(reverseDebit).toHaveBeenCalledOnce();
    expect(finishDebit).not.toHaveBeenCalled();
  });
});
