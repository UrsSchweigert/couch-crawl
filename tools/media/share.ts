/**
 * Makes the picture that chat programs show with a link to the site (apps/site/img/share.jpg):
 *
 *   npx tsx tools/media/share.ts
 *
 * The King's hall of the home page (`king.webp`) with the wordmark, 1200 by 630. A JPEG, because some
 * chat programs show no WebP. No other words, so one picture serves both languages. CHROMIUM names
 * another browser.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const IMG = join(import.meta.dirname, "../../apps/site/img");
const data = (file: string, type: string): string =>
  `data:${type};base64,${readFileSync(join(IMG, file)).toString("base64")}`;

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.setContent(`<style>
  body { margin: 0; background: #0b090d; }
  .hall { width: 1200px; height: 630px; object-fit: cover; display: block; }
  .shade { position: fixed; inset: 0; background: radial-gradient(ellipse 560px 260px at 0 0, #0b090dd9, #0b090d00); }
  .name { position: fixed; left: 36px; top: 34px; width: 350px; }
</style>
<img class="hall" src="${data("king.webp", "image/webp")}" />
<div class="shade"></div>
<img class="name" src="${data("wordmark.svg", "image/svg+xml")}" />`);
await page.evaluate(() => Promise.all([...document.images].map((image) => image.decode())));
await page.screenshot({ path: join(IMG, "share.jpg"), type: "jpeg", quality: 82 });
await browser.close();
