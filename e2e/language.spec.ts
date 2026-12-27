/// <reference types="node" />
/** Two players of one session, each with the story in a language of their own. */
import { expect, test, type Page } from "@playwright/test";

const GAME = process.env.GAME_URL ?? "http://localhost:5173";

const join = async (page: Page, name: string): Promise<void> => {
  await page.locator("#join input[name=name]").fill(name);
  await page.locator("#join input[name=name]").press("Enter");
  await expect(page.locator("#party")).toContainText(name);
};

/** Else the pages of this test go on drawing while the next one runs. */
test.afterEach(async ({ browser }) => {
  await Promise.all(browser.contexts().map((context) => context.close()));
});

test("a German and an English player each read their own language", async ({ browser }) => {
  const errors: string[] = [];
  const open = async (locale: string, url: string): Promise<Page> => {
    const context = await browser.newContext({ locale, viewport: { width: 1366, height: 650 } });
    const page = await context.newPage();
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(url);
    await expect(page.locator("#join")).toBeVisible();
    return page;
  };
  const ada = await open("en-GB", `${GAME}/?online&floor=2&lights=off`);
  await expect(ada.locator("#join select")).toHaveValue("en");
  await join(ada, "Ada");
  // From the browser's language, without a choice.
  const jule = await open("de-DE", `${ada.url()}&lights=off`);
  await expect(jule.locator("#join select")).toHaveValue("de");
  await join(jule, "Jule");

  await expect(ada.locator("#story")).toContainText("The Lantern King has taken every light");
  await expect(jule.locator("#story")).toContainText("Der Lantern King hat der Stadt alle Lichter");
  await expect(jule.locator("#story span")).toHaveAttribute("lang", "de");
  await expect(ada.locator("#secrets")).toContainText("Secrets found: 0 of 9");
  await expect(jule.locator("#secrets")).toContainText("Geheimnisse: 0 von 9");
  // Everything else is English for both.
  await expect(jule.locator("#place b")).toHaveText("The Crypt, floor 2");
  await expect(jule.locator("#help-hint")).toHaveText("Help (H)");

  // In the middle of the session, for oneself only, and kept over a reload.
  await jule.keyboard.press("h");
  await jule.getByRole("button", { name: "Story and quest text: Deutsch" }).click();
  await expect(jule.locator("#secrets")).toContainText("Secrets found: 0 of 9");
  await ada.keyboard.press("h");
  await ada.getByRole("button", { name: "Story and quest text: English" }).click();
  await expect(ada.locator("#secrets")).toContainText("Geheimnisse: 0 von 9");
  await expect(jule.locator("#secrets")).toContainText("Secrets found: 0 of 9");
  await jule.reload();
  await expect(jule.locator("#secrets")).toContainText("Secrets found: 0 of 9");
  expect(errors).toEqual([]);
});
