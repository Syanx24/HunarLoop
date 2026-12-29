import { mkdtempDisposableSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, it, vi } from "vitest";
import { z } from "zod";
import { beginDebit, configureCredits, creditReport, reverseDebit } from "./credits";
import { dictate, request, translateFeedback } from "./sarvam";
import { withSpend } from "./meter";

vi.mock("server-only", () => ({}));
const context = { userId:"demo", feature:"evaluation", requestId:"test1" } as const;
const chat = () => request("/v2/chat/completions", {model:"sarvam-105b-conversations", max_tokens:400}, z.unknown());
const spend = () => creditReport([context.userId]).spentToday;

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it("reserves before sending, reconciles reported tokens and refuses calls outside a debit", async () => {
  using folder = mkdtempDisposableSync(join(tmpdir(), "hl-reserve-"));
  vi.stubEnv("HUNARLOOP_DATA_DIR",folder.path);
  vi.stubEnv("SARVAM_API_KEY","mock-only");
  const send = vi.fn(async () => {
    expect(spend()).toBeGreaterThan(0.01);
    return Response.json({usage:{prompt_tokens:80,completion_tokens:20}});
  });
  vi.stubGlobal("fetch",send);
  configureCredits(true, 1);
  await expect(chat()).rejects.toThrow();
  await expect(withSpend(context, chat)).rejects.toThrow();
  expect(send).not.toHaveBeenCalled();
  beginDebit(context.userId,context.requestId,"evaluation");
  await withSpend(context,chat);
  expect(spend()).toBeCloseTo(0.0013,6);
  configureCredits(true, 0.01);
  await expect(withSpend(context,chat)).rejects.toMatchObject({code:"budget"});
  expect(send).toHaveBeenCalledTimes(1);
});

it("accounts for input-only Prism and rounded speech, preserving costs on failure", async () => {
  using folder = mkdtempDisposableSync(join(tmpdir(), "hl-reconcile-"));
  vi.stubEnv("HUNARLOOP_DATA_DIR",folder.path);
  vi.stubEnv("SARVAM_API_KEY","mock-only");
  const send = vi.fn().mockResolvedValueOnce(Response.json({usage:{input_tokens:100}}))
    .mockResolvedValueOnce(Response.json({})).mockRejectedValueOnce(new Error("offline"));
  vi.stubGlobal("fetch",send);
  configureCredits(true, 1);
  beginDebit(context.userId,context.requestId,"evaluation");
  await withSpend(context,() => request("/v2/systemone",{model:"sarvam-prism"},z.unknown()));
  expect(spend()).toBeCloseTo(0.0004,6);
  const audio = new FormData();
  audio.set("model","saaras:v4");
  audio.set("file",new Blob([new Uint8Array(32046)]));
  await withSpend(context,() => request("/speech-to-text",audio,z.unknown()));
  expect(spend()).toBeCloseTo(0.016734,6);
  await expect(withSpend(context,chat)).rejects.toThrow();
  const reserved = spend();
  expect(reserved).toBeGreaterThan(0.02);
  reverseDebit(context.userId,context.requestId);
  expect(spend()).toBe(reserved);
  expect(creditReport(["demo"]).available).toBe(20);
});

it("reserves Dictate audio, settles its duration and prices Mayura by input characters", async () => {
  using folder = mkdtempDisposableSync(join(tmpdir(), "hl-assist-"));
  vi.stubEnv("HUNARLOOP_DATA_DIR", folder.path);
  vi.stubEnv("SARVAM_API_KEY", "mock-only");
  const send = vi.fn().mockImplementationOnce(async () => {
    expect(spend()).toBe(0.25);
    return Response.json({ text: "Help", degraded: null, usage: { audio_duration_s: 29.4 } });
  }).mockResolvedValueOnce(Response.json({ text: "Help", degraded: "timeout" }))
    .mockResolvedValueOnce(Response.json({ translated_text: "ভালো" }));
  vi.stubGlobal("fetch", send);
  configureCredits(true, 1);
  const voiceNote = { userId: context.userId, feature: "dictate" } as const;
  const translation = { userId: context.userId, feature: "translation" } as const;
  const clip = new Blob([new Uint8Array(960_044)], { type: "audio/wav" });
  await expect(withSpend(context, () => dictate(clip, "en"))).rejects.toThrow("authorization");
  await expect(withSpend(context, () => translateFeedback("Good", "en", "bn"))).rejects.toThrow("authorization");
  await expect(withSpend(voiceNote, chat)).rejects.toThrow("authorization");
  await expect(withSpend(translation, chat)).rejects.toThrow("authorization");
  expect(send).not.toHaveBeenCalled();
  await withSpend(voiceNote, () => dictate(clip, "en"));
  expect(spend()).toBe(0.245);
  await withSpend(voiceNote, () => dictate(clip, "en"));
  expect(spend()).toBe(0.245); // Degraded clips are not billed.
  await withSpend(translation, () => translateFeedback("Good👍", "en", "bn"));
  expect(spend()).toBe(0.255);
  await expect(withSpend(translation, () => translateFeedback("a".repeat(1000), "en", "bn")))
    .rejects.toMatchObject({ code: "budget" });
  expect(send).toHaveBeenCalledTimes(3);
});
