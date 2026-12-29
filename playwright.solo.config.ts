/// <reference types="node" />
/**
 * The app for gamers (`apps/solo`) as it is built for a phone, in a browser without a network: the
 * test hands out the files itself, so there is no server. `npm run e2e:solo` builds it first.
 * CHROMIUM names a browser of your own.
 */
import { defineConfig, devices } from "@playwright/test";

const { CHROMIUM } = process.env;

export default defineConfig({
  testDir: "e2e",
  testMatch: "solo.spec.ts",
  timeout: 3 * 60_000,
  expect: { timeout: 60_000 },
  workers: 1,
  forbidOnly: !!process.env.CI,
  use: {
    ...devices["Pixel 7"],
    // An iPhone 16 Pro held sideways.
    viewport: { width: 874, height: 402 },
    deviceScaleFactor: 2,
    launchOptions: CHROMIUM ? { executablePath: CHROMIUM } : {},
  },
});
