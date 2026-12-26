/// <reference types="node" />
/** A phone gets the page about the computer and loads no game; a touch laptop gets the game. */
import { devices, expect, test } from "@playwright/test";

const GAME = process.env.GAME_URL ?? "http://localhost:5173";
const LINK = `${GAME}/?code=PHONE1`;

test("a phone is told to use a computer", async ({ browser, browserName }) => {
  for (const [size, viewport] of [
    ["upright", { width: 360, height: 740 }],
    ["sideways", { width: 844, height: 390 }],
  ] as const) {
    const context = await browser.newContext({ ...devices["Pixel 7"], viewport });
    if (browserName === "chromium")
      await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    // The others do not let a test read the clipboard: what was written is kept beside it.
    else
      await context.addInitScript(() => {
        let text = "";
        navigator.clipboard.writeText = async (written) => void (text = written);
        navigator.clipboard.readText = async () => text;
      });
    const page = await context.newPage();
    const errors: string[] = [];
    const requests: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("request", (request) => requests.push(request.url()));
    await page.addInitScript(() => {
      const seen = window as Window & { shared?: unknown };
      navigator.share = async (data) => void (seen.shared = data);
    });
    await page.goto(LINK);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Open this on your computer");
    await expect(page.locator(".invited")).toBeVisible();
    await expect(page.locator("#join")).toBeHidden();
    await expect(page.locator("#help-hint")).toBeHidden();
    await page.getByRole("button", { name: "Copy the link" }).click();
    await expect(page.locator("#phone .note")).toContainText("Copied");
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(LINK);
    await page.getByRole("button", { name: "Send the link" }).click();
    const shared = await page.evaluate(() => (window as Window & { shared?: unknown }).shared);
    expect(shared).toEqual({ title: "Wickwardens", url: LINK });
    await expect(page.getByRole("link", { name: "Open the controls" })).toHaveAttribute(
      "href",
      /5174/,
    );
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(wide, size).toBeLessThanOrEqual(0);
    expect(requests.filter((url) => /phaser|\/src\/main\.ts|\/sessions/.test(url))).toEqual([]);
    expect(errors).toEqual([]);
    await context.close();
  }
});

test("a laptop with a touch screen gets the game", async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    hasTouch: true,
    // The WebKit of these tests calls itself a Mac, and a Mac with a touch screen is an iPad.
    userAgent:
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36",
  });
  const page = await context.newPage();
  // A link that opens nothing says so before anybody types a name.
  await page.goto(LINK);
  await expect(page.locator("#waiting")).toContainText("This link does not work");
  await expect(page.locator("#join")).toBeHidden();
  await page.goto(`${GAME}/?online`);
  await expect(page.locator("#join")).toBeVisible();
  await expect(page.locator("#phone")).toBeHidden();
  await context.close();
});
