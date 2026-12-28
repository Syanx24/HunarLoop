import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { testDatabase } from "./test-database";
import {
  fixedPromptAudio,
  missingPodcastTurns,
  podcastTurns,
  renderPodcast,
} from "./podcast";
import { cachedPodcastMp3, podcastMp3 } from "./podcast-mp3";
import { episodeId, lineId } from "./podcast-cache";

vi.mock("server-only", () => ({}));
vi.mock("./postgres", () => ({
  cloudEnabled: () => true,
  transaction: (work: Parameters<typeof store.transaction>[0]) =>
    store.transaction(work),
}));
vi.mock("./sarvam", () => ({
  configured: () => true,
  voicePodcastTurn: () => synthesize(),
}));
vi.mock("cloudinary", async (load) => {
  const { v2 } = await load<typeof import("cloudinary")>();
  return {
    v2: {
      url: v2.url,
      uploader: {
        upload: (bytes: Buffer, options: Upload) => upload(bytes, options),
      },
    },
  };
});

type Upload = {
  public_id: string;
  type: string;
  resource_type: string;
  overwrite: boolean;
};
let store: Awaited<ReturnType<typeof testDatabase>>;
const assets = new Map<string, Buffer>();
const upload = vi.fn(async (bytes: Buffer, options: Upload) => {
  expect(options.type).toBe("authenticated");
  expect(options.resource_type).toBe("video");
  expect(options.overwrite).toBe(false);
  assets.set(options.public_id, Buffer.from(bytes));
  return { ...options, version: 1234, bytes: bytes.length };
});
const fetchMedia = vi.fn(async (url: URL) => {
  expect(url.origin).toBe("https://res.cloudinary.com");
  expect(url.pathname).toMatch(
    /^\/offline\/video\/authenticated\/s--[\w-]+--\/v1234\/hunarloop\//,
  );
  const bytes = assets.get(url.pathname.split("/v1234/")[1]?.split(".")[0]);
  if (!bytes) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(bytes));
});

function tone() {
  const clip = Buffer.alloc(44 + 12_000);
  clip.write("RIFF");
  clip.writeUInt32LE(clip.length - 8, 4);
  clip.write("WAVEfmt ", 8);
  clip.writeUInt32LE(16, 16);
  clip.writeUInt16LE(1, 20);
  clip.writeUInt16LE(1, 22);
  clip.writeUInt32LE(24_000, 24);
  clip.writeUInt32LE(48_000, 28);
  clip.writeUInt16LE(2, 32);
  clip.writeUInt16LE(16, 34);
  clip.write("data", 36);
  clip.writeUInt32LE(clip.length - 44, 40);
  for (let i = 0; i < 6000; i++)
    clip.writeInt16LE(Math.round(4000 * Math.sin(i / 8)), 44 + i * 2);
  return clip;
}
const synthesize = vi.fn(async () => tone());
const turns = podcastTurns("sales", 0, "bn");
const sql = (text: string, args: unknown[] = []) =>
  store.transaction((db) => db.query(text, args));

beforeAll(async () => {
  store = await testDatabase();
  vi.stubGlobal("fetch", fetchMedia);
  vi.stubEnv("CLOUDINARY_CLOUD_NAME", "offline");
  vi.stubEnv("CLOUDINARY_API_KEY", "100000");
  vi.stubEnv("CLOUDINARY_API_SECRET", "fake-only");
}, 90_000);
beforeEach(async () => {
  assets.clear();
  vi.stubEnv("HUNARLOOP_MEDIA_BACKEND","cloudinary");
  vi.clearAllMocks();
  vi.stubEnv("HUNARLOOP_PODCAST_CACHE_READY", "1");
  await sql(
    "truncate shared_audio, episodes, episode_lines, podcast_lines, podcast_mp3, pending_lines, rate_buckets",
  );
});
afterAll(async () => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  await store?.close();
});

it("does not spend on a preview, unready storage, or a missing replay", async () => {
  expect(await missingPodcastTurns(turns)).toEqual(turns);
  await expect(renderPodcast(turns, false)).rejects.toThrow();
  await expect(fixedPromptAudio(turns[0], false)).rejects.toThrow();
  vi.stubEnv("HUNARLOOP_PODCAST_CACHE_READY", "0");
  expect(await missingPodcastTurns(turns)).toBeNull();
  await expect(renderPodcast(turns)).rejects.toThrow();
  await expect(fixedPromptAudio(turns[0], true)).rejects.toThrow();
  expect(synthesize).not.toHaveBeenCalled();
  expect(upload).not.toHaveBeenCalled();
  expect(fetchMedia).not.toHaveBeenCalled();
});

it("caches Punjabi and Odia separately and replays both without synthesizing again", async () => {
  for (const locale of ["pa", "od"] as const) {
    const lines = podcastTurns("sales", 0, locale);
    expect(await missingPodcastTurns(lines)).toHaveLength(4);
    const first = await renderPodcast(lines);
    const replay = await renderPodcast(lines, false);
    expect(replay.audio.equals(first.audio)).toBe(true);
    const saved = await sql("select voice from podcast_lines where locale = $1", [locale]);
    expect(saved.rows.map(row => row.voice).sort()).toEqual(lines.map(line => line.speaker).sort());
  }
  expect(synthesize).toHaveBeenCalledTimes(8);
});

it("serializes workers in PostgreSQL, preserving the line, episode and MP3 identities", async () => {
  const [a, b] = await Promise.all([
    renderPodcast(turns),
    renderPodcast(turns),
  ]);
  expect(a.audio.equals(b.audio)).toBe(true);
  expect(synthesize).toHaveBeenCalledTimes(4);
  expect(upload).toHaveBeenCalledTimes(5);
  expect(await missingPodcastTurns(turns)).toEqual([]);
  const episodes = await sql("select id,timing from episodes");
  expect(episodes.rows).toEqual([
    {
      id: episodeId(turns),
      timing: JSON.stringify({ cues: a.cues, duration: a.duration }),
    },
  ]);
  const lines = await sql(
    "select line_id from episode_lines order by position",
  );
  expect(lines.rows.map((x) => x.line_id)).toEqual(turns.map(lineId));
  const mp3 = await podcastMp3(a.audio, turns);
  vi.stubEnv("HUNARLOOP_PODCAST_CACHE_READY", "0");
  fetchMedia.mockClear();
  const replay = await cachedPodcastMp3(turns);
  expect(replay?.audio.equals(mp3)).toBe(true);
  expect(replay?.cues).toEqual(a.cues);
  expect(fetchMedia).toHaveBeenCalledTimes(1);
  expect((await renderPodcast(turns, false)).audio.equals(a.audio)).toBe(true);
  expect((await fixedPromptAudio(turns[0], false)).equals(tone())).toBe(true);
  expect(synthesize).toHaveBeenCalledTimes(4);
  expect((await sql("select id from pending_lines")).rows).toEqual([]);
});

it("does not buy a line again on failure to upload its previous render", async () => {
  upload.mockRejectedValueOnce(new Error("simulated outage"));
  await expect(fixedPromptAudio(turns[0], true)).rejects.toThrow();
  expect(await missingPodcastTurns(turns)).toBeNull();
  await expect(fixedPromptAudio(turns[0], true)).rejects.toThrow();
  expect(synthesize).toHaveBeenCalledTimes(1);
});

it("handles expired leases, partial-cache errors and invalid audio without duplicate synthesis", async () => {
  await sql(
    "insert into pending_lines values ($1,gen_random_uuid(),now()-interval '1 minute')",
    [lineId(turns[2]) + ".wav"],
  );
  await fixedPromptAudio(turns[2], true);
  expect(await missingPodcastTurns(turns)).toHaveLength(3);
  assets.clear();
  await expect(renderPodcast(turns)).rejects.toThrow();
  expect(synthesize).toHaveBeenCalledTimes(1);
  assets.set("hunarloop/line-" + lineId(turns[2]), Buffer.alloc(13));
  await expect(fixedPromptAudio(turns[2], true)).rejects.toThrow();
  expect(synthesize).toHaveBeenCalledTimes(1);
});

it("persists private lesson audio without a writable Cloudinary key and reuses it on another request",async()=>{
  vi.stubEnv("HUNARLOOP_MEDIA_BACKEND","postgres");
  vi.stubEnv("CLOUDINARY_API_KEY","");
  const episode=await renderPodcast(turns);
  const mp3=await podcastMp3(episode.audio,turns);
  expect((await sql("select count(*)::int as n from shared_audio")).rows[0].n).toBe(5);
  expect(await missingPodcastTurns(turns)).toEqual([]);
  expect((await cachedPodcastMp3(turns))?.audio.equals(mp3)).toBe(true);
  expect((await renderPodcast(turns,false)).audio.equals(episode.audio)).toBe(true);
  expect(synthesize).toHaveBeenCalledTimes(4);
  expect(upload).not.toHaveBeenCalled();
  expect(fetchMedia).not.toHaveBeenCalled();
  await sql("update shared_audio set audio=decode('deadbeef','hex') where public_id like 'postgres/line-%'");
  await expect(renderPodcast(turns,true)).rejects.toThrow();
  expect(synthesize).toHaveBeenCalledTimes(4);
});
