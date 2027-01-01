/// <reference types="node" />
/**
 * The operator panel. The test runs the account service itself; the admin app is served here. On
 * ports of its own, so it runs beside `npm run dev` and the other browser tests.
 */
import { defineConfig } from "@playwright/test";
import { inBrowser } from "./e2e/browser";

const ACCOUNT_PORT = 8799;
const ADMIN_PORT = 5185;

export default defineConfig({
  testDir: "e2e",
  testMatch: [
    ...["operator.spec.ts", "overview.spec.ts", "reports.spec.ts", "stripe.spec.ts"],
    ...["discounts.spec.ts", "feedback.spec.ts", "talks.spec.ts"],
  ],
  timeout: 2 * 60_000,
  expect: { timeout: 30_000 },
  workers: 1,
  forbidOnly: !!process.env.CI,
  use: inBrowser(),
  metadata: { account: ACCOUNT_PORT, admin: ADMIN_PORT },
  webServer: {
    command: `npm run dev -w @couch-crawl/admin -- --port ${ADMIN_PORT} --strictPort`,
    url: `http://localhost:${ADMIN_PORT}`,
    env: { VITE_ACCOUNT_PORT: String(ACCOUNT_PORT) },
  },
});
