/**
 * Draws every picture the app and its store pages need from the logo (docs/art/logo) and from the
 * website's pictures of the game: icons, launch screens, Google's banner. Run it again when the logo
 * changes, from the repository's root:
 *
 *   node apps/mobile/tools/pictures.mjs
 *
 * CHROMIUM=<program>: with this browser instead of Playwright's own.
 */
/* global document */
import { mkdirSync, readFileSync } from "node:fs";
import { dirname } from "node:path";
import process from "node:process";
import { URL, fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const at = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));
const svg = (name) => readFileSync(at(`../../docs/art/logo/2-window-${name}.svg`), "utf8");
const inline = (path, type) =>
  `data:image/${type};base64,${readFileSync(at(path)).toString("base64")}`;
const INK = "#0c0a0d";
const RES = "android/app/src/main/res";
const ASSETS = "ios/App/App/Assets.xcassets";

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });

async function draw(path, width, height, body, background = INK) {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.setContent(
    `<style>html,body{margin:0;height:100%;background:${background};overflow:hidden}
     body{display:grid;place-items:center}svg{display:block}</style>${body}`,
  );
  await page.evaluate(() => Promise.all([...document.images].map((image) => image.decode())));
  mkdirSync(dirname(at(path)), { recursive: true });
  await page.screenshot({ path: at(path), omitBackground: background === "transparent" });
  await page.close();
}

/** A logo that is `size` pixels wide and high, or as high as it comes. */
const logo = (name, size) => svg(name).replace("<svg ", `<svg width="${size}" `);
/** The icon without its ground: the window alone. */
const bare = (size) =>
  svg("icon")
    .replace(/<rect [^>]*\/>/, "")
    .replace("<svg ", `<svg width="${size}" height="${size}" `);

const icon = (size) => logo("icon", size).replace("<svg ", `<svg height="${size}" `);
await draw(`${ASSETS}/AppIcon.appiconset/AppIcon-512@2x.png`, 1024, 1024, icon(1024));
await draw("store/icon-512.png", 512, 512, icon(512));
await draw(`${ASSETS}/Splash.imageset/splash.png`, 1366, 1366, bare(280));
// Android cuts the icon to a shape of its own: the middle 66 of 108 are always seen.
await draw(`${RES}/mipmap-xxxhdpi/ic_launcher_foreground.png`, 432, 432, bare(290), "transparent");
await draw(
  "store/play-banner.png",
  1024,
  500,
  `<style>img{position:absolute;inset:0 0 0 36px;width:100%;height:100%;object-fit:cover;object-position:50% 60%}
   i{position:absolute;inset:0;background:linear-gradient(90deg,#0c0a0d 4%,#0c0a0dee 12% 38%,#0c0a0d00 78%)}
   svg{position:absolute;left:56px;top:50%;transform:translateY(-50%)}</style>
   <img src="${inline("../site/img/hero.webp", "webp")}"><i></i>${logo("wordmark-on-dark", 470)}`,
);
await browser.close();
