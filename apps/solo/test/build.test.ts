/// <reference types="node" />
/** What is built for the app holds nothing of a server and no word of a session. */
import { existsSync, readdirSync } from "node:fs";
import { basename } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { SWAPS } from "../swaps";
import { POLICY } from "../vite.config";
import { at, builtApp, type Built } from "./built";

let app: Built;
beforeAll(async () => void (app = await builtApp()), 120_000);

/** Of Phaser and the page's own formats: names, not places that anything is fetched from. */
const NAMES = [/^http:\/\/www\.w3\.org\//, /^https:\/\/phaser\.io\/?$/, /^(capacitor|file):\/\/$/];

/** Opened in the browser, outside the app, by whoever taps them on the screen "Privacy and contact". */
const PAGES = [
  "https://derschweigert.de/impressum",
  "https://wickwardens.com/app-privacy.html",
  "https://wickwardens.com/de/app-privacy.html",
];

/** Ours for the players, on the same screen; a tap opens the mail app. */
const MAIL = "info@wickwardens.com";

describe("the built app", () => {
  it("has no address but names, and the pages that Apple asks for", () => {
    const addresses = `${app.html}\n${app.scripts}\n${app.styles}`.match(
      /\b[a-z][a-z+.-]*:\/\/[^\s"'`<>)\\]*/gi,
    );
    const others = (addresses ?? []).filter((one) => !NAMES.some((name) => name.test(one)));
    expect(others.sort()).toEqual(PAGES);
    const rest = [...PAGES, MAIL].reduce((text, page) => text.replaceAll(page, ""), app.scripts);
    expect(rest).not.toMatch(/wickwardens\.com|couch-?crawl|amazonaws|localhost/i);
  });

  it("knows no way to a server", () => {
    // `getUserMedia` stands in Phaser, which looks what a browser has and never calls it.
    for (const way of [
      ...["WebSocket", "EventSource", "RTCPeerConnection", "sendBeacon", "WebTransport"],
      ...["serviceWorker", "livekit", "/sessions", "/failures", "X-Ticket"],
    ])
      expect(app.scripts.toLowerCase(), way).not.toContain(way.toLowerCase());
  });

  it.each([
    /team lead/i,
    /\byour session|\bthe session|\ba session\b/i,
    /microphone/i,
    /voice (chat|unavailable|:)/i,
    /\bchat\b[ .]|>chat</i,
    /\bthe host\b|\(host\)/i,
    /write to the others|to me \(|rescue needed/i,
    /invitation|invite|join the party|joining/i,
    /account|sign in (to|with)|free trial/i,
    /game server|vpn|laptop/i,
    /for a team of your own/i,
    /name on the left|or their name/i,
  ])("does not say %s", (words) => {
    // The fields of the shared program may be called so; texts are what is said.
    expect(app.texts.filter((text) => words.test(text))).toEqual([]);
    expect(app.html.replace(/<!--[\s\S]*?-->/g, "")).not.toMatch(words);
  });

  it("carries none of the GPL code inside Phaser", () => {
    expect(app.scripts).not.toContain("_rvfcpolyfillmap");
  });

  it("may reach only itself", () => {
    expect(app.html).toContain(`http-equiv="Content-Security-Policy" content="${POLICY}"`);
    expect(POLICY).toContain("default-src 'none'");
    expect(POLICY).toContain("connect-src 'self';");
    expect(POLICY).toContain("script-src 'self';");
    expect(app.html).not.toMatch(/<script(?![^>]*\bsrc="\.\/)/);
  });
});

describe("the modules that are swapped", () => {
  it("are all there, and the game's own are not in the app", () => {
    for (const [own, instead] of SWAPS) {
      expect(existsSync(own), own).toBe(true);
      expect(existsSync(instead), instead).toBe(true);
      expect(app.modules).not.toContain(own);
    }
    const files = readdirSync(at("src/instead"));
    expect(files.sort()).toEqual([...SWAPS.values()].map((file) => basename(file)).sort());
  });

  it("are all the app has of its own, but for its start", () => {
    const own = app.modules.filter((id) => id.includes("/apps/solo/src/"));
    const start = [at("src/main.ts"), at("src/solo.css")];
    expect(own.filter((id) => !start.includes(id) && ![...SWAPS.values()].includes(id))).toEqual(
      [],
    );
  });
});
