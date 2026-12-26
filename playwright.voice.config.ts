/// <reference types="node" />
/**
 * The voice chat test: a LiveKit media server (`livekit-server` has to be installed), a game
 * server told about it, the game app, and the lead's pages for the connection test. All on ports of
 * their own, so it runs beside `npm run dev`.
 */
import { networkInterfaces } from "node:os";
import { defineConfig } from "@playwright/test";
import { inBrowser } from "./e2e/browser";

const MEDIA_PORT = 7890;
const SERVER_PORT = 8797;
const GAME_PORT = 5193;
const ADMIN_PORT = 5194;
/** The keys of `livekit-server --dev`: for this computer only. */
const KEYS = { LIVEKIT_API_KEY: "devkey", LIVEKIT_API_SECRET: "secret" };
/**
 * Where the browsers send the sound. Without a microphone Firefox looks for a way from the address of
 * its network only, and never from there to 127.0.0.1: for it the server takes that address too.
 */
const own = Object.values(networkInterfaces())
  .flatMap((addresses) => addresses ?? [])
  .find(({ family, internal }) => family === "IPv4" && !internal)?.address;
const VOICE_IP = (process.env.E2E_BROWSER === "firefox" && own) || "127.0.0.1";
const STUN = `${VOICE_IP}:7892`;
const media = [
  `livekit-server --dev --bind 127.0.0.1 --node-ip ${VOICE_IP}`,
  // As on AWS: only the game server makes rooms, and no browser is sent to a foreign STUN server.
  // It offers the address above for whatever address it listens on. With a second one, as every machine has,
  // that was at some starts the wrong socket, and no browser without a microphone got through by UDP.
  `--config-body '{port: ${MEDIA_PORT}, rtc: {tcp_port: 7891, udp_port: 7892, enable_loopback_candidate: true, stun_servers: ["${STUN}"], ips: {includes: [${VOICE_IP}/32]}}, room: {auto_create: false}}'`,
].join(" ");

export default defineConfig({
  testDir: "e2e",
  testMatch: ["voice.spec.ts", "checkVoice.spec.ts"],
  timeout: 3 * 60_000,
  expect: { timeout: 30_000 },
  workers: 1,
  forbidOnly: !!process.env.CI,
  use: {
    ...inBrowser([
      // A device to list, and no question whether it may be used; the test makes the sound.
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
      "--autoplay-policy=no-user-gesture-required",
    ]),
    baseURL: `http://localhost:${GAME_PORT}`,
    viewport: { width: 1440, height: 900 },
  },
  metadata: {
    media: `http://127.0.0.1:${MEDIA_PORT}`,
    stun: `stun:${STUN}`,
    admin: `http://localhost:${ADMIN_PORT}`,
  },
  webServer: [
    // Its log is long; `DEBUG=pw:webserver` shows it.
    { command: media, url: `http://127.0.0.1:${MEDIA_PORT}`, stdout: "ignore", stderr: "ignore" },
    {
      command: "npx tsx services/game/src/main.ts",
      url: `http://127.0.0.1:${SERVER_PORT}/voice`,
      env: {
        ...KEYS,
        LIVEKIT_URL: `ws://127.0.0.1:${MEDIA_PORT}`,
        GAME_PORT: String(SERVER_PORT),
        SESSION_PLAN: "team",
      },
    },
    {
      command: `npm run dev -w @couch-crawl/game -- --port ${GAME_PORT} --strictPort`,
      url: `http://localhost:${GAME_PORT}`,
      env: { VITE_SERVER_PORT: String(SERVER_PORT) },
    },
    {
      command: `npm run dev -w @couch-crawl/admin -- --port ${ADMIN_PORT} --strictPort`,
      url: `http://localhost:${ADMIN_PORT}/check.html`,
    },
  ],
});
