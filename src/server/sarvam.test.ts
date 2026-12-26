import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { assess, configured, synthesize, transcribe } from "./sarvam";
import { examples } from "@/lib/scenario";
import { spokenLanguages } from "@/lib/profile";

vi.mock("server-only", () => ({}));
vi.mock("./meter", () => ({ reserveRequest: () => () => {} }));

const send = vi.fn<typeof fetch>();
beforeEach(() => {
  vi.stubEnv("SARVAM_API_KEY", "mock-only");
  vi.stubGlobal("fetch", send);
});
afterEach(() => {
  send.mockReset();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function respond(
  choice: "promise" | "accurate" | "unclear",
  evidence: string,
  reply: string,
  top = 0.98,
  verdict = choice,
) {
  const other = (1 - top) / 2;
  const probabilities = {
    accurate: other,
    promise: other,
    unclear: other,
    [choice]: top,
  };
  send.mockImplementation(async (url) => {
    if (url === "https://api.sarvam.ai/v2/systemone") {
      return Response.json({
        answers: { commitment: { type: "choice", choice, probabilities } },
      });
    }
    if (url === "https://api.sarvam.ai/v2/chat/completions") {
      return Response.json({
        choices: [
          {
            message: { content: JSON.stringify({ verdict, evidence, reply }) },
          },
        ],
      });
    }
    throw new Error("Unexpected endpoint");
  });
}

const wav = new Blob([new Uint8Array(128)], { type: "audio/wav" });

describe("Sarvam REST adapter", () => {
  it("requires a server key only at request time", async () => {
    expect(configured()).toBe(true);
    vi.stubEnv("SARVAM_API_KEY", "  ");
    expect(configured()).toBe(false);
    await expect(transcribe(wav, "en")).rejects.toThrow("not configured");
    expect(send).not.toHaveBeenCalled();
  });

  it.each([
    ["en", "transcribe", "en-IN"],
    ["hinglish", "codemix", "unknown"],
  ] as const)("uploads a %s turn as WAV", async (language, mode, code) => {
    send.mockResolvedValueOnce(
      Response.json({ transcript: "  ₹1,499 refund  " }),
    );
    expect(await transcribe(wav, language)).toBe("₹1,499 refund");
    const [url, init] = send.mock.calls[0];
    expect(url).toBe("https://api.sarvam.ai/speech-to-text");
    const body = init?.body as FormData;
    expect(body.get("model")).toBe("saaras:v4");
    expect(body.get("mode")).toBe(mode);
    expect(body.get("language_code")).toBe(code);
    expect((body.get("file") as File).name).toBe("reply.wav");
    expect(new Headers(init?.headers).get("api-subscription-key")).toBe(
      "mock-only",
    );
    expect(init?.cache).toBe("no-store");
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it("rejects empty input and silence", async () => {
    await expect(transcribe(new Blob(), "en")).rejects.toThrow("size");
    expect(send).not.toHaveBeenCalled();
    send.mockResolvedValueOnce(Response.json({ transcript: "   " }));
    await expect(transcribe(wav, "en")).rejects.toThrow("No speech");
  });

  it("keeps a negated guarantee and an SMS commitment distinct", async () => {
    const text =
      "I cannot promise the refund by six. Only the SMS is due by 6 PM.";
    const reply = "I got the update. Should I quote R42 when I call again?";
    respond("accurate", text, reply);
    expect(await assess(text, "en")).toMatchObject({
      verdict: "accurate",
      reply,
    });
    const decisionInput = JSON.parse(String(send.mock.calls[0][1]?.body));
    expect(decisionInput.model).toBe("sarvam-prism");
    expect(decisionInput.state.agent).toBe(text);
    expect(decisionInput.questions.commitment.criteria.promise).toContain(
      "negated",
    );
    const chatInput = JSON.parse(String(send.mock.calls[1][1]?.body));
    expect(chatInput.model).toBe("sarvam-105b-conversations");
    expect(chatInput.response_format.type).toBe("json_schema");
    expect(JSON.parse(chatInput.messages[1].content)).toEqual({ agent: text });
  });

  it("returns a localized consequence for an unsupported promise", async () => {
    const reply = "आपने पैसे आने को कहा था। SMS में processing क्यों है?";
    const text = "शाम 6 बजे तक पैसे आ जाएँगे।";
    respond("promise", text, reply);
    const result = await assess(text, "hinglish");
    expect(result).toMatchObject({ verdict: "promise", reply });
    expect(result.feedback).toContain("SMS");
  });

  it("checks for a negation omitted by both models", async () => {
    respond(
      "promise",
      "promise the money by six",
      "Why does my SMS say processing?",
    );
    const result = await assess("I can't promise the money by six.", "en");
    expect(result.verdict).toBe("unclear");
  });

  it("falls back to an authored callback if a completion invents a deadline", async () => {
    const text = "Your money will arrive by six.";
    respond("promise", text, "Should I expect the SMS by 9 PM?");
    const result = await assess(text, "en");
    expect(result.verdict).toBe("promise");
    expect(result.reply).not.toContain("9 PM");
  });

  it.each([
    ["low confidence", "by six", 0.54, "promise"],
    ["disagreement", "by six", 0.98, "accurate"],
    ["invented quote", "guaranteed today", 0.98, "promise"],
    ["missing evidence", "", 0.98, "promise"],
  ] as const)(
    "asks for clarification on %s",
    async (_, evidence, confidence, verdict) => {
      respond(
        "promise",
        evidence,
        "You promised. Why does the SMS say processing?",
        confidence,
        verdict,
      );
      const result = await assess("It should be here by six", "en");
      expect(result.verdict).toBe("unclear");
      expect(result.reply).not.toContain("promised");
    },
  );

  it("does not turn malformed decisions into grades", async () => {
    send.mockImplementation(async () => Response.json({ answers: {} }));
    await expect(assess("It's pending", "en")).rejects.toThrow(
      "Unexpected Sarvam response",
    );
  });

  it("never forwards raw provider errors", async () => {
    send.mockResolvedValueOnce(
      new Response("private transcript", { status: 429 }),
    );
    await expect(transcribe(wav, "en")).rejects.toThrow(
      /^Sarvam request failed \(HTTP 429\)\.$/,
    );
  });

  it.each([
    ["en", "en-IN"],
    ["hinglish", "hi-IN"],
  ] as const)("decodes Bulbul MP3 output for %s", async (language, code) => {
    const clip = Buffer.from("ID3 test fixture");
    send.mockResolvedValueOnce(
      Response.json({ audios: [clip.toString("base64")] }),
    );
    const result = await synthesize("What about R42?", language);
    expect(Buffer.from(result)).toEqual(clip);
    const [url, init] = send.mock.calls[0];
    expect(url).toBe("https://api.sarvam.ai/text-to-speech");
    expect(JSON.parse(String(init?.body))).toMatchObject({
      model: "bulbul:v4-flash",
      language_code: code,
      output_audio_codec: "mp3",
      text: "What about R42?",
    });
  });

  it.each(spokenLanguages)("keeps assessment and speech in the chosen %s language", async (language) => {
    const answer = examples[language][2].text;
    respond("accurate", answer, "R42?");
    const result = await assess(answer, language);
    expect(result.verdict).toBe("accurate");
    if (language !== "en" && language !== "hinglish") {
      expect(result.feedback).toBe(examples[language][2].feedback);
    }
    send.mockResolvedValueOnce(Response.json({ transcript: answer }));
    expect(await transcribe(wav, language)).toBe(answer);
    const upload = send.mock.calls.at(-1)![1]!.body as FormData;
    expect(upload.get("language_code")).toBe(language === "hinglish" ? "unknown" : language + "-IN");
    expect(upload.get("mode")).toBe(language === "hinglish" ? "codemix" : "transcribe");
  });

  it("rejects a wrong audio container", async () => {
    send.mockResolvedValueOnce(
      Response.json({ audios: [Buffer.from("RIFF").toString("base64")] }),
    );
    await expect(synthesize("Hello", "en")).rejects.toThrow("format");
  });
});
