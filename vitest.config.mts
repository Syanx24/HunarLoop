import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: { env: { HUNARLOOP_BACKEND: "sqlite", VERCEL: "0" }, maxWorkers: 2, testTimeout: 45000, hookTimeout: 45000, include: ["src/**/*.test.ts"] },
});
