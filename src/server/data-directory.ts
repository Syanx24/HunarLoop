import "server-only";
import { homedir } from "node:os";
import { realpathSync, statSync } from "node:fs";
import { isAbsolute, join, relative, resolve, sep } from "node:path";

export function hosted() {
  // An empty origin is a configuration error, never a return to local mode.
  return process.env.HUNARLOOP_ORIGIN !== undefined;
}

function outside(root: string, path: string) {
  const rel = relative(root, path);
  return isAbsolute(rel) || rel === ".." || rel.startsWith(".." + sep);
}

function privateDirectory() {
  const raw = process.env.HUNARLOOP_DATA_DIR;
  const error = new Error("A private external data directory is required.");
  if (!raw || !isAbsolute(raw) || !outside(process.cwd(), resolve(raw))) throw error;
  // Require a provisioned persistent directory. Resolve junctions and symlinks
  // before checking boundaries so an alias cannot point into public assets.
  const path = realpathSync(raw);
  if (!outside(realpathSync(process.cwd()), path)) throw error;
  const stat = statSync(path);
  if (!stat.isDirectory()) throw error;
  // Windows permissions are set through the hosting account's private ACL.
  if (process.platform !== "win32" &&
      (stat.uid !== process.getuid?.() || (stat.mode & 0o777) !== 0o700)) throw error;
  return path;
}

export function dataDirectory() {
  if (hosted()) return privateDirectory();
  return (
    process.env.HUNARLOOP_DATA_DIR ||
    join(
      process.env.LOCALAPPDATA || join(homedir(), ".local", "share"),
      "HunarLoop",
    )
  );
}
