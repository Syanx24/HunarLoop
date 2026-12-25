import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  workers: 1,
  webServer: {
    command: "npm run start -- --port 3137",
    url: "http://127.0.0.1:3137",
    reuseExistingServer: false,
    timeout: 90_000,
    env: { SARVAM_API_KEY: "" },
  },
  use: {
    baseURL: "http://127.0.0.1:3137",
    channel:
      process.env.PLAYWRIGHT_CHANNEL ||
      (process.platform === "win32" ? "chrome" : undefined),
    viewport: { width: 1366, height: 850 },
  },
});
