/// <reference types="node" />
/**
 * Keys of one's own in the game, and what an automatic checker says of the pages of the players, the
 * controls without an account and the website. The lead's and the operator's other pages are checked
 * in their own specs, at every screen that `shot` is called for.
 */
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { accessible, reachable } from "./access";

const GAME = process.env.GAME_URL ?? "http://localhost:5173";
const ADMIN = process.env.ADMIN_URL ?? "http://localhost:5174";
const SITE = `file://${join(import.meta.dirname, "../apps/site")}`;

let errors: string[] = [];
test.beforeEach(({ page }) => {
  errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
});
test.afterEach(() => expect(errors).toEqual([]));
test.use({ viewport: { width: 1366, height: 768 } });

interface Swinging {
  world: { heroes: ({ attackCooldown: number } | undefined)[] };
}

const keyOf = (page: Page, what: string) =>
  page.locator("#keys .list div", { hasText: what }).getByRole("button");

/** The intro comes before everything else. One key is enough. */
async function skipIntro(page: Page): Promise<void> {
  await expect(page.locator("#prologue")).toBeVisible();
  await page.keyboard.press("x");
  await expect(page.locator("#prologue")).toBeHidden();
}

/** The page that says what to do comes before the practice card; with the keyboard alone. */
async function gotIt(page: Page): Promise<void> {
  if (await page.locator("#welcome").isHidden()) await skipIntro(page);
  const button = page.locator("#welcome").getByRole("button", { name: "Got it" });
  await expect(button).toBeVisible();
  for (let i = 0; i < 80 && !(await button.evaluate((e) => e === document.activeElement)); i++)
    await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(page.locator("#welcome")).toBeHidden();
}

test("a key of one's own is taken, kept and named, and one used twice is refused", async ({
  page,
}) => {
  await page.goto(`${GAME}/?lights=off`);
  const card = page.locator("#practice");
  await gotIt(page);
  await expect(card).toContainText("or use W A S D or the arrow keys");
  // With the keyboard alone: the help, the list, a key, another for it.
  await page.keyboard.press("h");
  const summary = page.locator("#keys summary");
  for (let i = 0; i < 20 && !(await summary.evaluate((e) => e === document.activeElement)); i++)
    await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(keyOf(page, "Dodge")).toHaveText("Shift");
  await keyOf(page, "Dodge").focus();
  await page.keyboard.press("Space");
  await expect(keyOf(page, "Dodge")).toHaveText("Press a key…");
  const note = page.locator("#keys .note");
  await page.keyboard.press("q");
  await expect(note).toContainText("Q is already the key for “Drink the potion”");
  await page.keyboard.press("F6");
  await expect(note).toContainText("belongs to the browser");
  await expect(keyOf(page, "Dodge")).toHaveText("Press a key…");
  await page.keyboard.press("Escape");
  await expect(keyOf(page, "Dodge")).toHaveText("Shift");
  // Escape has only taken the question back.
  await expect(page.locator("#help")).toBeVisible();

  for (const [what, key] of [
    ...[["Dodge", "c"] as const, ["Walk up", "i"] as const, ["Walk left", "j"] as const],
    ...[["Walk down", "k"] as const, ["Walk right", "o"] as const, ["Help", "p"] as const],
  ]) {
    await keyOf(page, what).click();
    await page.keyboard.press(key);
    await expect(keyOf(page, what)).toHaveText(key.toUpperCase());
  }
  await expect(page.locator("#help dl")).toContainText("Click the ground, or I J K O");
  await page.keyboard.press("p");
  await expect(page.locator("#help")).toBeHidden();
  await page.reload();
  // Played alone, a reload begins a new run, so the intro comes again.
  await skipIntro(page);
  await expect(page.locator("#help-hint")).toHaveText("Help (P)");
  await expect(card).toContainText("or use I J K O.");
  await expect(page.locator("#bar")).toContainText("C");

  // The old key does nothing, the new one walks: the card goes on.
  await page.keyboard.down("d");
  await page.waitForTimeout(1500);
  await page.keyboard.up("d");
  await expect(card).toContainText("Walk: click the ground");
  await page.keyboard.down("o");
  await expect(card).toContainText("Attack: click a barrel");
  await page.keyboard.up("o");

  await page.keyboard.press("p");
  await summary.click();
  await page.getByRole("button", { name: "Bring the default keys back" }).click();
  await expect(page.locator("#help-hint")).toHaveText("Help (H)");
  await page.keyboard.press("h");
  await expect(page.locator("#help")).toBeHidden();
});

const focused = (page: Page) => page.evaluate(() => document.activeElement?.tagName);

test("after a click the keys are the game's again, and Esc brings them back from Tab", async ({
  page,
}) => {
  await page.goto(`${GAME}/?lights=off`);
  const card = page.locator("#practice");
  await gotIt(page);
  await expect(card).toContainText("Walk: click the ground");
  await page.keyboard.down("d");
  await expect(card).toContainText("Attack: click a barrel");
  await page.keyboard.up("d");
  await page.locator("#help-hint").click();
  await page.locator("#keys summary").click();
  await page.keyboard.press("Space");
  // The list has not been shut by it.
  await expect(keyOf(page, "Dodge")).toBeVisible();
  await keyOf(page, "Dodge").click();
  await page.keyboard.press("c");
  await expect(keyOf(page, "Dodge")).toHaveText("C");
  // Watched where the swing is written, and in place before the key goes: a press that is not
  // waited for can reach the page first, and on a slow machine its whole swing is over by then.
  await page.evaluate(() => {
    const page = window as unknown as Record<"couchScene", Swinging> & { swung?: boolean };
    const hero = page.couchScene.world.heroes[0]!;
    let left = hero.attackCooldown;
    Object.defineProperty(hero, "attackCooldown", {
      configurable: true,
      enumerable: true,
      get: () => left,
      // Only a new swing raises it; one still running counts down.
      set: (value: number) => {
        page.swung ||= value > left;
        left = value;
      },
    });
  });
  await page.keyboard.press("Space");
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { swung?: boolean }).swung), {
      timeout: 20_000,
    })
    .toBe(true);
  await expect(keyOf(page, "Dodge")).toHaveText("C");
  // Also a key that is chosen with the keyboard leaves no question behind.
  await keyOf(page, "Dodge").focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("k");
  await page.keyboard.press("Space");
  await expect(keyOf(page, "Dodge")).toHaveText("K");

  await page.keyboard.press("Escape");
  await expect(page.locator("#help")).toBeHidden();
  await page.locator("#hero input").focus();
  await page.keyboard.press("Escape");
  expect(await focused(page)).toBe("BODY");
  await page.keyboard.press("Tab");
  expect(await focused(page)).not.toBe("BODY");
  await page.keyboard.press("Escape");
  expect(await focused(page)).toBe("BODY");
});

test("a skill clicked below the game is used", async ({ page }) => {
  await page.goto(`${GAME}/?lights=off`);
  const dodge = page.locator("#bar .slots button").last();
  await dodge.click();
  await expect(dodge).toHaveClass(/cooling/);
});

test("the game's pages can be read out, seen and reached", async ({ page }) => {
  await page.goto(`${GAME}/?online&lights=off`);
  await expect(page.locator("#join")).toBeVisible();
  await expect(page.locator("#join .flashes")).toContainText("photosensitive epilepsy");
  await accessible(page, "join");
  await reachable(page, "join");
  // Joining with the keyboard alone.
  await page.locator("#join input[name=name]").focus();
  await page.keyboard.type("Ada");
  await page.keyboard.press("Enter");
  await expect(page.locator("#prologue")).toBeVisible();
  await accessible(page, "intro");
  await skipIntro(page);
  await expect(page.locator("#briefing")).toBeVisible();
  await accessible(page, "your screen");
  await reachable(page, "your screen");
  await page.keyboard.press("x");
  await accessible(page, "how the classes work together");
  await page.keyboard.press("x");
  await expect(page.locator("#briefing")).toBeHidden();
  await expect(page.locator("#welcome")).toBeVisible();
  await accessible(page, "what to do");
  await gotIt(page);
  await expect(page.locator("#practice")).toBeVisible();
  await accessible(page, "game");
  await page.keyboard.press("h");
  await page.locator("#keys summary").click();
  await accessible(page, "help");
  await reachable(page, "help");
});

for (const [name, viewport] of [
  ["phone", { width: 375, height: 812 }],
  ["desktop", { width: 1366, height: 768 }],
] as const) {
  test(`the controls and the website on a ${name}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto(ADMIN);
    await accessible(page, "controls, before");
    await reachable(page, "controls, before");
    await page.locator("input[name=email]").fill("lead@example.test");
    await page.keyboard.press("Enter");
    await accessible(page, "controls, signed in");
    await page.getByRole("button", { name: "Create session" }).click();
    const tabs = page.getByRole("navigation").getByRole("button");
    await expect(tabs.first()).toBeVisible();
    for (const tab of await tabs.all()) {
      await tab.click();
      const screen = `controls, ${await tab.textContent()}`;
      await accessible(page, screen);
      await reachable(page, screen);
    }
    for (const file of [
      ...["index.html", "story.html", "de/index.html", "de/story.html"],
      ...["app-support.html", "app-privacy.html", "de/app-support.html", "de/app-privacy.html"],
    ]) {
      await page.goto(`${SITE}/${file}`);
      await accessible(page, file);
      await reachable(page, file);
    }
  });
}
