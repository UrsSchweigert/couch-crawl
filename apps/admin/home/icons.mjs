/**
 * Draws the icons for a phone's home screen from the logo (docs/art/logo). Run it again when the logo
 * changes, from the repository's root:
 *
 *   node apps/admin/home/icons.mjs
 *
 * CHROMIUM=<program>: with this browser instead of Playwright's own.
 */
import { readFileSync } from "node:fs";
import process from "node:process";
import { URL, fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const ICON = readFileSync(at("../../../docs/art/logo/2-window-icon.svg"), "utf8");
/** The window without its ground. */
const bare = ICON.replace(/<rect [^>]*\/>/, "");

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
async function draw(name, size, svg, share = 1) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(
    `<style>html,body{margin:0;height:100%;background:#0c0a0d}body{display:grid;place-items:center}
     svg{display:block;width:${share * 100}%;height:${share * 100}%}</style>${svg}`,
  );
  await page.screenshot({ path: at(name) });
  await page.close();
}
await draw("icon-192.png", 192, ICON);
await draw("icon-512.png", 512, ICON);
// Android cuts this one to a shape of its own: what is within 80 percent of the middle is always seen.
await draw("icon-maskable-512.png", 512, bare, 0.72);
await browser.close();
