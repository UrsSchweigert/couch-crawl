/**
 * Draws the app's icon and launch screen, from the repository's root:
 *
 *   node apps/solo/tools/pictures.mjs
 *
 * CHROMIUM=<program>: with this browser instead of Playwright's own. The Warrior is the game's own
 * figure (`site-warrior` in tools/art/manifest.json), rendered larger than the website's:
 * `PERCENT=320 SAMPLES=96 FORCE=1 ID=site-warrior` before the command in tools/blender/render.py,
 * then cut to 1160 by 1160 pixels from (1020, 840) and saved as apps/solo/art/warrior.webp.
 */
/* global document */
import { mkdirSync, readFileSync } from "node:fs";
import { dirname } from "node:path";
import process from "node:process";
import { URL, fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const at = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));
const ASSETS = "ios/App/App/Assets.xcassets";
const warrior = `data:image/webp;base64,${readFileSync(at("art/warrior.webp")).toString("base64")}`;
const wordmark = readFileSync(at("../../docs/art/logo/2-window-wordmark-on-dark.svg"), "utf8");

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

// Lamplight behind the helmet; the lower edge sinks into the dark. No text: it is seen small.
await draw(
  `${ASSETS}/AppIcon.appiconset/AppIcon-512@2x.png`,
  1024,
  `body{background:radial-gradient(circle at 50% 40%,#ffd98a 0,#f0a63c 24%,#a4551a 50%,#3b1a12 78%,#170c10 100%)}
   img{position:absolute;left:-58px;top:18px;width:1130px}
   i{position:absolute;inset:0;background:linear-gradient(#0000 72%,#170c10d0)}`,
  `<img src="${warrior}"><i></i>`,
);
await draw(
  `${ASSETS}/Splash.imageset/splash.png`,
  1366,
  "body{display:grid;place-items:center}svg{display:block}",
  wordmark.replace("<svg ", '<svg width="420" '),
);
await browser.close();
