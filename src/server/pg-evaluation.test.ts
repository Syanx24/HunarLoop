import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { POST } from "@/app/api/practice/route";
import { assess } from "./sarvam";
import { reserveRequest } from "./meter";
import { testDatabase } from "./test-database";
import { wallet } from "./credit-store";
import { runEvaluation, cancelEvaluation } from "./pg-evaluation";

vi.mock("server-only", () => ({}));
vi.mock("./credit-user", () => ({ creditUser: async () => userId }));
vi.mock("./podcast", () => ({ fixedPromptAudio: async () => Buffer.from("Cached WAV") }));
vi.mock("./sarvam", () => ({ configured: () => true, assess: vi.fn() }));
vi.mock("./postgres", () => ({
  cloudEnabled: () => true,
  transaction: (...args: Parameters<typeof store.transaction>) => store.transaction(...args),
}));

const userId = "d".repeat(32);
const other = "e".repeat(32);
const request = () => ({
  userId, requestId: randomUUID(), language: "en", step: "answer", fingerprint: "answer", configured: true,
} as const);
let store: Awaited<ReturnType<typeof testDatabase>>;

beforeAll(async () => {
  store = await testDatabase();
  vi.stubEnv("VERCEL", "1");
  vi.stubEnv("HUNARLOOP_ORIGIN", "https://example.test");
}, 90_000);

beforeEach(async () => {
  await store.transaction(async db => {
    await db.query("truncate auth.users, spend, rate_buckets cascade");
    await db.query("update settings set enabled=true, cap_micros=100000000");
  });
  for (const id of [userId, other]) await store.seedAccount(id);
});

afterAll(async () => {
  vi.unstubAllEnvs();
  await store?.close();
});

describe("Hosted evaluations", { timeout: 30_000 }, () => {
  it("routes hosted requests through the shared wallet and meter, leaving cached playback free", async () => {
    const { requestId } = request();
    const send = (input: object) => {
      const body = JSON.stringify({ language: "bn", ...input });
      return POST(new NextRequest("https://example.test/api/practice", {
        method: "POST", body, headers: {
          origin: "https://example.test", host: "example.test", "x-forwarded-proto": "https",
          "x-vercel-forwarded-for": "192.0.2.1", "content-type": "application/json",
          "content-length": String(Buffer.byteLength(body)), "idempotency-key": requestId,
          "x-loopcredit-action": "evaluation",
        },
      }));
    };
    const cached = await send({ kind: "speech", speechId: "prompt" });
    expect(await cached.text()).toBe("Cached WAV");
    expect((await wallet(userId)).balance).toBe(20);
    vi.mocked(assess).mockImplementationOnce(async () => {
      const settle = await reserveRequest("/v2/chat/completions", { model: "sarvam-105b-conversations", max_tokens: 20 });
      await settle({ usage: { prompt_tokens: 30, completion_tokens: 15 } });
      return { verdict: "accurate", reply: "ধন্যবাদ", feedback: "ভালো" };
    });
    const body = { kind: "answer", text: "আপনার অনুরোধটি দেখছি।" };
    const result = await send(body);
    expect(result.status).toBe(200);
    expect(await (await send(body)).json()).toEqual(await result.json());
    expect(assess).toHaveBeenCalledExactlyOnceWith(body.text, "bn");
    expect((await wallet(userId)).balance).toBe(19);
    const { rows } = await store.transaction(db => db.query("select feature from spend"));
    expect(rows).toEqual([{ feature: "evaluation" }]);
  });

  it("keeps graded feedback after a reply audio worker times out", async () => {
    const attempt = request();
    const answer = { speechId: randomUUID(), reply: "Private spoken reply", feedback: "Private feedback" };
    const grade = vi.fn(async () => ({ status: 200, data: answer }));
    await runEvaluation(attempt, grade);
    const reply = { ...attempt, step: "reply", speechId: answer.speechId, fingerprint: "speech" } as const;
    const speech = vi.fn(async () => {
      await store.transaction(db => db.query("update evaluation_attempts set lease_until=now()-interval '1 second'"));
      expect((await runEvaluation(attempt, grade)).data).toEqual(answer);
      return { status: 200, data: Buffer.from("late") };
    });
    expect((await runEvaluation(reply, speech)).status).toBe(409);
    expect((await runEvaluation(attempt, grade)).data).toEqual(answer);
    expect((await runEvaluation(reply, speech)).status).toBe(404);
    expect(grade).toHaveBeenCalledTimes(1);
    expect(speech).toHaveBeenCalledTimes(1);
  });

  it("recovers encrypted text receipts on other workers with one debit and no private audio storage", async () => {
    const attempt = request();
    const transcript = { ...attempt, step: "transcribe", fingerprint: "mic" } as const;
    const transcribe = vi.fn(async () => ({ status: 200, data: { text: "Private transcript" } }));
    const first = await runEvaluation(transcript, transcribe);
    expect(first.status).toBe(200);
    expect(await runEvaluation(transcript, transcribe)).toEqual(first);
    expect(transcribe).toHaveBeenCalledTimes(1);
    expect((await wallet(userId)).balance).toBe(19);
    const answer = { speechId: randomUUID(), reply: "Private spoken reply", feedback: "Private feedback" };
    const grade = vi.fn(async () => ({ status: 200, data: answer }));
    expect(await runEvaluation(attempt, grade)).toEqual({ status: 200, data: answer });
    expect((await runEvaluation({ ...attempt, configured: false }, grade)).data).toEqual(answer);
    expect((await runEvaluation({ ...attempt, language: "bn" }, grade)).status).toBe(409);
    expect((await runEvaluation({ ...attempt, fingerprint: "changed" }, grade)).status).toBe(409);
    expect(grade).toHaveBeenCalledTimes(1);
    await cancelEvaluation(userId, attempt.requestId);
    expect((await wallet(userId)).balance).toBe(19);

    const reply = { ...attempt, step: "reply", speechId: answer.speechId, fingerprint: "speech" } as const;
    const synthesize = vi.fn(async () => ({ status: 200, data: Buffer.from("Private audio") }));
    expect((await runEvaluation({ ...reply, userId: other }, synthesize)).status).toBe(404);
    expect((await runEvaluation({ ...reply, speechId: randomUUID() }, synthesize)).status).toBe(404);
    expect((await runEvaluation(reply, synthesize)).status).toBe(200);
    expect((await runEvaluation(reply, synthesize)).status).toBe(404);
    expect(synthesize).toHaveBeenCalledExactlyOnceWith(answer.reply);
    const { rows } = await store.transaction(db => db.query("select fingerprints from evaluation_attempts"));
    expect(JSON.stringify(rows)).not.toContain("Private");
    expect(rows[0]).toMatchObject({ fingerprints: { results: { reply: { fingerprint: "speech" } } } });
    expect((await wallet(userId)).balance).toBe(19);
  });

  it("blocks simultaneous duplicate work and honours cancellation before the worker returns", async () => {
    const attempt = request();
    const provider = vi.fn(async () => {
      expect((await runEvaluation(attempt, provider)).status).toBe(409);
      await cancelEvaluation(userId, attempt.requestId);
      return { status: 200, data: { reply: "late" } };
    });
    expect((await runEvaluation(attempt, provider)).status).toBe(409);
    expect((await runEvaluation(attempt, provider)).status).toBe(409);
    expect(provider).toHaveBeenCalledTimes(1);
    expect((await wallet(userId)).balance).toBe(20);
  });

  it("releases failed and expired holds, preventing any additional paid call", async () => {
    const failed = request();
    const perform = vi.fn(async () => { throw new Error("Provider failed"); });
    await expect(runEvaluation(failed, perform)).rejects.toThrow("Provider failed");
    expect((await runEvaluation(failed, perform)).status).toBe(409);
    expect(perform).toHaveBeenCalledTimes(1);
    const attempt = request();
    const transcribe = vi.fn(async () => ({ status: 200, data: { text: "stale" } }));
    await runEvaluation({ ...attempt, step: "transcribe" }, transcribe);
    await store.transaction(db => db.query("update evaluation_attempts set expires_at=now()-interval '1 minute'"));
    expect((await runEvaluation(attempt, transcribe)).status).toBe(409);
    expect(transcribe).toHaveBeenCalledTimes(1);
    expect((await wallet(userId)).balance).toBe(20);
  });

  it("enforces a shared provider limit across accounts without starting a debit", async () => {
    await store.transaction(db => db.query(
      "insert into rate_buckets values ('practice_provider','global',36,now()+interval '1 minute')",
    ));
    const perform = vi.fn(async () => ({ status: 200, data: {} }));
    expect((await runEvaluation(request(), perform)).status).toBe(429);
    expect((await runEvaluation({ ...request(), userId: other }, perform)).status).toBe(429);
    expect(perform).not.toHaveBeenCalled();
    expect((await wallet(userId)).balance).toBe(20);
  });
});
