import { describe, expect, it, vi } from "vitest";
import { POST } from "./route";
import { assess, transcribe, synthesize } from "@/server/sarvam";
import { validRecording } from "@/server/audio";
import { fixedPromptAudio } from "@/server/podcast";
import { spokenLanguages } from "@/lib/profile";
import { question } from "@/lib/scenario";
import { customerVoice } from "@/server/voices";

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
  const req = new Request(origin + "/api/practice", {
    method: "POST",
    headers: {
      host,
      origin,
      "Idempotency-Key": id,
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
describe("local voice probe", () => {
  it.each(spokenLanguages)("shares only the authored %s opening through the prompt cache", async (language) => {
    const audio = await send({ kind: "speech", speechId: "prompt", language });
    expect(audio.status).toBe(200);
    expect(audio.headers.get("content-type")).toBe("audio/wav");
    expect(fixedPromptAudio).toHaveBeenLastCalledWith(expect.objectContaining({
      text: question[language],
      language_code: (language === "hinglish" ? "hi" : language) + "-IN",
      speaker: customerVoice(language),
    }), true);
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
    expect((await send(data)).status).toBe(200);
    expect(transcribe).toHaveBeenCalledOnce();
  });
  it("deduplicates concurrent turns and voices only the stored reply", async () => {
    const key = crypto.randomUUID();
    const act = { kind: "answer", language: "en", text: "An SMS by six." };
    const [a, b] = await Promise.all([send(act, key), send(act, key)]);
    const { speechId } = await a.json();
    expect((await b.json()).speechId).toBe(speechId);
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
    const audio = await send({ kind: "speech", speechId, language: "en" });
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
  });
});
