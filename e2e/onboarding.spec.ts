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
  // First the intro scrolls up the screen. The game goes on under it, and the rest waits.
  const intro = page.locator("#prologue");
  await expect(intro).toContainText("There was once a town that never got dark.");
  const title = intro.getByRole("heading");
  const before = (await title.boundingBox())!.y;
  await expect.poll(async () => (await title.boundingBox())!.y).toBeLessThan(before - 5);
  await expect(page.locator("#welcome")).toBeHidden();
  await expect(card).toBeHidden();
  await expect(page.locator("#story")).toBeHidden();
  await intro.getByRole("button", { name: "Skip (X)" }).click();
  await expect(intro).toBeHidden();
  // Then the page that says what to do.
  const welcome = page.locator("#welcome");
  await expect(welcome).toContainText("Stay together.");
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
  await expect(intro).toBeHidden();

  // From the help all of it can be had again; the intro stands still then.
  await page.keyboard.press("h");
  await page.getByRole("button", { name: "How it all began" }).click();
  await expect(page.locator("#help")).toBeHidden();
  await expect(intro).toHaveClass("still");
  await expect(intro.getByText("Bring the lights home.")).toBeInViewport();
  await intro.getByRole("button", { name: "Go on (X)" }).click();
  await expect(intro).toBeHidden();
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

test("without motion the intro stands still, is scrolled by hand, and speaks German", async ({
  browser,
}) => {
  // So low that it does not fit.
  const page = await (
    await browser.newContext({
      viewport: { width: 480, height: 320 },
      reducedMotion: "reduce",
      locale: "de-DE",
    })
  ).newPage();
  await page.goto(`${GAME}/?lights=off`);
  const intro = page.locator("#prologue");
  await expect(intro).toHaveClass("still");
  await expect(intro.getByRole("heading")).toHaveText("Die Stadt ohne Licht");
  const mission = intro.getByText("Bringt die Lichter nach Hause.");
  const top = (await mission.boundingBox())!.y;
  await page.waitForTimeout(1000);
  expect((await mission.boundingBox())!.y).toBe(top);
  await expect(mission).not.toBeInViewport();
  // The hero can walk while it is there.
  const at = (): Promise<number> =>
    page.evaluate(() => {
      const { couchScene } = window as unknown as {
        couchScene: { world: { heroes: { x: number; y: number }[] } };
      };
      const { x, y } = couchScene.world.heroes[0]!;
      return Math.hypot(x, y);
    });
  const before = await at();
  await page.keyboard.down("d");
  await expect.poll(async () => Math.abs((await at()) - before)).toBeGreaterThan(10);
  await page.keyboard.up("d");
  await expect(intro).toBeVisible();
  await intro.locator(".body").hover();
  await page.mouse.wheel(0, 2000);
  await expect(mission).toBeInViewport();
  await intro.getByRole("button", { name: "Weiter (X)" }).click();
  await expect(intro).toBeHidden();
});

// A test of its own: after 15 s the still page counts as read, and the walk above takes longer
// than that on a slow machine.
test("an intro closed at once has not been read, so the caption says it in short", async ({
  browser,
}) => {
  const page = await (
    await browser.newContext({
      viewport: { width: 480, height: 320 },
      reducedMotion: "reduce",
      locale: "de-DE",
    })
  ).newPage();
  await page.goto(`${GAME}/?lights=off`);
  const intro = page.locator("#prologue");
  await intro.getByRole("button", { name: "Weiter (X)" }).click();
  await expect(intro).toBeHidden();
  await expect(page.locator("#welcome")).toBeVisible();
  await page.keyboard.press("x");
  await expect(page.locator("#practice")).toBeVisible();
  await expect(page.locator("#story")).toContainText("In der ganzen Stadt sind die Lampen aus.");
});
