/**
 * Prints the how-to guides (the .html files here) as the PDFs that go with the mails and into the
 * operator panel, services/account/guides:
 *
 *   npm run guides                  CHROMIUM names a browser of your own
 *
 * The pictures are those of shots.ts. `{{icon:key}}` in a guide is an icon of the lead's screens.
 */
import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import { sourcesOf } from "./sources";
import { ICONS } from "../../apps/admin/src/session/icons";
import { GUIDES, type GuideId } from "../../services/account/src/guides";

const ROOT = join(import.meta.dirname, "../..");
const OUT = join(ROOT, "services/account/guides");
const file = (path: string): string => readFileSync(join(ROOT, path), "utf8");
const data = (path: string, type: string): string =>
  `data:${type};base64,${readFileSync(join(ROOT, path)).toString("base64")}`;

const face = (family: string, weight: number, path: string): string =>
  `@font-face { font-family: ${family}; font-weight: ${weight}; src: url(${data(path, "font/woff2")}); }`;
const FONTS = [
  face("Grenze", 600, "apps/site/fonts/grenze-gotisch-latin-600.woff2"),
  face("Alegreya", 400, "apps/site/fonts/alegreya-sans-latin-400.woff2"),
  face("Alegreya", 700, "apps/site/fonts/alegreya-sans-latin-700.woff2"),
].join("\n");

function pageOf(id: GuideId): string {
  const html = file(`tools/guides/${id}.html`)
    .replaceAll("{{logo}}", () =>
      file("apps/admin/public/logo/wordmark.svg").replace("<svg", '<svg class="logo"'),
    )
    .replace(/\{\{icon:(\w+)\}\}/g, (_, name: string) => {
      const drawn = ICONS[name as keyof typeof ICONS];
      if (!drawn) throw new Error(`no icon ${name}`);
      return `<svg viewBox="0 0 64 64" aria-hidden="true">${drawn}</svg>`;
    })
    .replace(/src="([^"]+\.jpg)"/g, (_, path: string) => {
      return `src="${data(`tools/guides/${path}`, "image/jpeg")}"`;
    });
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
    <style>${FONTS}\n${file("tools/guides/look.css")}</style>${html}</html>`;
}

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch(
  process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {},
);
try {
  const page = await browser.newPage();
  for (const id of Object.keys(GUIDES) as GuideId[]) {
    await page.setContent(pageOf(id));
    await page.evaluate("document.fonts.ready");
    const path = join(OUT, GUIDES[id]);
    await page.pdf({
      path,
      preferCSSPageSize: true,
      printBackground: true,
      tagged: true,
      outline: true,
    });
    console.log(`${GUIDES[id]}: ${Math.round(statSync(path).size / 1024)} KB`);
  }
  writeFileSync(join(OUT, "sources.txt"), `${sourcesOf()}\n`);
} finally {
  await browser.close();
}
