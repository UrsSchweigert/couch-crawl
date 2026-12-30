/**
 * Draws the app's icon and launch screen, from the repository's root:
 *
 *   node apps/solo/tools/pictures.mjs
 *
 * CHROMIUM=<program>: with this browser instead of Playwright's own. The icon is the W of the game's
 * gothic lettering with horns, as large as the rounded corners allow, before a red flame (the owner,
 * 2026-12-30).
 */
/* global document */
import { mkdirSync, readFileSync } from "node:fs";
import { dirname } from "node:path";
import process from "node:process";
import { URL, fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const at = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));
const ASSETS = "ios/App/App/Assets.xcassets";
const wordmark = readFileSync(at("../../docs/art/logo/2-window-wordmark-on-dark.svg"), "utf8");

/** The W of Grenze Gotisch 600 as a path, 300 to the em, its feet on 0. */
const W =
  "M178.2 -160.5 163.2 -165.9V-180.6Q171.3 -181.5 179.5 -182.7Q187.8 -183.9 194.2 -184.7Q200.7 -185.4 202.8 -184.8Q206.4 -184.2 210.0 -180.0Q213.6 -175.8 214.8 -173.1L178.2 -27.6Q176.1 -24.0 171.3 -19.5Q166.5 -15.0 160.3 -10.5Q154.2 -6.0 148.2 -2.4Q142.2 1.2 137.7 3.0L149.7 -17.4ZM110.7 -3.3Q109.8 -3.9 106.7 -6.8Q103.5 -9.6 100.7 -12.8Q97.8 -15.9 97.5 -17.4L70.2 -156.6L57.6 -166.2L66.3 -185.1Q72.3 -185.1 79.7 -184.2Q87.0 -183.3 93.0 -182.1Q99.0 -180.9 101.1 -179.7Q102.9 -177.9 104.8 -175.2Q106.8 -172.5 107.7 -170.1L131.1 -30.6L160.8 -20.7L137.7 3.0Q135.0 2.7 129.6 1.6Q124.2 0.6 118.9 -0.9Q113.7 -2.4 110.7 -3.3ZM46.2 -3.3Q45.3 -3.9 42.0 -7.2Q38.7 -10.5 35.8 -14.1Q33.0 -17.7 32.4 -19.5L2.1 -156.6L-10.5 -166.2L-1.5 -185.1Q4.5 -185.1 11.7 -184.2Q18.9 -183.3 24.9 -182.1Q30.9 -180.9 33.0 -179.7Q34.8 -177.9 36.8 -175.2Q38.7 -172.5 39.6 -170.1L67.2 -27.6L86.1 -21.9L117.6 -22.5V-18.0Q108.3 -12.6 99.4 -7.6Q90.6 -2.7 84.3 0.2Q78.0 3.0 76.5 3.0Q75.3 3.0 71.4 2.4Q67.5 1.8 62.4 0.7Q57.3 -0.3 52.8 -1.3Q48.3 -2.4 46.2 -3.3ZM129.6 -181.8H137.7L153.9 -82.8Q154.2 -81.6 154.3 -74.7Q154.5 -67.8 154.6 -58.2Q154.8 -48.6 154.9 -38.7Q155.1 -28.8 155.1 -21.3L148.5 -17.7L124.8 -159.6Q124.5 -162.9 126.3 -169.3Q128.1 -175.8 129.6 -181.8Z";
// Two horns grow from its outer tops, with a few rings each.
const HORNS = [
  "M-9 -168C-64 -172 -100 -222 -70 -280C-58 -232 -22 -214 36 -180Z",
  "M214 -171C266 -176 292 -222 262 -280C254 -232 224 -214 166 -182Z",
];
const RINGS =
  "M-46 -188Q-40 -206 -24 -208M-68 -212Q-58 -226 -44 -226M248 -188Q242 -206 226 -208M264 -212Q256 -226 242 -226";
/** A flame about the middle of the picture, its foot on 985; drawn three times, smaller each time. */
const FLAME =
  "M512 985C296 985 140 862 140 680C140 560 208 500 222 398C256 448 282 476 314 488C298 356 390 300 420 196C448 262 430 318 472 358C470 256 548 190 520 55C646 150 696 268 662 370C712 344 738 300 738 246C806 328 820 420 782 502C822 486 850 454 860 416C908 500 888 570 882 646C884 858 732 985 512 985Z";
/** `wide` below zero turns it round, so that the tongues of the three do not run side by side. */
const flame = (fill, wide, high) =>
  `<path d="${FLAME}" fill="${fill}" transform="translate(512 985) scale(${wide} ${high}) translate(-512 -985)"/>`;
const down = (id, from, to, stops) =>
  `<linearGradient id="${id}" x1="0" y1="${from}" x2="0" y2="${to}" gradientUnits="userSpaceOnUse">${stops
    .map(([colour, offset]) => `<stop offset="${offset}" stop-color="${colour}"/>`)
    .join("")}</linearGradient>`;
const edge = 'stroke="#140b0c" stroke-linejoin="round" paint-order="stroke"';
const icon = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
<defs>
${down("gold", -190, 0, [
  ["#ffe6a8", 0],
  ["#e0ac55", 0.55],
  ["#9a6a2c", 1],
])}
${down("bone", -280, -165, [
  ["#fff6dd", 0],
  ["#d9b98a", 0.6],
  ["#8a5a34", 1],
])}
${down("blaze", 60, 985, [
  ["#9a1d13", 0],
  ["#72110e", 0.6],
  ["#2c090b", 1],
])}
${down("flare", 250, 985, [
  ["#d4391a", 0],
  ["#a92014", 0.6],
  ["#4a0e0c", 1],
])}
${down("core", 450, 985, [
  ["#f07a24", 0],
  ["#c93e18", 0.55],
  ["#6e150f", 1],
])}
<filter id="haze" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="11"/></filter>
<radialGradient id="ember" cx=".5" cy=".5" r=".62"><stop offset="0" stop-color="#5a2a17"/><stop offset=".55" stop-color="#241317"/><stop offset="1" stop-color="#0c0a0d"/></radialGradient>
</defs>
<rect width="1024" height="1024" fill="url(#ember)"/>
<g filter="url(#haze)" opacity=".62">
${flame("url(#blaze)", 1, 1)}
${flame("url(#flare)", -0.76, 0.76)}
${flame("url(#core)", 0.5, 0.52)}
</g>
<g transform="translate(258 883) scale(2.65)">
${HORNS.map((d) => `<path d="${d}" fill="url(#bone)" ${edge} stroke-width="11"/>`).join("")}
<path d="${RINGS}" fill="none" stroke="#6e4426" stroke-width="4" stroke-linecap="round"/>
<path d="${W}" fill="url(#gold)" ${edge} stroke-width="9"/>
</g>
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
