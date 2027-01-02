/// <reference types="node" />
/** The introduction of a boss: everybody sees it, and only the team lead can end it. */
import { expect, test, type Page } from "@playwright/test";

const GAME = process.env.GAME_URL ?? "http://localhost:5173";

/** The part of the game's scene the test reads. */
interface Scene {
  world: { introTicks: number; introsSeen: number };
}

const join = async (page: Page, name: string): Promise<void> => {
  await page.locator("#join input[name=name]").fill(name);
  await page.locator("#join input[name=name]").press("Enter");
  await expect(page.locator("#party")).toContainText(name);
};

/** In the last hall the party arrives just outside the ring of the boss. */
const approach = async (page: Page): Promise<void> => {
  // A key pressed before the game has begun is not heard.
  await page.waitForFunction(() => "couchScene" in window);
  await page.locator("canvas").click({ position: { x: 5, y: 5 }, button: "middle" });
  await page.keyboard.down("w");
  await page.keyboard.down("d");
};

/** Else the pages of this test go on drawing while the next one runs. */
test.afterEach(async ({ browser }) => {
  await Promise.all(browser.contexts().map((context) => context.close()));
});

test("the lead ends a boss's introduction for everybody", async ({ browser }) => {
  const lead = await (await browser.newContext()).newPage();
  const errors: string[] = [];
  lead.on("pageerror", (error) => errors.push(error.message));
  await lead.goto(`${GAME}/?online&floor=10&lights=off`);
  await join(lead, "Ada");
  // Without motion there is a still in place of the film.
  const player = await (await browser.newContext({ reducedMotion: "reduce" })).newPage();
  player.on("pageerror", (error) => errors.push(error.message));
  const asked: string[] = [];
  player.on("request", (request) => asked.push(request.url()));
  await player.goto(`${lead.url()}&lights=off`);
  await join(player, "Ben");

  await lead.locator("#host summary").click();
  await lead.getByRole("button", { name: "Start" }).click();
  for (const page of [lead, player]) await approach(page);
  // Paused at once: on a slow machine the introduction would be over before the looking is done.
  await expect(lead.locator("#intro")).toBeVisible();
  // Sent without waiting for the button to sit still: a machine that draws this slowly takes
  // longer over an ordinary click than the introduction lasts.
  await lead.getByRole("button", { name: "Pause" }).dispatchEvent("click");
  for (const page of [lead, player]) {
    await expect(page.locator("#intro")).toBeVisible();
    await expect(page.locator("#intro b")).toHaveText("The Lantern King");
  }
  await expect(player.locator("#intro button")).toBeHidden();
  await expect(player.locator("#intro p")).toBeVisible();
  // It waits with everything else.
  await player.waitForTimeout(8000);
  await expect(player.locator("#intro")).toBeVisible();
  await lead.getByRole("button", { name: "Skip for everybody" }).click();
  for (const page of [lead, player]) await expect(page.locator("#intro")).toBeHidden();
  expect(asked.filter((url) => /assets\/intro\/.*\.webp/.test(url))).toHaveLength(1);
  expect(asked.filter((url) => /assets\/intro\/.*\.(webm|mp4)/.test(url))).toEqual([]);
  expect(errors).toEqual([]);
});

test("alone it ends by itself, or with the button", async ({ page }) => {
  // Alone the game runs in the page: drawn without a graphics chip it falls far behind the clock.
  test.setTimeout(9 * 60_000);
  await page.goto(`${GAME}/?floor=10&lights=off`);
  await approach(page);
  await expect(page.locator("#intro")).toBeVisible();
  await expect(page.locator("#intro b")).toHaveClass("shown");
  await page.locator("#intro button").click();
  await expect(page.locator("#intro")).toBeHidden();
  const seen = await page.evaluate(
    () => (window as never as { couchScene: Scene }).couchScene.world,
  );
  expect(seen).toMatchObject({ introTicks: 0, introsSeen: 8 });
  await page.reload();
  await approach(page);
  await expect(page.locator("#intro")).toBeVisible();
  await expect(page.locator("#intro")).toBeHidden({ timeout: 4 * 60_000 });
});
