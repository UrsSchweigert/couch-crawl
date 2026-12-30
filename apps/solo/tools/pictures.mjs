/**
 * Draws the app's icon and launch screen, from the repository's root:
 *
 *   node apps/solo/tools/pictures.mjs
 *
 * CHROMIUM=<program>: with this browser instead of Playwright's own. The icon is the logo's
 * window, as on the team lead's app, with a sword standing in it from above (the owner, 2026-12-30).
 */
/* global document */
import { mkdirSync, readFileSync } from "node:fs";
import { dirname } from "node:path";
import process from "node:process";
import { URL, fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const at = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));
const ASSETS = "ios/App/App/Assets.xcassets";
const logo = (name) => readFileSync(at(`../../docs/art/logo/2-window-${name}.svg`), "utf8");
const wordmark = logo("wordmark-on-dark");
const mark = logo("icon");
const defs = mark.match(/<defs>(.*)<\/defs>/s)[1];
/** The window with the couch in it, without the ground it stands on. */
const inside = mark.match(/<g transform[^>]*>(.*)<\/g>/s)[1];

const paint = (id, direction, stops) =>
  `<linearGradient id="${id}" ${direction}>${stops
    .map(([colour, offset]) => `<stop offset="${offset}" stop-color="${colour}"/>`)
    .join("")}</linearGradient>`;
const PAINTS = [
  paint("steel", 'x1="0" y1="0" x2="0" y2="1"', [
    ["#f4f1ea", 0],
    ["#b9bcc4", 0.45],
    ["#646874", 1],
  ]),
  paint("leather", 'x1="0" y1="0" x2="1" y2="0"', [
    ["#4f0f0e", 0],
    ["#a5251f", 0.4],
    ["#45100d", 1],
  ]),
  '<clipPath id="grip"><rect x="-36" y="-196" width="72" height="168" rx="14"/></clipPath>',
  // Above the glass: what of the sword lies in front of the window.
  '<clipPath id="above"><rect x="-400" y="-400" width="800" height="448"/></clipPath>',
].join("");

/** A sword's hilt about the middle of its crossguard: pommel above, a piece of blade below. */
const HILT = `<g stroke="#140d0f" stroke-width="9" stroke-linejoin="round">
<path d="M-44 0H44L36 150H-36Z" fill="url(#steel)"/>
<path d="M0 22V150" stroke="#777b86" stroke-width="10" fill="none"/>
<rect x="-36" y="-196" width="72" height="168" rx="14" fill="url(#leather)"/>
<g clip-path="url(#grip)" stroke="#2a0807" stroke-width="9"><path d="M-44 -168L44 -196M-44 -132L44 -160M-44 -96L44 -124M-44 -60L44 -88M-44 -24L44 -52" fill="none"/></g>
<rect x="-46" y="-206" width="92" height="24" rx="10" fill="url(#steel)"/>
<circle cx="0" cy="-246" r="48" fill="url(#steel)"/>
<circle cx="0" cy="-246" r="17" fill="#c4362c" stroke-width="7"/>
<path d="M-232 -52C-190 -40 -110 -40 -60 -44H60C110 -40 190 -40 232 -52C236 -20 214 14 178 18C120 8 72 16 46 40H-46C-72 16 -120 8 -178 18C-214 14 -236 -20 -232 -52Z" fill="url(#steel)"/>
<path d="M0 -34L26 -6L0 24L-26 -6Z" fill="#c4362c" stroke-width="7"/>
</g>`;
const sword = (clip = "") =>
  `<g transform="translate(512 346) scale(.96)"><g ${clip}>${HILT}</g></g>`;

// The blade goes behind the window; the crossguard is drawn once more in front of it.
const icon = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
<defs>${defs}${PAINTS}</defs>
<rect width="1024" height="1024" fill="url(#ground)"/>
${sword()}
<svg width="1024" height="1024" viewBox="0 0 64 64"><g transform="translate(10.9 19.6) scale(.66)">${inside}</g></svg>
${sword('clip-path="url(#above)"')}
</svg>`;

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });

async function draw(path, size, css, body) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(
    `<style>html,body{margin:0;height:100%;background:#0c0a0d;overflow:hidden}${css}</style>${body}`,
  );
  await page.evaluate(() => Promise.all([...document.images].map((image) => image.decode())));
  mkdirSync(dirname(at(path)), { recursive: true });
  await page.screenshot({ path: at(path) });
  await page.close();
}

// No text: it is seen small.
await draw(`${ASSETS}/AppIcon.appiconset/AppIcon-512@2x.png`, 1024, "svg{display:block}", icon);
await draw(
  `${ASSETS}/Splash.imageset/splash.png`,
  1366,
  "body{display:grid;place-items:center}svg{display:block}",
  wordmark.replace("<svg ", '<svg width="420" '),
);
await browser.close();
