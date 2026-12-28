import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { directCalls, type CallPath } from "@/lib/roleplay";
import { testDatabase } from "./test-database";
import { configureCredits, lastInterview, wallet } from "./credit-store";
import { endRole, hearLearner, reply, startRole, withRole } from "./roleplay";
import { unseal } from "./private-state";

vi.mock("server-only", () => ({}));
vi.mock("./postgres", () => ({
  cloudEnabled: () => true,
  transaction: (...args: Parameters<typeof store.transaction>) => store.transaction(...args),
}));

const id = "a".repeat(32);
const cookie = randomUUID();
const path = directCalls("bn").sales;
const provider = vi.fn<typeof fetch>();
let store: Awaited<ReturnType<typeof testDatabase>>;

beforeAll(async () => {
  store = await testDatabase();
  vi.stubEnv("SARVAM_API_KEY", "mock-only");
  vi.stubGlobal("fetch", provider);
}, 90_000);

beforeEach(async () => {
  provider.mockReset();
  await store.transaction(async db => {
    await db.query("truncate auth.users, roleplay_sessions, spend cascade");
  });
  await store.seedAccount(id);
  await configureCredits(true, 10);
});

afterAll(async () => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  await store?.close();
});

const charge = () => ({ userId: id, requestId: randomUUID() });
function successfulMark(quote: string) {
  const content = JSON.stringify({
    clarity: true, grammar: true, empathy: true, problemSolving: true,
    relevance: true, accuracy: true, quote, reaction: "",
  });
  return Response.json({ choices: [{ message: { content } }] });
}

async function savedSession() {
  return store.transaction(async db => {
    const snapshot = await db.query<{ state: { sealed: string }; turn: number; lease_until: Date | null }>(
      "select state, turn, lease_until from roleplay_sessions");
    return snapshot.rows[0];
  });
}

describe("Postgres roleplay", { timeout: 40_000 }, () => {
  it.each(["pa", "od"] as const)("keeps a guided %s Sales call in the selected script through feedback", async language => {
    const script = language === "pa" ? /\p{Script=Gurmukhi}/u : /\p{Script=Oriya}/u;
    const sales = directCalls(language).sales;
    let state = await startRole(cookie, sales);
    for (let i = 0; i < 3; i++) {
      expect(state.turns[i].prompt).toMatch(script);
      const sample = state.samples[0];
      expect(sample).toMatch(script);
      state = await withRole(cookie, sales, state.id, null, session => reply(session, i, sample, true));
    }
    expect(state.report?.score).toBe(100);
    expect(state.report?.next).toMatch(script);
    expect(provider).not.toHaveBeenCalled();
  });

  it("resumes a guided guest call without billing, enforcing the sign-in, path and expiry", async () => {
    const first = await startRole(cookie, path);
    await expect(withRole(randomUUID(), path, first.id, null, endRole)).rejects.toMatchObject({ status: 410 });
    await expect(withRole(cookie, path, first.id, id, endRole)).rejects.toMatchObject({ status: 410 });
    await expect(withRole(cookie, { ...path, lesson: 2 }, first.id, null, endRole)).rejects.toMatchObject({ status: 410 });
    let state = first;
    for (let i = 0; i < 3; i++) {
      state = await withRole(cookie, path, first.id, null, session => reply(session, i, state.samples[0], true));
    }
    expect(state.report?.score).toBe(100);
    expect(provider).not.toHaveBeenCalled();
    await store.transaction(db => db.query("update roleplay_sessions set expires_at=now()-interval '1 second'"));
    await expect(withRole(cookie, path, first.id, null, endRole)).rejects.toMatchObject({ status: 410 });
    await startRole(cookie, path);
    expect((await savedSession()).turn).toBe(0);
  });

  it("serializes concurrent starts and retransmitted answers, retaining the debit only once", async () => {
    const payment = charge();
    const start = () => startRole(cookie, path, payment);
    const [a, b] = await Promise.all([start(), start()]);
    expect(a).toEqual(b);
    await expect(startRole(randomUUID(), path, payment)).rejects.toMatchObject({ status: 410 });
    expect(await wallet(id)).toMatchObject({ balance: 20, spendable: 17 });
    const text = "আপনার দোকানের মাসে কতটা অর্ডার হয়?";
    provider.mockResolvedValueOnce(successfulMark(text));
    const answer = () => withRole(cookie, path, a.id, id, s => reply(s, 0, text));
    const [r1, r2] = await Promise.all([answer(), answer()]);
    expect(r1).toMatchObject({ live: true });
    expect(r1).toEqual(r2);
    expect(provider).toHaveBeenCalledTimes(1);
    await expect(withRole(cookie, path, a.id, id, s => reply(s, 0, "changed"))).rejects.toMatchObject({ status: 409 });
    const row = await savedSession();
    expect(row.turn).toBe(1);
    expect(row.lease_until).toBeNull();
    expect(JSON.stringify(row)).not.toContain(text);
    expect(JSON.stringify(row)).not.toContain(cookie);
    expect(await wallet(id)).toMatchObject({ balance: 19, consumed: 1, spendable: 17 });
    await withRole(cookie, path, a.id, id, endRole);
    expect(await wallet(id)).toMatchObject({ balance: 19, consumed: 1, spendable: 19 });
    expect(await savedSession()).toBeUndefined();
    await expect(start()).rejects.toMatchObject({ status: 409 });
  });

  it("reuses recognition text for a retry without storing the recording", async () => {
    const first = await startRole(cookie, path, charge());
    const transcript = "কত অর্ডার আসবে?";
    provider.mockResolvedValueOnce(Response.json({ transcript }));
    const bytes = Buffer.alloc(12044);
    bytes.write("RIFF");
    bytes.writeUInt32LE(bytes.length - 8, 4);
    bytes.write("WAVEfmt ", 8);
    bytes.writeUInt32LE(16, 16);
    bytes.writeUInt16LE(1, 20);
    bytes.writeUInt16LE(1, 22);
    bytes.writeUInt32LE(16000, 24);
    bytes.writeUInt32LE(32000, 28);
    bytes.writeUInt16LE(2, 32);
    bytes.writeUInt16LE(16, 34);
    bytes.write("data", 36);
    bytes.writeUInt32LE(12000, 40);
    for (let i = 44; i < bytes.length; i += 2) bytes.writeInt16LE(Math.round(3500 * Math.sin(i / 8)), i);
    const recording = new File([new Uint8Array(bytes)], "test.wav", { type: "audio/wav" });
    const hear = () => withRole(cookie, path, first.id, id, s => hearLearner(s, recording));
    expect(await hear()).toBe(transcript);
    expect(await hear()).toBe(transcript);
    expect(provider).toHaveBeenCalledTimes(1);
    const { state } = await savedSession();
    const data = unseal<{ lastRecording: unknown }>(state.sealed);
    expect(data.lastRecording).toEqual({ transcript, digest: expect.stringMatching(/^[0-9a-f]{64}$/) });
    expect(state.sealed.length).toBeLessThan(bytes.length);
  });

  it("rejects an expired worker without charging for an uncommitted answer", async () => {
    const first = await startRole(cookie, path, charge());
    const text = "May I understand your order volume?";
    provider.mockImplementationOnce(async () => {
      await store.transaction(db => db.query("update roleplay_sessions set lease_until=now()-interval '1 second'"));
      return successfulMark(text);
    });
    await expect(withRole(cookie, path, first.id, id, s => reply(s, 0, text))).rejects.toMatchObject({ status: 410 });
    expect((await savedSession()).turn).toBe(0);
    expect(await wallet(id)).toMatchObject({ consumed: 0 });
    const spend = await store.transaction(db => db.query("select amount_micros from spend"));
    expect(Number(spend.rows[0].amount_micros)).toBeGreaterThan(0);
    await withRole(cookie, path, first.id, id, endRole);
  });

  it.each([false, true])("recovers from grading failure and commits the report once (earned=%s)", async earnedInterview => {
    const interview: CallPath = { skill: "dsa", language: "en", interview: "cpp" };
    const attempt = { ...charge(), earnedInterview };
    const first = await startRole(cookie, interview, attempt);
    expect(!!first.earnedInterview).toBe(earnedInterview);
    if (!earnedInterview) {
      await expect(startRole(cookie, interview, { ...attempt, earnedInterview: true }))
        .rejects.toMatchObject({ status: 409 });
    }
    const spendable = earnedInterview ? 20 : 14;
    const text = "We can walk the array.";
    const answer = (turn: number) => withRole(cookie, interview, first.id, id, s => reply(s, turn, text));
    provider.mockResolvedValueOnce(Response.json({}, { status: 503 }));
    await expect(answer(0)).rejects.toThrow();
    expect(await wallet(id)).toMatchObject({ consumed: 0, spendable });
    for (let i = 0; i < 6; i++) {
      const content = JSON.stringify({
        first: true, second: true, reasoning: true, clarity: true, quote: text,
        transition: i === 5 ? "" : "Good explanation.", summary: i === 5 ? "You gave a clear explanation." : "",
      });
      provider.mockResolvedValueOnce(Response.json({ choices: [{ message: { content } }] }));
      await answer(i);
    }
    expect((await answer(5)).report?.score).toBe(100);
    expect(await wallet(id)).toMatchObject({ consumed: earnedInterview ? 0 : 6, spendable });
    expect(await lastInterview(id, "dsa:cpp")).toMatchObject({ score: 100, attempts: 1 });
    expect(provider).toHaveBeenCalledTimes(7);
  });
});
