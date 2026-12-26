/// <reference types="node" />
/**
 * Which browser the browser tests run in: Chromium, or `E2E_BROWSER=firefox` or `webkit`, the engine
 * of Safari. Which specs run in those two, and what they leave out: docs/specs/limits.md, "Browsers".
 */
import type { PlaywrightTestConfig } from "@playwright/test";

/** Only tests may set these; a player's Firefox asks and decides for itself. */
const FIREFOX_PREFS = {
  // Drawn by the processor, which Firefox otherwise may refuse.
  "webgl.force-enabled": true,
  // Sound without a click, a microphone to list, and no question whether it may be used.
  "media.autoplay.default": 0,
  "media.autoplay.blocking_policy": 0,
  "media.navigator.streams.fake": true,
  "media.navigator.permission.disabled": true,
  // The media server of the voice test is on this computer.
  "media.peerconnection.ice.loopback": true,
  "media.peerconnection.ice.obfuscate_host_addresses": false,
};

/** `chromiumArgs`: switches that only Chromium knows; WebKit does not start with them. */
export function inBrowser(chromiumArgs?: string[]): NonNullable<PlaywrightTestConfig["use"]> {
  const browserName = process.env.E2E_BROWSER || "chromium";
  switch (browserName) {
    case "chromium":
      return chromiumArgs
        ? { browserName, launchOptions: { args: chromiumArgs } }
        : { browserName };
    case "firefox":
      return {
        browserName,
        // On Linux it finds a way to draw WebGL with a screen, if only a made-up one (xvfb).
        headless: !process.env.DISPLAY,
        launchOptions: { firefoxUserPrefs: FIREFOX_PREFS },
      };
    case "webkit":
      return { browserName };
    default:
      throw new Error(`E2E_BROWSER=${browserName}: chromium, firefox or webkit`);
  }
}
