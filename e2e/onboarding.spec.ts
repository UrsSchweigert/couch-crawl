/// <reference types="node" />
/** The guided first minute: there for a new browser, gone for good once skipped. */
import { expect, test } from "@playwright/test";

const GAME = process.env.GAME_URL ?? "http://localhost:5173";

/** Else the pages of this test go on drawing while the next one runs. */
test.afterEach(async ({ browser }) => {
  await Promise.all(browser.contexts().map((context) => context.close()));
});

test("the card comes once, and the story is told", async ({ browser }) => {
  const errors: string[] = [];
  const page = await (
    await browser.newContext({ viewport: { width: 1440, height: 900 } })
  ).newPage();
  page.on("pageerror", (error) => errors.push(error.message));
  const card = page.locator("#practice");
  await page.goto(`${GAME}/?online&lights=off`);
  await expect(page.locator("#join")).toBeVisible();
  await expect(card).toBeHidden();
  await page.locator("#join input[name=name]").fill("Ada");
  await page.locator("#join input[name=name]").press("Enter");
  // First the page that says what to do. The game goes on under it, and the rest waits.
  const welcome = page.locator("#welcome");
  await expect(welcome).toContainText("Ten floors down waits the Lantern King.");
  await expect(card).toBeHidden();
  await expect(page.locator("#story")).toBeHidden();
  await welcome.getByRole("button", { name: "Got it" }).click();
  await expect(welcome).toBeHidden();
  await expect(card).toContainText("Walk: click the ground");
  await expect(page.locator("#story")).toContainText("Every lamp in town has gone out");
  // A click closes the caption.
  await page.locator("#story").click();
  await expect(page.locator("#story")).toBeHidden();

  await page.keyboard.down("d");
  await expect(card).toContainText("Attack: click a barrel");
  await page.keyboard.up("d");
  await page.keyboard.press("Space");
  await expect(card).toContainText("Press 1");
  await page.keyboard.press("h");
  await expect(card).toBeHidden();
  await page.keyboard.press("h");
  await expect(card).toBeVisible();

  await page.keyboard.press("x");
  await expect(card).toBeHidden();
  await expect(page.locator("#story")).toContainText("Below: an old cellar");
  await page.reload();
  await expect(page.locator("#story")).toBeVisible();
  await expect(card).toBeHidden();
  await expect(welcome).toBeHidden();

  // From the help both can be had again.
  await page.keyboard.press("h");
  await page.getByRole("button", { name: "What to do" }).click();
  await expect(page.locator("#help")).toBeHidden();
  await expect(welcome).toBeVisible();
  await page.keyboard.press("x");
  await expect(welcome).toBeHidden();
  await page.keyboard.press("h");
  await page.getByRole("button", { name: "Practice again" }).click();
  await expect(page.locator("#help")).toBeHidden();
  await expect(card).toContainText("Walk: click the ground");
  expect(errors).toEqual([]);
});
