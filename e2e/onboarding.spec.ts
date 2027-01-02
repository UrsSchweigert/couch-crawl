/// <reference types="node" />
/** The guided first minute: there for a new browser, gone for good once skipped. */
import { expect, test, type Page } from "@playwright/test";
import { PICTURE } from "../apps/game/src/briefingText";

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
  // Then the two pages for a team, one after the other, and nothing else meanwhile.
  const briefing = page.locator("#briefing");
  const welcome = page.locator("#welcome");
  await expect(briefing.getByRole("heading")).toHaveText("Your screen");
  await expect(briefing).toContainText("To me (G) Everybody sees on their map where you are.");
  await expect(welcome).toBeHidden();
  await expect(card).toBeHidden();
  await expect(page.locator("#story")).toBeHidden();
  await briefing.getByRole("button", { name: "Go on (X)" }).click();
  await expect(briefing.getByRole("heading")).toHaveText("Nobody does this alone");
  await expect(welcome).toBeHidden();
  await page.keyboard.press("x");
  await expect(briefing).toBeHidden();
  // Then the page that says what to do.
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
  await expect(briefing).toBeHidden();

  // From the help all of it can be had again; the intro stands still then.
  await page.keyboard.press("h");
  await page.getByRole("button", { name: "How it all began" }).click();
  await expect(page.locator("#help")).toBeHidden();
  await expect(intro).toHaveClass("still");
  await expect(intro.getByText("Bring the lights home.")).toBeInViewport();
  await intro.getByRole("button", { name: "Go on (X)" }).click();
  await expect(intro).toBeHidden();
  await page.keyboard.press("h");
  await page.getByRole("button", { name: "Nobody does this alone" }).click();
  await expect(page.locator("#help")).toBeHidden();
  await expect(briefing).toContainText("Warrior, the tank");
  await briefing.getByRole("button", { name: "Back" }).click();
  await expect(briefing.getByRole("heading")).toHaveText("Your screen");
  await briefing.getByRole("button", { name: "Skip" }).click();
  await expect(briefing).toBeHidden();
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

test("the two pages for a team hold nobody up, and wait for who chooses name and class", async ({
  browser,
}) => {
  const open = async (link: string, name: string, locale = "en-GB"): Promise<Page> => {
    const page = await (
      await browser.newContext({ viewport: { width: 1280, height: 720 }, locale })
    ).newPage();
    await page.goto(link);
    await page.locator("#join input[name=name]").fill(name);
    await page.locator("#join input[name=name]").press("Enter");
    await expect(page.locator("#prologue")).toBeVisible();
    return page;
  };
  const lead = await open(`${GAME}/?online&lights=off`, "Ada");
  const briefing = lead.locator("#briefing");
  // Who writes their name is not disturbed.
  const field = lead.locator("#hero input");
  await field.focus();
  await lead.locator("#prologue button").dispatchEvent("click");
  await expect(lead.locator("#prologue")).toBeHidden();
  await lead.waitForTimeout(500);
  await expect(briefing).toBeHidden();
  await expect(lead.locator("#welcome")).toBeHidden();
  await field.press("Enter");
  // Nor who goes on to choose a class: the panel stays for a while after the last touch.
  await lead.locator("#hero .classes button", { hasText: "Ranger" }).click();
  await lead.waitForTimeout(3000);
  await expect(briefing).toBeHidden();
  await expect(lead.locator("#hero")).toBeVisible();
  await expect(briefing).toBeVisible({ timeout: 30_000 });
  // A reload in the middle of it brings them again, but not the intro.
  await lead.reload();
  await expect(briefing.getByRole("heading")).toHaveText("Your screen");
  await expect(lead.locator("#prologue")).toBeHidden();
  const picture = briefing.getByRole("img");
  await expect
    .poll(() => picture.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBe(PICTURE.width);
  // Without a media server there is no microphone button, and no word of one.
  await expect(briefing.getByRole("listitem")).toHaveCount(6);
  await expect(briefing).not.toContainText("Microphone");
  await lead.evaluate(() => {
    const { couchScene } = window as unknown as { couchScene: { voice: object } };
    Object.assign(couchScene.voice, { available: true });
  });
  await expect(briefing.getByRole("listitem")).toHaveCount(7);
  await expect(briefing).toContainText("Microphone (V) Talk to the others.");
  await expect(briefing.locator("figure i")).toHaveCount(7);
  // One can walk while they are there, with the mouse too.
  const at = (): Promise<number> =>
    lead.evaluate(() => {
      const { couchNet } = window as unknown as {
        couchNet: { view(): { x: number; y: number } };
      };
      const { x, y } = couchNet.view();
      return Math.hypot(x, y);
    });
  const before = await at();
  const { x, y } = (await briefing.boundingBox())!;
  await lead.mouse.click(x + 400, y + 15);
  await expect.poll(async () => Math.abs((await at()) - before)).toBeGreaterThan(10);

  // What the corner under them says stands on them, and the lead's controls are over them, also where
  // the window is too small for a frame.
  const notice = briefing.locator(".notice");
  await expect(notice).toBeVisible();
  await expect(notice).toHaveText("Waiting for the team lead to start.");
  await lead.setViewportSize({ width: 1280, height: 560 });
  await lead.locator("#host summary").click();
  await lead.locator("#host").getByRole("button", { name: "Start", exact: true }).click();
  await expect(notice).toBeHidden();
  await lead.locator("#host").getByRole("button", { name: "Pause", exact: true }).click();
  await expect(notice).toBeVisible();
  await expect(notice).toHaveText("Paused by the team lead.");
  await lead.locator("#host").getByRole("button", { name: "Resume", exact: true }).click();
  await expect(notice).toBeHidden();
  await lead.locator("#host summary").click();
  // And their own buttons are free of it.
  await briefing.getByRole("button", { name: "Go on (X)" }).click();
  await briefing.getByRole("button", { name: "Back" }).click();
  await lead.setViewportSize({ width: 1280, height: 720 });

  // Somebody else has their own, in their language, while the first one still reads.
  const other = await open(lead.url(), "Ben", "de-DE");
  await other.keyboard.press("x");
  const german = other.locator("#briefing");
  await expect(german.getByRole("heading")).toHaveText("Dein Bildschirm");
  await expect(german).toContainText("To me (G) Alle sehen auf ihrer Karte");
  await german.getByRole("button", { name: "Überspringen" }).click();
  await expect(german).toBeHidden();
  await expect(other.locator("#welcome")).toBeVisible();
  await expect(briefing.getByRole("heading")).toHaveText("Your screen");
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
