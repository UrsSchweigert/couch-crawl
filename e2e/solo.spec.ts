/// <reference types="node" />
/** The built app for gamers (docs/specs/solo-app.md), offline: nothing answers but its own files. */
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test, type Page } from "@playwright/test";
import { FRESH_MS } from "../apps/game/src/freshPanels";
import { HeroClass, type HeroClassValue } from "@couch-crawl/protocol";
import {
  EnemyType,
  FILMED,
  RunResult,
  addEnemy,
  addHero,
  catchUp,
  createWorld,
  generateFloor,
  packWorld,
  startCamp,
  step,
  type PackedWorld,
  type World,
} from "@couch-crawl/sim";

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
  await page.getByRole("button", { name: "Save and leave" }).tap();
  await expect(page.locator("#saved-run")).toBeVisible();
  expect(lacking).toEqual([]);
  expect(errors).toEqual([]);
});

/** The run on the device, as the app has written it (savedRun.ts). */
interface Saved {
  floor: number;
  world: PackedWorld;
}
const STORE = "cc.run";
const saved = (page: Page): Promise<Saved | null> =>
  page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? "null") as Saved | null, STORE);
const tickOf = (run: Saved | null): number => Number(run?.world.body.world.tick);

/** The app is opened with this on the device. */
async function openWith(
  page: Page,
  text: string,
): Promise<{ lacking: string[]; errors: string[] }> {
  const wrong = await open(page);
  await page.evaluate(([key, value]) => localStorage.setItem(key!, value!), [STORE, text]);
  await page.reload();
  return wrong;
}

/** Taps a button of a panel once the panel takes a press. */
async function tapIn(page: Page, panel: string, name: string): Promise<void> {
  await expect(page.locator(panel)).toBeVisible();
  await expect(page.locator(panel)).not.toHaveAttribute("data-fresh");
  await page.locator(panel).getByRole("button", { name, exact: true }).tap();
}

/** Continue, up to where the run waits behind the pause. */
async function goOn(page: Page): Promise<void> {
  await tapIn(page, "#saved-run", "Continue");
  await expect(page.locator("#loading")).toBeHidden();
  await expect(page.locator("#help")).toBeVisible();
}

/** A hero alone with fiends all round. */
function surrounded(level: number, heroClass: HeroClassValue): World {
  const world = createWorld(11, generateFloor(11, level));
  addHero(world, 0, heroClass);
  catchUp(world, world.heroes[0]!);
  // A real run: without fiends of the floor nobody would lose it.
  world.spawnPacks = true;
  const { x, y } = world.room.spawn;
  for (const dx of [-60, 60]) addEnemy(world, EnemyType.Bramblet, x + dx, y + 40, 1000);
  return world;
}

test("closing the app in the middle of a fight loses nothing", async ({ page, context }) => {
  const world = surrounded(4, HeroClass.Warrior);
  for (let i = 0; i < 60; i++) step(world, new Map());
  // Begun on floor 2: that is where "Play again" begins, however often it goes on.
  const before: Saved = { floor: 2, world: packWorld(world) };
  const { lacking, errors } = await openWith(page, JSON.stringify(before));
  await expect(page.locator("#saved-run")).toContainText("The Mossworks, floor 4");
  // So that what is there afterwards has been written by the run that goes on.
  await page.evaluate((key) => localStorage.removeItem(key), STORE);
  await goOn(page);
  await expect.poll(() => saved(page)).not.toBeNull();
  expect((await saved(page))!.world.body).toEqual(before.world.body);
  expect((await saved(page))!.floor).toBe(2);

  // On with the fight, until the game has heard the finger.
  await tapIn(page, "#help", "Close");
  const dodge = page.locator("#bar .slots button").last();
  const rested = await dodge.innerHTML();
  await dodge.tap();
  await expect.poll(() => dodge.innerHTML()).not.toBe(rested);
  // Nobody is greeted as if they had only just come.
  await expect(page.locator("#story")).toBeHidden();
  // The page goes away, as when the app is closed: nobody has paused or saved.
  await page.goto("about:blank");
  await page.close();

  const again = await context.newPage();
  again.on("pageerror", (error) => errors.push(error.message));
  await again.goto(`${APP}/`);
  const left = (await saved(again))!;
  expect(tickOf(left)).toBeGreaterThan(tickOf(before));
  expect((left.world.body.world.enemies as unknown[]).length).toBeGreaterThan(0);
  await again.evaluate((key) => localStorage.removeItem(key), STORE);
  await goOn(again);
  await expect.poll(() => saved(again)).not.toBeNull();
  expect((await saved(again))!.world.body).toEqual(left.world.body);
  expect((await saved(again))!.floor).toBe(2);
  expect(lacking).toEqual([]);
  expect(errors).toEqual([]);
});

test("the game waits behind the pause when the app goes to the background", async ({ page }) => {
  await open(page);
  await begin(page, "Warrior", 1);
  await expect(page.locator("#loading")).toBeHidden();
  await expect(page.locator("#help")).toBeHidden();
  // By itself at the start of a floor.
  await expect.poll(() => saved(page)).not.toBeNull();
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
    Reflect.deleteProperty(document, "visibilityState");
  });
  await expect(page.locator("#help")).toBeVisible();
  const tick = tickOf(await saved(page));
  // Each opening of the pause saves: no tick has gone by behind it.
  await page.waitForTimeout(1000);
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  expect(tickOf(await saved(page))).toBe(tick);
});

test("a new run asks before it replaces the saved one", async ({ page }) => {
  const { errors } = await open(page);
  await begin(page, "Ranger", 1);
  await expect(page.locator("#loading")).toBeHidden();
  await page.locator("#help-hint").tap();
  await tapIn(page, "#help", "Save and leave");

  const waits = page.locator("#saved-run");
  await expect(waits).toContainText("The Crypt, floor 1");
  await expect(waits).toContainText("Your Ranger goes on where you stopped.");
  await tapIn(page, "#saved-run", "New run");
  await expect(waits).toContainText("gone for good");
  await tapIn(page, "#saved-run", "Keep it");
  await expect(waits.getByRole("button", { name: "Continue" })).toBeVisible();
  await tapIn(page, "#saved-run", "New run");
  await tapIn(page, "#saved-run", "Replace it");
  await expect(page.locator("#phone-start")).toBeVisible();
  // Until the new one has begun the old one is there.
  expect((await saved(page))!.floor).toBe(1);
  await begin(page, "Cleric", 4);
  await expect(page.locator("#loading")).toBeHidden();
  await expect.poll(async () => (await saved(page))!.world.body.floor.level).toBe(4);
  expect(errors).toEqual([]);
});

test("a save that cannot be read is said so, and a new run can begin", async ({ page }) => {
  const { errors } = await openWith(page, '{"floor":1,"world":{"format":1');
  const waits = page.locator("#saved-run");
  await expect(waits).toContainText("cannot go on");
  await expect(waits.getByRole("button")).toHaveCount(1);
  await tapIn(page, "#saved-run", "New run");
  await begin(page, "Warrior", 1);
  await expect(page.locator("#loading")).toBeHidden();
  await expect.poll(async () => (await saved(page).catch(() => null))?.floor).toBe(1);
  expect(errors).toEqual([]);
});

test("death ends the run and its save", async ({ page }) => {
  // Saved half a second before the last hero falls for good.
  const world = surrounded(4, HeroClass.Ranger);
  const moments: PackedWorld[] = [];
  while (world.result === RunResult.None) {
    moments.push(packWorld(world));
    if (moments.length > 30) moments.shift();
    step(world, new Map());
    if (world.tick > 60 * 300) throw new Error("the hero lives");
  }
  const { errors } = await openWith(page, JSON.stringify({ floor: 4, world: moments[0] }));
  await goOn(page);
  await expect.poll(() => saved(page)).not.toBeNull();
  await tapIn(page, "#help", "Close");
  await expect(page.locator("#summary")).toBeVisible();
  expect(await saved(page)).toBeNull();
  await page.reload();
  await expect(page.locator("#phone-start")).toBeVisible();
  await expect(page.locator("#saved-run")).toBeHidden();
  expect(errors).toEqual([]);
});

/** The app is left, for a call or another one, which saves too. */
const leave = (page: Page): Promise<unknown> =>
  page.evaluate(() => window.dispatchEvent(new Event("blur")));

/** In the hall of the first boss, who wakes at the next tick. */
function atTheBoss(): World {
  const world = createWorld(11, generateFloor(11, 3));
  addHero(world, 0, HeroClass.Warrior);
  catchUp(world, world.heroes[0]!);
  Object.assign(world, { spawnPacks: true, intros: FILMED });
  const { x, y, half } = world.room.arena!;
  Object.assign(world.heroes[0]!, { x, y: y + half - 80 });
  return world;
}

test("whoever leaves during the film of a boss finds the pause after it", async ({ page }) => {
  await openWith(page, JSON.stringify({ floor: 1, world: packWorld(atTheBoss()) }));
  await goOn(page);
  await tapIn(page, "#help", "Close");
  await expect(page.locator("#intro")).toBeVisible();
  await leave(page);
  await expect(page.locator("#help")).toBeHidden();
  await tapIn(page, "#intro", "Skip");
  await expect(page.locator("#help")).toBeVisible();
});

test("a run saved at the end of a film waits before the fight", async ({ page }) => {
  const world = atTheBoss();
  while (world.introTicks === 0) step(world, new Map());
  while (world.introTicks > 6) step(world, new Map());
  await openWith(page, JSON.stringify({ floor: 1, world: packWorld(world) }));
  await goOn(page);
  // The rest of the film and not one tick more.
  await page.waitForTimeout(1000);
  await leave(page);
  expect(tickOf(await saved(page))).toBe(world.tick + 6);
});

test("a second tap on Close takes nothing of the camp below it", async ({ page }) => {
  await page.setViewportSize({ width: 667, height: 375 });
  const world = surrounded(4, HeroClass.Warrior);
  Object.assign(world, { gold: 500, enemies: [] });
  startCamp(world);
  await openWith(page, JSON.stringify({ floor: 4, world: packWorld(world) }));
  await goOn(page);
  await expect(page.locator("#help")).not.toHaveAttribute("data-fresh");
  // The moment in which a panel takes no tap lasts, however slow this machine is.
  await page.evaluate((moment) => {
    const later = window.setTimeout.bind(window);
    window.setTimeout = ((then: () => void, ms?: number, ...rest: unknown[]) =>
      ms === moment ? 0 : later(then, ms, ...rest)) as typeof window.setTimeout;
  }, FRESH_MS);
  const close = (await page.locator("#help .close").boundingBox())!;
  await page.touchscreen.tap(close.x + close.width / 2, close.y + close.height / 2);
  await expect(page.locator("#help")).toBeHidden();
  const below = await page.evaluate(({ x, y, width, height }) => {
    for (let i = 1; i < 20; i++)
      for (let j = 1; j < 20; j++) {
        const at = { x: x + (width * i) / 20, y: y + (height * j) / 20 };
        if (document.elementFromPoint(at.x, at.y)?.closest(".cards button")) return at;
      }
    return undefined;
  }, close);
  // Otherwise this test says nothing.
  expect(below).toBeDefined();
  await page.touchscreen.tap(below!.x, below!.y);
  await leave(page);
  const [hero] = (await saved(page))!.world.body.world.heroes as { picked: number }[];
  expect(hero!.picked).toBe(-1);
});

test("a new run that the device does not take says so", async ({ page }) => {
  const world = surrounded(4, HeroClass.Warrior);
  const older = JSON.stringify({ floor: 4, world: packWorld(world) });
  await openWith(page, older);
  await tapIn(page, "#saved-run", "New run");
  await tapIn(page, "#saved-run", "Replace it");
  await page.evaluate((key) => {
    const { setItem } = Storage.prototype;
    Storage.prototype.setItem = function (name: string, value: string) {
      if (name === key) throw new Error("full");
      setItem.call(this, name, value);
    };
  }, STORE);
  await begin(page, "Warrior", 1);
  await expect(page.locator("#loading")).toBeHidden();
  await expect(page.locator("#place .notice")).toBeVisible();
  await expect(page.locator("#place .notice")).toContainText("This run is not being saved");
  expect(await page.evaluate((key) => localStorage.getItem(key), STORE)).toBe(older);
});

test("the healers of a run that goes on still heal", async ({ page }) => {
  const world = surrounded(4, HeroClass.Warrior);
  Object.assign(world, { enemies: [], spawnPacks: false });
  for (const slot of [1, 2]) {
    addHero(world, slot, HeroClass.Cleric);
    catchUp(world, world.heroes[slot]!);
  }
  world.heroes[0]!.health = 10;
  await openWith(page, JSON.stringify({ floor: 4, world: packWorld(world) }));
  await goOn(page);
  await expect(page.locator("#bar .health span")).toHaveText(/^10\D/);
  await tapIn(page, "#help", "Close");
  const health = async (): Promise<number> =>
    parseInt(await page.locator("#bar .health span").innerText());
  // Far more than the hero gets back alone in this time, 40 at once and 40 half a minute later.
  await expect.poll(health, { timeout: 30_000 }).toBeGreaterThan(120);
});
