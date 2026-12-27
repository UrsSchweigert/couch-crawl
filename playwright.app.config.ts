/// <reference types="node" />
/**
 * The pages of the team lead's app (`apps/mobile`), built as for a phone and served from an origin of
 * their own, as in the app. The test runs the account service and the game server itself.
 */
import { devices, defineConfig } from "@playwright/test";

const SERVER_PORT = 8801;
const ACCOUNT_PORT = 8802;
const APP_PORT = 5186;

/**
 * For the pictures of the store pages (tools/media/store.ts): `SIZE=440x956@3 SHOTS=<folder>`.
 * CHROMIUM names a browser of your own.
 */
const { CHROMIUM, SHOTS } = process.env;
const launchOptions = {
  ...(CHROMIUM ? { executablePath: CHROMIUM } : {}),
  // The browser's own fields, such as the day, go by this and not by the page's language.
  ...(SHOTS ? { args: ["--lang=en-GB"], env: { ...process.env, LANGUAGE: "en_GB" } } : {}),
};
const [width, height, deviceScaleFactor] = (process.env.SIZE ?? "").split(/[x@]/).map(Number);
const size = height
  ? { viewport: { width: width!, height }, deviceScaleFactor: deviceScaleFactor! }
  : {};

export default defineConfig({
  testDir: "e2e",
  testMatch: "app.spec.ts",
  timeout: 2 * 60_000,
  expect: { timeout: 30_000 },
  workers: 1,
  forbidOnly: !!process.env.CI,
  metadata: { server: SERVER_PORT, account: ACCOUNT_PORT, app: APP_PORT },
  use: {
    ...devices["Pixel 7"],
    ...size,
    launchOptions,
    locale: "en-GB",
    timezoneId: "Europe/Berlin",
    baseURL: `http://localhost:${APP_PORT}`,
  },
  webServer: {
    command:
      "npm run build -w @couch-crawl/mobile -- --mode test --outDir dist-e2e && " +
      `npm exec -w @couch-crawl/mobile -- vite preview --outDir dist-e2e --port ${APP_PORT} --strictPort`,
    url: `http://localhost:${APP_PORT}`,
    env: {
      VITE_ACCOUNT_URL: `http://localhost:${ACCOUNT_PORT}`,
      VITE_SERVER_URL: `http://localhost:${SERVER_PORT}`,
    },
  },
});
