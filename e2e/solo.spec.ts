/// <reference types="node" />
/** The built app for gamers (docs/specs/solo-app.md), offline: nothing answers but its own files. */
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test, type Page } from "@playwright/test";

const DIST = fileURLToPath(new URL("../apps/solo/dist/", import.meta.url));
/** Nobody is there; the test answers. */
const APP = "https://localhost";
const TYPES: Readonly<Record<string, string>> = {
  ...{
    ".html": "text/html",
    ".js": "text/javascript",
    ".css": "text/css",
    ".json": "application/json",
  },
  ...{
    ".svg": "image/svg+xml",
    ".webp": "image/webp",
    ".png": "image/png",
    ".woff2": "font/woff2",
  },
  ...{ ".mp3": "audio/mpeg", ".m4a": "audio/mp4", ".mp4": "video/mp4", ".webm": "video/webm" },
};

/** The app in a browser without a network; what it asked for in vain, and what went wrong. */
async function open(page: Page): Promise<{ lacking: string[]; errors: string[] }> {
  const [lacking, errors]: [string[], string[]] = [[], []];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("websocket", (socket) => lacking.push(socket.url()));
  await page.context().setOffline(true);
  await page.context().route("**/*", async (route) => {
    const url = new URL(route.request().url());
    const file = join(DIST, url.pathname === "/" ? "index.html" : decodeURIComponent(url.pathname));
    if (url.origin === APP && existsSync(file) && statSync(file).isFile()) {
      const contentType = TYPES[extname(file)] ?? "application/octet-stream";
      return route.fulfill({ body: readFileSync(file), contentType });
    }
    lacking.push(url.href);
    return route.abort();
  });
  await page.goto(`${APP}/`);
  return { lacking, errors };
}

/** The first moment of a panel takes no tap (freshPanels.ts). */
async function begin(page: Page, name: string, floor: number): Promise<void> {
  const start = page.locator("#phone-start");
  await expect(start).toBeVisible();
  await expect(start).not.toHaveAttribute("data-fresh");
  for (const [part, words] of [
    [".class", name],
    [".floor", String(floor)],
  ] as const) {
    const label = start.locator(`${part} label`).filter({ hasText: new RegExp(`^${words}`) });
    // "1" is the beginning of "10" as well.
    await label.first().tap();
    await expect(label.first().locator("input")).toBeChecked();
  }
  await page.getByRole("button", { name: "Start" }).tap();
}

/** Each class once, on a floor of each place. */
for (const [name, floor, place] of [
  ["Warrior", 1, "The Crypt"],
  ["Cleric", 4, "The Mossworks"],
  ["Ranger", 9, "The Icehouse"],
  ["Warrior", 10, "The Last Hall"],
] as const) {
  test(`a ${name} plays on floor ${floor} without a network`, async ({ page }) => {
    const { lacking, errors } = await open(page);
    await begin(page, name, floor);
    await expect(page.locator("#bar .health")).toBeVisible();
    await expect(page.locator("#loading")).toBeHidden();
    await expect(page.locator("#place b")).toContainText(place);
    await expect(page.locator("#bar .slots button")).toHaveCount(5);

    // The dodge cools down, so the game runs and hears the finger.
    const dodge = page.locator("#bar .slots button").last();
    const before = await dodge.innerHTML();
    await dodge.tap();
    await expect.poll(() => dodge.innerHTML()).not.toBe(before);

    // Compressed art, as on a phone: the pages told so, and none was taken back.
    expect(page.url()).not.toContain("original");
    await expect(page.locator("#party, #chat, #mic, #left")).toHaveCount(0);
    await page.waitForTimeout(3000);
    await page.screenshot({ path: test.info().outputPath("floor.png") });
    expect(lacking).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test("the help says nothing of keys and sessions, and leads back to the start", async ({
  page,
}) => {
  const { lacking, errors } = await open(page);
  await begin(page, "Warrior", 1);
  await expect(page.locator("#loading")).toBeHidden();
  await page.locator("#help-hint").tap();
  await expect(page.locator("#help")).toBeVisible();
  await expect(page.locator("#help")).not.toHaveAttribute("data-fresh");
  expect(await page.locator("#help").innerText()).not.toMatch(/microphone|session|\bkey|click/i);
  await page.getByRole("button", { name: "Change class, healers or floor" }).tap();
  await expect(page.locator("#phone-start")).toBeVisible();
  expect(lacking).toEqual([]);
  expect(errors).toEqual([]);
});
