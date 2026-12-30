/// <reference types="node" />
/**
 * The team lead's account pages: sign in, book, move, cancel and join. The test runs the account
 * service and the game server itself, so that it can read the mails and turn the clock; the two
 * apps are served here. The connection test (`check.spec.ts`) works the same way. Likewise for a
 * restart of the game server in a run (`restart.spec.ts`) and for the vote below the King
 * (`offer.spec.ts`). All on ports of their own, so it runs beside `npm run dev`.
 */
import { defineConfig } from "@playwright/test";
import { inBrowser } from "./e2e/browser";

const SERVER_PORT = 8797;
const ACCOUNT_PORT = 8798;
const GAME_PORT = 5183;
const ADMIN_PORT = 5184;
const env = {
  VITE_SERVER_PORT: String(SERVER_PORT),
  VITE_ACCOUNT_PORT: String(ACCOUNT_PORT),
  VITE_ADMIN_PORT: String(ADMIN_PORT),
  VITE_GAME_PORT: String(GAME_PORT),
};

export default defineConfig({
  testDir: "e2e",
  testMatch: ["account.spec.ts", "check.spec.ts", "restart.spec.ts", "offer.spec.ts"],
  timeout: 4 * 60_000,
  expect: { timeout: 60_000 },
  workers: 1,
  forbidOnly: !!process.env.CI,
  use: inBrowser(),
  metadata: { server: SERVER_PORT, account: ACCOUNT_PORT, game: GAME_PORT, admin: ADMIN_PORT },
  webServer: [
    {
      command: `npm run dev -w @couch-crawl/game -- --port ${GAME_PORT} --strictPort`,
      url: `http://localhost:${GAME_PORT}`,
      env,
    },
    {
      command: `npm run dev -w @couch-crawl/admin -- --port ${ADMIN_PORT} --strictPort`,
      url: `http://localhost:${ADMIN_PORT}`,
      env,
    },
  ],
});
