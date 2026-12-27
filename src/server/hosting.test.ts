import { chmodSync, mkdtempDisposableSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { beginDebit, configureCredits, creditReport, reserveSpend, spendEnabled, wallet } from "./credits";
import { dataDirectory, hosted } from "./data-directory";
import { changeAccount, currentProfile, setAccountBlocked } from "./local-accounts";
import { withSpend } from "./meter";
import { configured, synthesize } from "./sarvam";

vi.mock("server-only", () => ({}));

let temp: ReturnType<typeof mkdtempDisposableSync>;
const provider = vi.fn(() => { throw new Error("Unexpected network call."); });
const login = { action: "login", email: "tester@example.test", password: "local fixture only" };
const signup = { ...login, action: "signup", name: "Ria", role: "student", goal: "job",
  skill: "communication", language: "en" };

beforeEach(() => {
  temp = mkdtempDisposableSync(join(tmpdir(), "hl-hosting-"));
  vi.stubEnv("HUNARLOOP_DATA_DIR", temp.path);
  vi.stubEnv("HUNARLOOP_ORIGIN", undefined);
  vi.stubEnv("HUNARLOOP_VERIFIED_IDS", undefined);
  vi.stubEnv("HUNARLOOP_ADMIN_ID", undefined);
  vi.stubEnv("SARVAM_API_KEY", "offline-fixture");
  vi.stubGlobal("fetch", provider);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  temp.remove();
  expect(provider).not.toHaveBeenCalled();
});

describe("hosted safeguards", { timeout: 30_000 }, () => {
  it("never falls back to local signup or default storage for an empty origin", async () => {
    vi.stubEnv("HUNARLOOP_ORIGIN", "");
    expect(hosted()).toBe(true);
    const expected = realpathSync(temp.path);
    expect(dataDirectory()).toBe(expected);
    for (const path of [undefined, "", "relative", process.cwd(), join(process.cwd(), "public"),
      join(temp.path, "unprovisioned")]) {
      vi.stubEnv("HUNARLOOP_DATA_DIR", path);
      expect(() => dataDirectory()).toThrow();
      expect(spendEnabled()).toBe(false);
    }
    await expect(changeAccount(signup)).rejects.toMatchObject({ status: 403 });
    if (process.platform !== "win32") {
      vi.stubEnv("HUNARLOOP_DATA_DIR", temp.path);
      chmodSync(temp.path, 0o755);
      expect(() => dataDirectory()).toThrow();
      chmodSync(temp.path, 0o700);
    }
  });

  it("requires explicit verification for login and prior sessions, even for admins", async () => {
    const local = await changeAccount(signup);
    const id = local.profile!.accountId!;
    vi.stubEnv("HUNARLOOP_ADMIN_ID", id);
    expect(currentProfile(local.token!)?.admin).toBe(true);
    vi.stubEnv("HUNARLOOP_ORIGIN", "https://learning.example.test");
    await expect(changeAccount(signup)).rejects.toMatchObject({ status: 403 });
    await expect(changeAccount(login)).rejects.toMatchObject({ status: 401 });
    for (const value of [undefined, "", id + ",", id + ",typo", "f".repeat(32)]) {
      vi.stubEnv("HUNARLOOP_VERIFIED_IDS", value);
      expect(currentProfile(local.token!)).toBeNull();
    }
    vi.stubEnv("HUNARLOOP_VERIFIED_IDS", "f".repeat(32) + ", " + id);
    const hosted = await changeAccount(login);
    expect(hosted.profile).toMatchObject({ accountId: id, admin: true });
    vi.stubEnv("HUNARLOOP_VERIFIED_IDS", "");
    expect(currentProfile(hosted.token!)).toBeNull();
    await expect(changeAccount({ action: "update", skill: "sales", language: "bn" }, hosted.token!))
      .rejects.toMatchObject({ status: 401 });
  });

  it("denies paid requests on removal or blocking without undoing earlier spend", async () => {
    const { profile } = await changeAccount(signup);
    const id = profile!.accountId!;
    const other = "f".repeat(32);
    const podcast = { userId: id, feature: "podcast" } as const;
    const voice = { userId: id, requestId: "test-voice", feature: "voice" } as const;
    configureCredits(true, 1);
    vi.stubEnv("HUNARLOOP_ORIGIN", "https://learning.example.test");
    expect(configured()).toBe(false);
    expect(spendEnabled()).toBe(false);
    expect(() => reserveSpend(podcast, 10)).toThrow();
    vi.stubEnv("HUNARLOOP_VERIFIED_IDS", id + "," + other);
    expect(configured()).toBe(true);
    expect(spendEnabled(id)).toBe(true);
    expect(spendEnabled(other)).toBe(false);
    expect(() => reserveSpend({ ...podcast, userId: other }, 10)).toThrow();
    beginDebit(id, voice.requestId, voice.feature);
    reserveSpend(voice, 100_000);
    vi.stubEnv("HUNARLOOP_VERIFIED_IDS", other);
    expect(wallet(id).enabled).toBe(false);
    expect(() => beginDebit(id, "later", "evaluation")).toThrow();
    expect(() => reserveSpend(voice, 10)).toThrow();
    await expect(withSpend(podcast, () => synthesize("Hello", "en"))).rejects.toMatchObject({ status: 403 });
    vi.stubEnv("HUNARLOOP_VERIFIED_IDS", id);
    expect(setAccountBlocked(id, true)).toBe(true);
    expect(configured()).toBe(false);
    expect(() => reserveSpend(podcast, 10)).toThrow();
    expect(() => reserveSpend(voice, 10)).toThrow();
    expect(creditReport([id]).spentToday).toBe(0.1);
  });
});
