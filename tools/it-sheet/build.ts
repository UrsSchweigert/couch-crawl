/**
 * Prints the sheet for a customer's IT department (en.html and de.html here), one page of A4 in each
 * language, to where the website links to it:
 *
 *   npm run it-sheet                CHROMIUM names a browser of your own
 *
 * Every line has been checked against the code and the server's settings. Before a change, check it
 * again, and set the date in both files (README.md of apps/site, "Sheet for the IT department").
 */
import { statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "@playwright/test";
import { SHEETS, sourcesOf } from "./sources";

const HERE = import.meta.dirname;
const SITE = join(HERE, "../../apps/site");

const browser = await chromium.launch(
  process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {},
);
try {
  const page = await browser.newPage();
  for (const [language, name] of Object.entries(SHEETS)) {
    await page.goto(pathToFileURL(join(HERE, `${language}.html`)).href);
    await page.evaluate("document.fonts.ready");
    const path = join(SITE, name);
    await page.pdf({ path, preferCSSPageSize: true, printBackground: true, tagged: true });
    console.log(`${name}: ${Math.round(statSync(path).size / 1024)} KB`);
  }
  writeFileSync(join(HERE, "sources.txt"), `${sourcesOf()}\n`);
} finally {
  await browser.close();
}
