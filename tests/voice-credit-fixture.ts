import type { Page } from "@playwright/test";

// Use only with intercepted roleplay routes. The production test server keeps
// the real provider disabled, including for synthetic microphone checks.
export async function mockVoiceWallet(page: Page) {
  await page.route("**/api/account/credits", (route) => route.fulfill({
    json: {
      wallet: { balance: 6, enabled: true, remaining: 10, consumed: 0, free: 6, mock: 0, judge: 0, history: [] },
      id: "mock-voice", admin: false,
    },
  }));
}
