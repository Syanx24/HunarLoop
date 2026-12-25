import "server-only";
import { homedir } from "node:os";
import { join } from "node:path";

export function dataDirectory() {
  return (
    process.env.HUNARLOOP_DATA_DIR ||
    join(
      process.env.LOCALAPPDATA || join(homedir(), ".local", "share"),
      "HunarLoop",
    )
  );
}
