import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { spokenLanguages } from "@/lib/profile";
import { dictate, translateFeedback } from "./sarvam";

vi.mock("server-only", () => ({}));
vi.mock("./meter", () => ({ reserveRequest: () => () => {} }));

const send = vi.fn<typeof fetch>();
const clip = new Blob([new Uint8Array(32_044)], { type: "audio/wav" });

beforeEach(() => {
  vi.stubEnv("SARVAM_API_KEY", "mock-only");
  vi.stubGlobal("fetch", send);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  send.mockReset();
});

it.each(spokenLanguages)("dictates a %s support clip without sending account details", async locale => {
  send.mockResolvedValueOnce(Response.json({ text: "  Help me.  ", transcript: "uh help me" }));
  expect(await dictate(clip, locale)).toBe("Help me.");
  const [url, init] = send.mock.calls[0];
  expect(url).toBe("https://api.sarvam.ai/v2/dictate");
  expect(init).toMatchObject({ method: "POST", redirect: "error", cache: "no-store" });
  const body = init?.body as FormData;
  expect([...body.keys()].sort()).toEqual(["file", "language_code", "mode"]);
  const file = body.get("file") as File;
  expect(file.name).toBe("support.wav");
  expect(file.size).toBe(clip.size);
  const language = locale === "hinglish" ? "hi" : locale === "od" ? "or" : locale;
  expect(body.get("language_code")).toBe(language + "-IN");
  expect(body.get("mode")).toBe(locale === "hinglish" ? "translit" : "transcribe");
});

it("distinguishes silence from a failed or oversized recording", async () => {
  await expect(dictate(new Blob(), "en")).rejects.toThrow("size");
  await expect(dictate(new Blob([new Uint8Array(960_046)]), "en")).rejects.toThrow("size");
  expect(send).not.toHaveBeenCalled();
  send.mockResolvedValueOnce(Response.json({ text: "", language_code: null }));
  expect(await dictate(clip, "en")).toBe("");
  send.mockResolvedValueOnce(Response.json({ transcript: "private" }));
  await expect(dictate(clip, "en")).rejects.toThrow("Unexpected Sarvam response.");
});

it.each(spokenLanguages.filter(code => code !== "en"))("translates feedback between English and %s", async locale => {
  send.mockResolvedValueOnce(Response.json({ translated_text: "  translated  " }));
  expect(await translateFeedback("Example", "en", locale)).toBe("translated");
  const [url, init] = send.mock.calls[0];
  expect(url).toBe("https://api.sarvam.ai/translate");
  expect(init).toMatchObject({ method: "POST", redirect: "error", cache: "no-store" });
  const code = locale === "hinglish" ? "hi-IN" : locale + "-IN";
  expect(JSON.parse(String(init?.body))).toEqual({
    input: "Example", model: "mayura:v1", source_language_code: "en-IN", target_language_code: code,
    ...(locale === "hinglish" ? { mode: "code-mixed", output_script: "roman" } : { mode: "formal" }),
  });
  send.mockResolvedValueOnce(Response.json({ translated_text: "Example" }));
  expect(await translateFeedback("translated", locale, "en")).toBe("Example");
  expect(JSON.parse(String(send.mock.calls[1][1]?.body))).toMatchObject({
    model: "mayura:v1", source_language_code: code, target_language_code: "en-IN",
  });
});

it("skips unchanged language and rejects invalid translation requests before spending", async () => {
  expect(await translateFeedback("Example", "en", "en")).toBe("Example");
  await expect(translateFeedback("example", "hi", "hinglish")).rejects.toThrow("pair");
  await expect(translateFeedback(" ", "en", "hi")).rejects.toThrow("length");
  await expect(translateFeedback("a".repeat(1001), "en", "bn")).rejects.toThrow("length");
  expect(send).not.toHaveBeenCalled();
});

it("does not return blank translations or leak a provider response", async () => {
  send.mockResolvedValueOnce(Response.json({ translated_text: " " }));
  await expect(translateFeedback("Example", "en", "bn")).rejects.toThrow("Unexpected Sarvam response.");
  send.mockResolvedValueOnce(Response.json({ message: "private" }, { status: 429 }));
  await expect(translateFeedback("Example", "en", "bn")).rejects.toThrow("Sarvam request failed (HTTP 429).");
});
