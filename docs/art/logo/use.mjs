/**
 * Puts one of the logos into the game, the lead's pages and the website:
 *
 *   node docs/art/logo/use.mjs 2-lantern        1-shield, 2-lantern or 3-candelabrum
 *   node docs/art/logo/use.mjs --icons          first makes the PNG icons again, after build.py
 *
 * CHROMIUM names a browser of your own for the icons.
 */
import { copyFileSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const APPS = join(HERE, "../../../apps");
const PLACES = ["game/public/logo", "admin/public/logo", "site/img"];
const variants = readdirSync(HERE)
  .filter((name) => name.endsWith("-mark.svg"))
  .map((name) => name.slice(0, -"-mark.svg".length));

const [choice] = process.argv.slice(2);
if (choice === "--icons") {
  const { chromium } = await import("@playwright/test");
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
  const page = await browser.newPage({ viewport: { width: 180, height: 180 } });
  for (const variant of variants) {
    const icon = readFileSync(join(HERE, `${variant}-icon.svg`), "utf8");
    await page.setContent(`<style>body{margin:0}svg{display:block;width:180px}</style>${icon}`);
    writeFileSync(join(HERE, `${variant}-touch.png`), await page.screenshot());
  }
  await browser.close();
} else if (variants.includes(choice)) {
  for (const place of PLACES) {
    const to = (name) => join(APPS, place, name);
    copyFileSync(join(HERE, `${choice}-wordmark-on-dark.svg`), to("wordmark.svg"));
    copyFileSync(join(HERE, `${choice}-mark.svg`), to("mark.svg"));
    copyFileSync(join(HERE, `${choice}-touch.png`), to("touch.png"));
  }
} else {
  process.stderr.write(`name one of: ${variants.join(", ")}\n`);
  process.exitCode = 1;
}
