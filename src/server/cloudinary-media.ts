import { postgresMedia, readSharedAudio, writeSharedAudio } from "./pg-media";
import "server-only";
import { v2 as cloudinary } from "cloudinary";

type Kind = "line" | "mix" | "mp3";
export type MediaAsset = {
  public_id: string;
  version: string | number;
  checksum: string;
};

const maximumBytes = { line: 1_505_536, mix: 5_856_044, mp3: 1_953_408 };

function unavailable(): never {
  throw new Error("Podcast storage unavailable.");
}

function credentials() {
  const cloud_name = process.env.CLOUDINARY_CLOUD_NAME;
  const api_key = process.env.CLOUDINARY_API_KEY;
  const api_secret = process.env.CLOUDINARY_API_SECRET;
  if (
    !cloud_name ||
    !/^[a-z0-9_-]+$/i.test(cloud_name) ||
    !api_key ||
    !/^\d+$/.test(api_key) ||
    !api_secret?.trim()
  )
    unavailable();
  return { cloud_name, api_key, api_secret };
}

export function mediaReady() {
  if (!postgresMedia()) credentials();
  // A fresh installation may start on demand with an empty cache.
  return process.env.HUNARLOOP_PODCAST_CACHE_READY === "1";
}

function publicId(kind: Kind, id: string) {
  if (!/^[a-f0-9]{64}$/.test(id)) unavailable();
  return "hunarloop/" + kind + "-" + id;
}

// Audio uses Cloudinary's video resource type. Keep original bytes without
// transformations; signed authenticated URLs never leave the server.
export async function readMedia(kind: Kind, id: string, row: MediaAsset) {
  if (row.public_id === publicId(kind,id).replace("hunarloop/","postgres/")) {
    // Only the MP3 and source lines are stored. Reassemble WAV using the episode manifest.
    if (kind === "mix") unavailable();
    return readSharedAudio(row.public_id, maximumBytes[kind]);
  }
  const version = Number(row.version);
  if (
    !Number.isSafeInteger(version) ||
    version < 1 ||
    row.public_id !== publicId(kind, id)
  )
    unavailable();
  const url = new URL(
    cloudinary.url(row.public_id, {
      ...credentials(),
      secure: true,
      sign_url: true,
      version,
      resource_type: "video",
      type: "authenticated",
      format: kind === "mp3" ? "mp3" : "wav",
    }),
  );
  if (url.origin !== "https://res.cloudinary.com") unavailable();
  const response = await fetch(url, {
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(12_000),
  });
  const limit = maximumBytes[kind];
  if (
    response.status !== 200 ||
    !response.body ||
    Number(response.headers.get("content-length")) > limit
  )
    unavailable();
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.length;
    if (length > limit) {
      await reader.cancel();
      unavailable();
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks, length);
}

export async function saveMedia(kind: Kind, id: string, audio: Buffer) {
  if (!audio.length || audio.length > maximumBytes[kind]) unavailable();
  const public_id = publicId(kind, id);
  if (postgresMedia()) {
    const key = public_id.replace("hunarloop/","postgres/");
    if (kind !== "mix") await writeSharedAudio(key,audio);
    return {public_id:key,version:1};
  }
  const options = credentials();
  const result = await cloudinary.uploader
    .upload(audio, {
      ...options,
      resource_type: "video",
      type: "authenticated",
      asset_folder: "hunarloop",
      public_id,
      overwrite: false,
      filename: id + (kind === "mp3" ? ".mp3" : ".wav"),
      timeout: 15_000,
    })
    .catch(unavailable);
  if (
    result.public_id !== public_id ||
    result.resource_type !== "video" ||
    result.type !== "authenticated" ||
    !Number.isSafeInteger(result.version) ||
    result.version < 1 ||
    result.bytes !== audio.length
  )
    unavailable();
  return { public_id, version: result.version };
}
