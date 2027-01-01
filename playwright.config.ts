/// <reference types="node" />
import { defineConfig } from "@playwright/test";
import { inBrowser } from "./e2e/browser";

export default defineConfig({
  testDir: "e2e",
  // These need servers of their own: the other playwright.*.config.ts files.
  testIgnore: [
    "voice.spec.ts",
    "account.spec.ts",
    "restart.spec.ts",
    "offer.spec.ts",
    "operator.spec.ts",
    "discounts.spec.ts",
    "talks.spec.ts",
    "feedback.spec.ts",
    "overview.spec.ts",
    "reports.spec.ts",
    "stripe.spec.ts",
    "app.spec.ts",
    "solo.spec.ts",
    "check.spec.ts",
    "checkVoice.spec.ts",
  ],
  // Eleven pages share one machine, and CI draws them without a graphics chip.
  timeout: 5 * 60_000,
  expect: { timeout: 60_000 },
  workers: 1,
  forbidOnly: !!process.env.CI,
  use: { ...inBrowser(), viewport: { width: 480, height: 320 } },
  webServer: {
    command: "npm run dev",
    url: "http://localhost:5174",
    reuseExistingServer: !process.env.CI,
  },
});
