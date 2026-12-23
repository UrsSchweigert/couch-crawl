/// <reference types="node" />
import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  // Needs a media server and servers of its own: playwright.voice.config.ts.
  testIgnore: "voice.spec.ts",
  // Eleven pages share one machine, and CI draws them without a graphics chip.
  timeout: 5 * 60_000,
  expect: { timeout: 60_000 },
  workers: 1,
  forbidOnly: !!process.env.CI,
  use: { viewport: { width: 480, height: 320 } },
  webServer: {
    command: "npm run dev",
    url: "http://localhost:5174",
    reuseExistingServer: !process.env.CI,
  },
});
