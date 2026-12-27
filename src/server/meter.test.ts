import { mkdtempDisposableSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, it, vi } from "vitest";
import { z } from "zod";
import { beginDebit, configureCredits, creditReport, reverseDebit } from "./credits";
import { request } from "./sarvam";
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
