import { mkdtempDisposableSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, it, vi } from "vitest";
import { changeAccount, currentProfile } from "./local-accounts";
import { position } from "@/lib/profile";

vi.mock("server-only", () => ({}));

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

it("unlocks one activity at a time and awards badges, reviews, XP and IST streaks once", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "hunarloop-progress-"));
  vi.stubEnv("HUNARLOOP_DATA_DIR", data.path);
  const track = {skill: "sales", language: "bn"};
  const {token} = await changeAccount({
    action: "signup", name: "Asha", email: "asha@example.test",
    role: "student", goal: "job", password: "test-only", ...track,
  });
  if (!token) throw new Error("Expected session");
  const mark = (step: number, result = "pass", score?: number) =>
    changeAccount({action: "activity", step, result, score, ...track}, token);
  const profile = () => currentProfile(token)!;
  vi.useFakeTimers({ toFake:["Date"] });
  const now = Date.now();
  const midnight = (Math.floor((now + 330 * 60000) / 86400000) + 1) * 86400000 - 330 * 60000;
  vi.setSystemTime(midnight - 30000);
  expect(position(profile())).toBe(0);
  await expect(mark(1)).rejects.toMatchObject({status: 409});
  await Promise.all([mark(0),mark(0)]);
  expect(profile().journey).toMatchObject({cursor:1,xp:10,streak:1});
  await mark(1, "miss");
  await mark(1);
  expect(profile().journey?.review).toEqual([1]);
  await mark(1);
  expect(profile().journey).toMatchObject({cursor:2,review:[],xp:20});
  vi.setSystemTime(midnight + 10000);
  for(let i=2;i<7;i++) await mark(i);
  await mark(7, "miss", 43);
  expect(profile().journey?.scores[7]).toBe(43);
  await mark(7, "pass", 85);
  expect(profile()).toMatchObject({
    completed:2, readyForPractice:false,
    journey:{cursor:8,xp:110,streak:2,review:[7],scores:{7:85}},
  });
  await expect(changeAccount({action:"complete", lesson:2, ...track},token)).rejects.toMatchObject({status:409});
  await changeAccount({action:"update", skill:"dsa", language:"cpp"},token);
  expect(position(profile())).toBe(0);
  await expect(mark(8)).rejects.toMatchObject({status:409});
  await changeAccount({action:"update", ...track},token);
  expect(position(profile())).toBe(8);
  for(let i=8;i<24;i++) await mark(i);
  expect(profile()).toMatchObject({completed:6,journey:{cursor:24,xp:330,streak:2}});
  await mark(23);
  expect(profile().journey?.xp).toBe(330);
  vi.setSystemTime(midnight + 2 * 86400000);
  expect(profile().journey?.streak).toBe(0);
});

it("keeps skips replayable and never grants XP, scores or a badge for skipping", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "hunarloop-skip-"));
  vi.stubEnv("HUNARLOOP_DATA_DIR", data.path);
  const track = {skill:"communication", language:"en"};
  const {token} = await changeAccount({
    action:"signup", name:"Demo", email:"skip@example.test", role:"graduate",
    goal:"job", password:"test-only", ...track,
  });
  const mark = (step: number, result = "pass", score?: number) =>
    changeAccount({action:"activity", step, result, score, ...track}, token!);
  const progress = () => currentProfile(token!)!.journey;
  await expect(mark(0,"skip")).rejects.toMatchObject({status:422});
  await mark(0);
  await mark(1);
  await mark(2,"skip");
  await mark(2,"skip");
  expect(progress()).toMatchObject({cursor:3,xp:20,skipped:[2]});
  for(let i=3;i<7;i++) await mark(i);
  await expect(mark(7,"skip",90)).rejects.toMatchObject({status:422});
  await mark(7,"skip");
  expect(progress()).toMatchObject({cursor:8,xp:60,skipped:[2,7],scores:{}});
  await mark(7,"miss",30);
  expect(progress()?.xp).toBe(60);
  await mark(7,"pass",80);
  expect(progress()).toMatchObject({cursor:8,xp:70,skipped:[2],scores:{7:80}});
  await mark(2);
  await mark(2);
  expect(progress()?.xp).toBe(110);
  expect(progress()?.skipped).toBeUndefined();
  for(let i=8;i<23;i++) await mark(i);
  await mark(23,"skip");
  expect(progress()).toMatchObject({cursor:24,xp:290,skipped:[23]});
  await mark(23);
  expect(progress()?.xp).toBe(330);
});

it("resumes a previously unlocked challenge without losing prior lessons", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "hunarloop-resume-"));
  vi.stubEnv("HUNARLOOP_DATA_DIR", data.path);
  const track = {skill:"dsa",language:"python"};
  const {token} = await changeAccount({
    action:"signup", name:"Puja", email:"puja@example.test", role:"graduate",
    goal:"job", password:"test-only", ...track,
  });
  if (!token) throw new Error("Expected session");
  for (const action of ["theory","complete"])
    await changeAccount({action,lesson:0,...track},token);
  await changeAccount({action:"theory",lesson:1,...track},token);
  expect(position(currentProfile(token)!)).toBe(7);
  await changeAccount({action:"activity",step:7,result:"pass",...track},token);
  expect(position(currentProfile(token)!)).toBe(8);
});
