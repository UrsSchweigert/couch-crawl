/// <reference types="node" />
/** The built app for gamers (docs/specs/solo-app.md), offline: nothing answers but its own files. */
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test, type Page } from "@playwright/test";
import { Below } from "../apps/game/src/below";
import { FRESH_MS } from "../apps/game/src/freshPanels";
import { PAD } from "../apps/game/src/gamepad";
import { FREE_FLOORS } from "../apps/solo/src/instead/fullGame";
import { HeroClass, type HeroClassValue } from "@couch-crawl/protocol";
import {
  CASTING_HALL,
  EnemyType,
  FILMED,
  FINAL_FLOOR,
  RunResult,
  addEnemy,
  addHero,
  catchUp,
  createWorld,
  generateFloor,
  keeperSpot,
  packWorld,
  pickBoon,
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

/** Apple's store as the test plays it: how it answers each question. */
interface Shop {
  owned: boolean;
  price: "4,99 €" | "missing" | "unreachable";
  buy: "bought" | "cancelled" | "pending" | "fails";
  restore: boolean | "fails";
}
/** Whoever plays below the free floors has bought them. */
const BOUGHT: Shop = { owned: true, price: "unreachable", buy: "fails", restore: "fails" };
const FOR_SALE: Shop = { owned: false, price: "4,99 €", buy: "bought", restore: false };

/**
 * Stands where the app's plug-in does (ios/App/App/FullGamePlugin.swift), behind the same bridge. What
 * is bought stays bought when the page is loaded again. `window.shop` changes it from outside.
 */
const openShop = (page: Page, shop: Shop): Promise<unknown> =>
  page.addInitScript((given) => {
    const KEPT = "test.owned";
    const heard: ((now: { owned: boolean }) => void)[] = [];
    const now = { ...given };
    const owned = (): boolean => (localStorage.getItem(KEPT) ?? String(given.owned)) === "true";
    const own = (own: boolean): { owned: boolean } => {
      localStorage.setItem(KEPT, String(own));
      return { owned: own };
    };
    const answers: Record<string, () => unknown> = {
      status: () => ({ owned: owned() }),
      price: () => {
        if (now.price === "unreachable") throw new Error("offline");
        return now.price === "missing" ? {} : { price: now.price };
      },
      buy: () => {
        if (now.buy === "fails") throw new Error("no");
        if (now.buy === "bought") own(true);
        return { outcome: now.buy };
      },
      restore: () => {
        if (now.restore === "fails") throw new Error("offline");
        return own(now.restore);
      },
    };
    Object.assign(window, {
      shop: {
        now,
        tell: (is: boolean) => heard.forEach((then) => then(own(is))),
      },
      Capacitor: {
        PluginHeaders: [
          {
            name: "FullGame",
            methods: [
              { name: "addListener" },
              ...Object.keys(answers).map((name) => ({ name, rtype: "promise" })),
            ],
          },
        ],
        nativePromise: async (_: string, method: string) => answers[method]!(),
        nativeCallback: async (_: string, _method: string, _options: unknown, then: never) =>
          String(heard.push(then)),
      },
    });
  }, shop);
interface ShopWindow {
  shop: { now: Shop; tell: (owned: boolean) => void };
}

/** The app in a browser without a network; what it asked for in vain, and what went wrong. */
async function open(
  page: Page,
  shop: Shop = BOUGHT,
): Promise<{ lacking: string[]; errors: string[] }> {
  await openShop(page, shop);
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

/** Chooses and starts, from the title or, once a new run is asked for there, from its own screen. */
async function begin(page: Page, name: string): Promise<void> {
  const start = page.locator("#phone-start");
  if (await start.isHidden()) await tapIn(page, "#title", "New run");
  await expect(start).toBeVisible();
  await expect(start).not.toHaveAttribute("data-fresh");
  const label = start.locator(".class label").filter({ hasText: new RegExp(`^${name}`) });
  await label.tap();
  await expect(label.locator("input")).toBeChecked();
  await page.getByRole("button", { name: "Start" }).tap();
  // How it all began, before every run; the game waits for it.
  const intro = page.locator("#prologue");
  await expect(intro).toContainText("There was once a town that never got dark.");
  await expect(intro).not.toHaveAttribute("data-fresh");
  await intro.getByRole("button", { name: "Skip" }).tap();
  await expect(intro).toBeHidden();
  // What to do, before the first run on this phone; the game waits for the answer.
  if (await page.evaluate(() => localStorage.getItem("cc.welcome") !== null)) return;
  const welcome = page.locator("#welcome");
  await expect(welcome).toContainText("Bring the lights back.");
  await expect(welcome).not.toHaveAttribute("data-fresh");
  await welcome.getByRole("button", { name: "Got it" }).tap();
  await expect(welcome).toBeHidden();
}

/** The dodge cools down, so the game runs and hears the finger. */
async function hearsTheFinger(page: Page): Promise<void> {
  const dodge = page.locator("#bar .slots button").last();
  const before = await dodge.innerHTML();
  await dodge.tap();
  await expect.poll(() => dodge.innerHTML()).not.toBe(before);
}

/** Each class once, on a floor of each place. A new run begins at the top, the others are saved ones. */
for (const [name, heroClass, floor, place] of [
  ["Warrior", HeroClass.Warrior, 1, "The Crypt"],
  ["Cleric", HeroClass.Cleric, 4, "The Mossworks"],
  ["Ranger", HeroClass.Ranger, 9, "The Icehouse"],
  ["Warrior", HeroClass.Warrior, 10, "The Last Hall"],
  ["Battlemage", HeroClass.Battlemage, 2, "The Crypt"],
  ["Rogue", HeroClass.Rogue, 7, "The Icehouse"],
  ["Cleric", HeroClass.Cleric, 11, "The Old Foundry"],
  ["Battlemage", HeroClass.Battlemage, 12, "The Old Foundry"],
  ["Ranger", HeroClass.Ranger, 13, "The Casting Hall"],
] as const) {
  test(`a ${name} plays on floor ${floor} without a network`, async ({ page }) => {
    let wrong;
    if (floor === 1) {
      wrong = await open(page);
      await begin(page, name);
    } else {
      const world = createWorld(11, generateFloor(11, floor));
      addHero(world, 0, heroClass);
      catchUp(world, world.heroes[0]!);
      wrong = await openWith(page, JSON.stringify({ floor: 1, world: packWorld(world) }));
      await goOn(page);
      await tapIn(page, "#help", "Go on");
    }
    await expect(page.locator("#bar .health")).toBeVisible();
    await expect(page.locator("#loading")).toBeHidden();
    await expect(page.locator("#place b")).toContainText(place);
    await expect(page.locator("#bar .slots button")).toHaveCount(7);
    await hearsTheFinger(page);

    // Compressed art, as on a phone: the pages told so, and none was taken back.
    expect(page.url()).not.toContain("original");
    await expect(page.locator("#party, #chat, #mic, #left")).toHaveCount(0);
    await page.waitForTimeout(3000);
    await page.screenshot({ path: test.info().outputPath("floor.png") });
    expect(wrong.lacking).toEqual([]);
    expect(wrong.errors).toEqual([]);
  });
}

test("the pause says nothing of keys and sessions, and leads back to the start", async ({
  page,
}) => {
  const { lacking, errors } = await open(page);
  await begin(page, "Warrior");
  await expect(page.locator("#loading")).toBeHidden();
  await page.locator("#help-hint").tap();
  for (const tab of ["Controls", "Sound and picture", "How to play"]) {
    await tapIn(page, "#help", tab);
    await expect(page.locator("#help h2")).toHaveText(tab);
    expect(await page.locator("#help").innerText()).not.toMatch(/microphone|session|\bkey|click/i);
  }
  await expect(page.locator("#help dt", { hasText: "Normal or Hard" })).toHaveCount(1);
  await tapIn(page, "#help", "Back");
  await expect(page.locator("#help .where")).toContainText("The Crypt, floor 1");
  await tapIn(page, "#help", "Save and leave");
  await expect(page.locator("#title")).toBeVisible();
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
  shop?: Shop,
): Promise<{ lacking: string[]; errors: string[] }> {
  const wrong = await open(page, shop);
  await page.evaluate(([key, value]) => localStorage.setItem(key!, value!), [STORE, text]);
  await page.reload();
  return wrong;
}

/** Taps a button of a panel once the panel takes a press. */
async function tapIn(page: Page, panel: string, name: string | RegExp): Promise<void> {
  await expect(page.locator(panel)).toBeVisible();
  await expect(page.locator(panel)).not.toHaveAttribute("data-fresh");
  await page.locator(panel).getByRole("button", { name, exact: true }).tap();
}

/** Continue, up to where the run waits behind the pause. */
async function goOn(page: Page): Promise<void> {
  await tapIn(page, "#title", /^Continue/);
  await expect(page.locator("#loading")).toBeHidden();
  await expect(page.locator("#help")).toBeVisible();
}

/** A hero alone with fiends all round. */
function surrounded(level: number, heroClass: HeroClassValue): World {
  const world = createWorld(11, generateFloor(11, level));
  addHero(world, 0, heroClass);
  catchUp(world, world.heroes[0]!);
  // A real run: without fiends of the floor nobody would lose it.
  Object.assign(world, { spawnPacks: true });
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
  await expect(page.locator("#title")).toContainText("The Mossworks, floor 4");
  // So that what is there afterwards has been written by the run that goes on.
  await page.evaluate((key) => localStorage.removeItem(key), STORE);
  await goOn(page);
  await expect.poll(() => saved(page)).not.toBeNull();
  // Nothing else has changed: a camp of the app waits, whatever the save says of it.
  const { body } = before.world;
  expect(body.world).toMatchObject({ patient: false });
  expect((await saved(page))!.world.body).toEqual({
    ...body,
    world: { ...body.world, patient: true },
  });
  expect((await saved(page))!.floor).toBe(2);

  // On with the fight, until the game has heard the finger.
  await tapIn(page, "#help", "Go on");
  await hearsTheFinger(page);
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
  await begin(page, "Warrior");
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
  await begin(page, "Ranger");
  await expect(page.locator("#loading")).toBeHidden();
  await page.locator("#help-hint").tap();
  await tapIn(page, "#help", "Save and leave");

  const waits = page.locator("#title");
  await expect(waits).toContainText("The Crypt, floor 1");
  await expect(waits).toContainText("Ranger");
  await tapIn(page, "#title", "New run");
  await expect(waits).toContainText("gone for good");
  await tapIn(page, "#title", "Keep it");
  await expect(waits.getByRole("button", { name: /^Continue/ })).toBeVisible();
  await tapIn(page, "#title", "New run");
  await tapIn(page, "#title", "Replace it");
  await expect(page.locator("#phone-start")).toBeVisible();
  // Until the new one has begun the old one is there.
  const classOf = async (): Promise<unknown> =>
    ((await saved(page))!.world.body.world.heroes as { heroClass: number }[])[0]!.heroClass;
  expect(await classOf()).toBe(HeroClass.Ranger);
  await begin(page, "Cleric");
  await expect(page.locator("#loading")).toBeHidden();
  await expect.poll(classOf).toBe(HeroClass.Cleric);
  expect((await saved(page))!.floor).toBe(1);
  expect(errors).toEqual([]);
});

test("a save that cannot be read is said so, and a new run can begin", async ({ page }) => {
  const { errors } = await openWith(page, '{"floor":1,"world":{"format":1');
  const waits = page.locator("#title");
  await expect(waits).toContainText("cannot go on");
  await expect(waits.getByRole("button", { name: /Continue/ })).toHaveCount(0);
  await tapIn(page, "#title", "New run");
  await begin(page, "Warrior");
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
  await tapIn(page, "#help", "Go on");
  await expect(page.locator("#summary")).toBeVisible();
  expect(await saved(page)).toBeNull();
  await page.reload();
  await expect(page.locator("#title").getByRole("button", { name: "New run" })).toBeVisible();
  await expect(page.locator("#title").getByRole("button", { name: /Continue/ })).toHaveCount(0);
  expect(errors).toEqual([]);
});

/** The app is left, for a call or another one, which saves too. */
const leave = (page: Page): Promise<unknown> =>
  page.evaluate(() => window.dispatchEvent(new Event("blur")));

/** The tick that the run has got to, however slowly this machine gets there. */
async function tick(page: Page): Promise<number> {
  await leave(page);
  const at = tickOf(await saved(page));
  // As by a key: no finger, so it need not wait.
  await page.locator("#help .close").evaluate((close: HTMLElement) => close.click());
  return at;
}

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
  await tapIn(page, "#help", "Go on");
  await expect(page.locator("#intro")).toBeVisible();
  await leave(page);
  await expect(page.locator("#help")).toBeHidden();
  // The button comes with a tap on the film.
  await expect(page.locator("#intro button")).toBeHidden();
  await expect(page.locator("#intro")).not.toHaveAttribute("data-fresh");
  await page.locator("#intro").tap();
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

test("a second tap on Go on takes nothing of the camp below it", async ({ page }) => {
  await page.setViewportSize({ width: 667, height: 375 });
  const world = surrounded(4, HeroClass.Warrior);
  Object.assign(world, { gold: 500, enemies: [] });
  startCamp(world);
  // With the merchant, whose wares lie where the pause has its buttons.
  pickBoon(world, 0, 0);
  await openWith(page, JSON.stringify({ floor: 4, world: packWorld(world) }));
  await goOn(page);
  await expect(page.locator("#help")).not.toHaveAttribute("data-fresh");
  // The moment in which a panel takes no tap lasts, however slow this machine is.
  await page.evaluate((moment) => {
    const later = window.setTimeout.bind(window);
    const held: (() => void)[] = [];
    Object.assign(window, { release: () => held.splice(0).forEach((then) => then()) });
    window.setTimeout = ((then: () => void, ms?: number, ...rest: unknown[]) =>
      ms === moment ? (held.push(then), 0) : later(then, ms, ...rest)) as typeof window.setTimeout;
  }, FRESH_MS);
  const close = (await page.locator("#help .close").boundingBox())!;
  await page.touchscreen.tap(close.x + close.width / 2, close.y + close.height / 2);
  await expect(page.locator("#help")).toBeHidden();
  const below = await page.evaluate(({ x, y, width, height }) => {
    for (let i = 1; i < 20; i++)
      for (let j = 1; j < 20; j++) {
        const at = { x: x + (width * i) / 20, y: y + (height * j) / 20 };
        if (document.elementFromPoint(at.x, at.y)?.closest(".ware")) return at;
      }
    return undefined;
  }, close);
  // Otherwise this test says nothing.
  expect(below).toBeDefined();
  const gold = page.locator("#camp h2 span");
  await expect(gold).toContainText("500 gold");
  await page.touchscreen.tap(below!.x, below!.y);
  const from = await tick(page);
  await expect.poll(() => tick(page)).toBeGreaterThan(from + 5);
  await expect(gold).toContainText("500 gold");
  // The moment over, the same tap does buy.
  await page.evaluate(() => (window as unknown as { release: () => void }).release());
  await expect(page.locator("#camp")).not.toHaveAttribute("data-fresh");
  await page.touchscreen.tap(below!.x, below!.y);
  await expect(gold).not.toContainText("500 gold");
});

test("a new run that the device does not take says so", async ({ page }) => {
  const world = surrounded(4, HeroClass.Warrior);
  const older = JSON.stringify({ floor: 4, world: packWorld(world) });
  await openWith(page, older);
  await tapIn(page, "#title", "New run");
  await tapIn(page, "#title", "Replace it");
  await page.evaluate((key) => {
    const { setItem } = Storage.prototype;
    Storage.prototype.setItem = function (name: string, value: string) {
      if (name === key) throw new Error("full");
      setItem.call(this, name, value);
    };
  }, STORE);
  await begin(page, "Warrior");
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
  await tapIn(page, "#help", "Go on");
  const health = async (): Promise<number> =>
    parseInt(await page.locator("#bar .health span").innerText());
  // Far more than the hero gets back alone in this time, 40 at once and 40 half a minute later.
  await expect.poll(health, { timeout: 30_000 }).toBeGreaterThan(120);
});

test("the camp waits without a clock, and a card is taken with the second tap", async ({
  page,
}) => {
  const world = surrounded(4, HeroClass.Warrior);
  Object.assign(world, { gold: 500, enemies: [] });
  startCamp(world);
  // The last moment of what the time used to be: somebody else's camp would end here.
  world.campTicks = 2;
  await openWith(page, JSON.stringify({ floor: 4, world: packWorld(world) }));
  await goOn(page);
  await tapIn(page, "#help", "Go on");
  const camp = page.locator("#camp");
  await expect(camp).toBeVisible();
  const from = await tick(page);
  await expect.poll(() => tick(page)).toBeGreaterThan(from + 10);
  await expect(camp).toBeVisible();
  await expect(camp).not.toHaveAttribute("data-fresh");
  await expect(camp.locator(".barrow")).toBeHidden();
  const cards = camp.locator(".cards button");
  await cards.nth(1).tap();
  await expect(cards.nth(1)).toHaveAttribute("aria-pressed", "true");
  await expect(cards.first()).toBeVisible();
  await expect(camp).toContainText("Tap it again to take it");
  await cards.nth(1).tap();
  // Then the merchant, over all of the screen.
  await expect(camp.locator(".barrow")).toBeVisible();
  await expect(cards.first()).toBeHidden();
  await tapIn(page, "#camp", /^Done/);
  await expect(camp).toBeHidden();
});

test("the first minute by touch: one thing at a time, whose control glows", async ({ page }) => {
  const { errors } = await open(page);
  await begin(page, "Warrior");
  const card = page.locator("#practice");
  await expect(card).toContainText("put your left thumb on the left half of the screen");
  await page.screenshot({ path: test.info().outputPath("walk.png") });
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: string, touchPoints: object[]): Promise<unknown> =>
    cdp.send("Input.dispatchTouchEvent", { type, touchPoints } as never);
  const glows = (control: string): Promise<string> =>
    page.locator(control).evaluate((e) => getComputedStyle(e).filter);
  await touch("touchStart", [{ x: 170, y: 290, id: 0 }]);
  await touch("touchMove", [{ x: 230, y: 290, id: 0 }]);
  await expect(card).toContainText("Attack: hold the large button.");
  await touch("touchEnd", []);
  await cdp.detach();
  await expect.poll(() => glows("#attack")).toContain("drop-shadow");
  await page.screenshot({ path: test.info().outputPath("attack.png") });
  await page.locator("#attack").tap();
  for (const [nth, words] of [
    [1, "you spin and hit everything around you"],
    [2, "you shove fiends away"],
    [3, "you shout, and fiends near you come for you"],
  ] as const) {
    const window = `#bar .slots button:nth-child(${nth})`;
    await expect(card).toContainText(`Tap the glowing window: ${words}`);
    // Only the shove goes one way.
    await expect(card.locator("small")).toHaveText(nth === 2 ? /^Held, it shows/ : "");
    await expect.poll(() => glows(window)).toContain("drop-shadow");
    expect(await glows("#attack")).toBe("none");
    await page.screenshot({ path: test.info().outputPath(`skill${nth}.png`) });
    await page.locator(window).tap();
  }
  await expect(card).toContainText("Dodge: tap the boot.");
  await page.locator("#bar .slots button").last().tap();
  await expect(card).toContainText("Your healers follow you by themselves.");
  await page.screenshot({ path: test.info().outputPath("healers.png") });
  await tapIn(page, "#practice", "Next");
  await expect(card).toContainText("That is it.");
  await page.screenshot({ path: test.info().outputPath("done.png") });
  await tapIn(page, "#practice", "Next");
  await expect(card).toBeHidden();
  // Once on this device.
  await page.reload();
  await goOn(page);
  await tapIn(page, "#help", "Go on");
  await expect(page.locator("#attack")).toBeVisible();
  await page.waitForTimeout(1000);
  await expect(card).toBeHidden();
  expect(errors).toEqual([]);
});

test("the first minute can be skipped", async ({ page }) => {
  await open(page);
  await begin(page, "Cleric");
  const card = page.locator("#practice");
  await tapIn(page, "#practice", "Skip practice");
  await expect(card).toBeHidden();
  expect(await page.evaluate(() => localStorage.getItem("cc.guide"))).toBe("done");
});

test("a run is normal or hard, as chosen before it, and stays so", async ({ page }) => {
  await open(page);
  const difficulty = async (): Promise<unknown> => (await saved(page))?.world.body.world.difficulty;
  const start = page.locator("#phone-start");
  await tapIn(page, "#title", "New run");
  await expect(start.locator("input[name=hard]:checked")).toHaveValue("0");
  await page.screenshot({ path: test.info().outputPath("new-run.png") });
  await tapIn(page, "#phone-start", "Back");
  await begin(page, "Ranger");
  await expect.poll(difficulty).toBe("relaxed");
  await page.locator("#help-hint").tap();
  await tapIn(page, "#help", "Save and leave");

  await tapIn(page, "#title", "New run");
  await tapIn(page, "#title", "Replace it");
  await expect(start).toBeVisible();
  await expect(start).not.toHaveAttribute("data-fresh");
  await start.locator(".hard label", { hasText: "Hard" }).tap();
  await expect(start.locator("input[name=hard]:checked")).toHaveValue("1");
  await page.screenshot({ path: test.info().outputPath("new-run-hard.png") });
  await start.getByRole("button", { name: "Start" }).tap();
  await expect.poll(difficulty).toBe("normal");
  await page.reload();
  await goOn(page);
  expect(page.url()).toContain("hard=1");
  expect(await difficulty()).toBe("normal");
});

test("a new run has no choice of the floor, and leads back to the title", async ({ page }) => {
  await open(page);
  // Not by the address either.
  await page.goto(`${APP}/?floor=7`);
  await tapIn(page, "#title", "New run");
  const start = page.locator("#phone-start");
  await expect(start.locator("input[name=class]")).toHaveCount(5);
  await expect(start.locator("input[name=healers]")).toHaveCount(5);
  await expect(start.locator("input[name=floor]")).toHaveCount(0);
  // Each card has a painting of its own, which is there.
  const paintings = await start.locator(".class label").evaluateAll((labels) =>
    Promise.all(
      labels.map(async (label) => {
        const { backgroundImage } = getComputedStyle(label, "::before");
        const url = /url\("([^"]+)"\)/.exec(backgroundImage)?.[1] ?? "";
        const image = new Image();
        image.src = url;
        await image.decode();
        return [url, image.naturalWidth] as const;
      }),
    ),
  );
  expect(new Set(paintings.map(([url]) => url)).size).toBe(5);
  for (const [, width] of paintings) expect(width).toBeGreaterThan(400);
  await tapIn(page, "#phone-start", "Back");
  await expect(page.locator("#title")).toBeVisible();
  await begin(page, "Warrior");
  await expect(page.locator("#loading")).toBeHidden();
  await expect(page.locator("#place b")).toContainText("The Crypt, floor 1");
});

test("settings, how to play and licences are there before a game", async ({ page }) => {
  const { lacking, errors } = await open(page);
  // The game's own button is under the title, where nobody sees it: it is not read out either.
  await expect(page.locator("#title")).toBeVisible();
  await expect(page.getByRole("button")).toHaveText(["New run", "Settings", "How to play"]);
  await tapIn(page, "#title", "How to play");
  await expect(page.locator("#leaf h1")).toHaveText("How to play");
  await expect(page.locator("#leaf .flashes")).toContainText("photosensitive epilepsy");
  await tapIn(page, "#leaf", "Back");
  await tapIn(page, "#title", "Settings");
  await tapIn(page, "#leaf", "Privacy and contact");
  // Whoever hears the screen is led to it, and there are the ways out of the app.
  await expect(page.getByRole("region", { name: "Privacy and contact" })).toBeVisible();
  await expect(page.locator("#leaf h1")).toBeFocused();
  await expect(page.locator("#leaf")).toContainText("This app collects no data about you.");
  await expect(page.locator("#leaf a")).toHaveCount(3);
  const mail = page.getByRole("link", { name: "info@wickwardens.com" });
  await expect(mail).toHaveAttribute("href", "mailto:info@wickwardens.com");
  // With a finger and, as a controller does it, without one. An empty answer leaves the app where it is.
  const imprint = "https://derschweigert.de/impressum";
  await page.route(imprint, (route) => route.fulfill({ status: 204 }));
  const link = page.getByRole("link", { name: "Imprint and contact" });
  await Promise.all([page.waitForRequest(imprint), link.tap()]);
  await Promise.all([
    page.waitForRequest(imprint),
    link.evaluate((to) => (to as HTMLElement).click()),
  ]);
  // Each screen begins at its top, also after one that was scrolled.
  const scrolled = (to?: number): Promise<number> =>
    page.locator("#leaf .body").evaluate((body, to) => {
      if (to !== undefined) body.scrollTop = to;
      return body.scrollTop;
    }, to);
  expect(await scrolled(100)).toBe(100);
  await tapIn(page, "#leaf", "Back");
  expect(await scrolled()).toBe(0);
  await tapIn(page, "#leaf", "Size of the buttons: usual");
  await tapIn(page, "#leaf", "Text: usual");
  await tapIn(page, "#leaf", "Licences");
  const parts = page.locator("#leaf details");
  expect(await parts.count()).toBeGreaterThan(5);
  for (const part of await parts.all()) {
    await part.locator("summary").tap();
    await expect(part.locator("pre")).toContainText(/licen[cs]e|copyright|permission/i);
  }
  await tapIn(page, "#leaf", "Back");
  await expect(page.locator("#leaf h1")).toHaveText("Settings");
  await tapIn(page, "#leaf", "Back");
  await expect(page.locator("#title")).toBeVisible();
  // Kept on the device, and there at once the next time.
  await page.reload();
  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-size", "large");
  await expect(html).toHaveAttribute("data-text", "larger");
  await tapIn(page, "#title", "Settings");
  await tapIn(page, "#leaf", "Size of the buttons: large");
  await expect(html).toHaveAttribute("data-size", "small");
  expect(lacking).toEqual([]);
  expect(errors).toEqual([]);
});

/** A hero who has just been down to here, with the stairs behind and nobody about. */
function standing(level: number): World {
  const world = createWorld(11, generateFloor(11, level));
  addHero(world, 0, HeroClass.Warrior);
  catchUp(world, world.heroes[0]!);
  Object.assign(world, { spawnPacks: true, bossesBeaten: 9 });
  world.packsSpawned.fill(true);
  return world;
}
/** Beside the stairs down from the last free floor. */
function atTheStairs(): World {
  const world = standing(FREE_FLOORS);
  Object.assign(world.heroes[0]!, { x: world.room.exit!.x, y: world.room.exit!.y });
  step(world, new Map());
  return world;
}
const floorOf = (run: Saved | null): unknown => (run?.world.body.floor as { level: number }).level;
/** Nothing of the game goes on: each save is of the same moment. */
async function standsStill(page: Page): Promise<void> {
  await leave(page);
  const at = tickOf(await saved(page));
  await page.waitForTimeout(700);
  await leave(page);
  expect(tickOf(await saved(page))).toBe(at);
}
const NEXT = new RegExp(`floor ${FREE_FLOORS + 1}(?!\\d)`);

/** Down the stairs of the last free floor, up to where it is asked for the purchase. */
async function toTheGate(
  page: Page,
  shop: Shop = FOR_SALE,
): Promise<{ lacking: string[]; errors: string[] }> {
  const wrong = await openWith(
    page,
    JSON.stringify({ floor: 1, world: packWorld(atTheStairs()) }),
    shop,
  );
  await goOn(page);
  await expect(page.locator("#unlock")).toBeHidden();
  await tapIn(page, "#help", "Go on");
  await page.locator("#use").tap();
  await expect(page.locator("#unlock")).toBeVisible();
  return wrong;
}

test("below the free floors the run waits for the purchase, and goes on where it was", async ({
  page,
}) => {
  const { lacking, errors } = await toTheGate(page);
  const gate = page.locator("#unlock");
  await expect(gate).toContainText(`Floors ${FREE_FLOORS + 1} to 10`);
  await expect(gate.locator(".main")).toHaveText("Buy for 4,99 €");
  await expect(gate.locator(".said")).toBeHidden();
  await page.screenshot({ path: test.info().outputPath("gate.png") });
  await standsStill(page);
  expect(floorOf(await saved(page))).toBe(FREE_FLOORS);
  await tapIn(page, "#unlock", "Buy for 4,99 €");
  await expect(gate).toBeHidden();
  // The game was left meanwhile, by the test as by Apple's sheet: it waits behind the pause.
  await tapIn(page, "#help", "Go on");
  await expect(page.locator("#camp")).toBeVisible();
  await expect.poll(async () => floorOf(await saved(page))).toBe(FREE_FLOORS + 1);

  // For good: also after the app was closed, without a word with the store.
  await page.reload();
  await expect(page.locator("#title")).toContainText(NEXT);
  await goOn(page);
  await expect(gate).toBeHidden();
  expect(lacking).toEqual([]);
  expect(errors).toEqual([]);
});

test("whoever does not buy keeps the run, and no way leads round it", async ({ page }) => {
  await toTheGate(page, { ...FOR_SALE, buy: "cancelled" });
  const gate = page.locator("#unlock");
  await tapIn(page, "#unlock", "Buy for 4,99 €");
  await expect(gate.locator(".main")).toBeEnabled();
  await expect(gate.locator(".said")).toBeHidden();
  await expect(gate).toBeVisible();
  await tapIn(page, "#unlock", "Back to the start");
  await expect(page.locator("#title")).toBeVisible();
  // The run is there, and stands at the same place.
  expect(floorOf(await saved(page))).toBe(FREE_FLOORS);
  await tapIn(page, "#title", /^Continue/);
  await expect(page.locator("#loading")).toBeHidden();
  await expect(gate).toBeVisible();
  await standsStill(page);
  expect(floorOf(await saved(page))).toBe(FREE_FLOORS);
});

test("a saved run further down goes on only once it is bought", async ({ page }) => {
  const run = { floor: 1, world: packWorld(standing(FREE_FLOORS + 1)) };
  await openWith(page, JSON.stringify(run), FOR_SALE);
  await tapIn(page, "#title", /^Continue/);
  await expect(page.locator("#loading")).toBeHidden();
  await expect(page.locator("#unlock")).toBeVisible();
  await standsStill(page);
  expect(tickOf(await saved(page))).toBe(tickOf(run));
  await tapIn(page, "#unlock", "Buy for 4,99 €");
  await tapIn(page, "#help", "Go on");
  await expect(page.locator("#place b")).toContainText(NEXT);
  await hearsTheFinger(page);
});

test("a run that began further down does not begin there again unbought", async ({ page }) => {
  // Lost on a free floor, half a second before the end; begun below them.
  const world = surrounded(1, HeroClass.Ranger);
  const moments: PackedWorld[] = [];
  while (world.result === RunResult.None) {
    moments.push(packWorld(world));
    if (moments.length > 30) moments.shift();
    step(world, new Map());
  }
  const run = { floor: FREE_FLOORS + 1, world: moments[0] };
  await openWith(page, JSON.stringify(run), FOR_SALE);
  await goOn(page);
  await tapIn(page, "#help", "Go on");
  await tapIn(page, "#summary", "Play again");
  await expect(page.locator("#unlock")).toBeVisible();
  await standsStill(page);
});

test("the store waits, fails, is not there or has nothing: said in words, and all is kept", async ({
  page,
}) => {
  const { errors } = await toTheGate(page, { ...FOR_SALE, price: "unreachable" });
  const gate = page.locator("#unlock");
  const set = (now: Partial<Shop>): Promise<unknown> =>
    page.evaluate((to) => Object.assign((window as never as ShopWindow).shop.now, to), now);
  await expect(gate).toContainText("The App Store does not answer");
  await set({ price: "missing" });
  await tapIn(page, "#unlock", "Try again");
  await expect(gate).toContainText("does not have this for sale");
  await set({ price: "4,99 €", buy: "fails" });
  await tapIn(page, "#unlock", "Try again");
  await tapIn(page, "#unlock", "Buy for 4,99 €");
  await expect(gate).toContainText("did not go through");
  await tapIn(page, "#unlock", "Restore purchase");
  await expect(gate).toContainText("found no purchase");
  await set({ buy: "pending" });
  await tapIn(page, "#unlock", "Buy for 4,99 €");
  await expect(gate).toContainText("Waiting for approval");
  await page.screenshot({ path: test.info().outputPath("waiting.png") });
  // Approved by a parent: nobody taps anything.
  await page.evaluate(() => (window as never as ShopWindow).shop.tell(true));
  await expect(gate).toBeHidden();
  await expect(page.locator("#camp")).toBeVisible();
  // And refunded: shut again at once.
  await page.evaluate(() => (window as never as ShopWindow).shop.tell(false));
  await expect(gate).toBeVisible();
  await standsStill(page);
  await set({ restore: true });
  await tapIn(page, "#unlock", "Restore purchase");
  await expect(gate).toBeHidden();
  expect(errors).toEqual([]);
});

test("the settings have the purchase and Restore purchase", async ({ page }) => {
  const { errors } = await open(page, FOR_SALE);
  await tapIn(page, "#title", "Settings");
  const leaf = page.locator("#leaf");
  await tapIn(page, "#leaf", "Restore purchase");
  await expect(leaf).toContainText("Apple found no purchase to restore");
  await page.screenshot({ path: test.info().outputPath("settings.png") });
  await tapIn(page, "#leaf", "Unlock the full game");
  await expect(page.locator("#unlock")).not.toContainText("Your run");
  await tapIn(page, "#unlock", "Back");
  await expect(leaf.locator("h1")).toHaveText("Settings");
  await page.evaluate(() => ((window as never as ShopWindow).shop.now.restore = true));
  await tapIn(page, "#leaf", "Restore purchase");
  await expect(leaf).toContainText("Unlocked for good");
  await expect(leaf.getByRole("button", { name: /purchase|Unlock/ })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("the purchase fits on small and large screens, also with larger text", async ({ page }) => {
  await open(page, { ...FOR_SALE, buy: "pending" });
  await page.evaluate(() => (document.documentElement.dataset.text = "larger"));
  await tapIn(page, "#title", "Settings");
  await tapIn(page, "#leaf", "Unlock the full game");
  await tapIn(page, "#unlock", "Buy for 4,99 €");
  await expect(page.locator("#unlock")).toContainText("Waiting for approval");
  for (const [width, height] of [
    [667, 375],
    [844, 390],
    [956, 440],
    [1180, 820],
  ] as const) {
    await page.setViewportSize({ width, height });
    for (const part of await page.locator("#unlock :is(h1, p, button)").all()) {
      const box = (await part.boundingBox())!;
      expect(box.x, `${width}`).toBeGreaterThanOrEqual(0);
      expect(box.y, `${width}`).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height, `${width}`).toBeLessThanOrEqual(height);
    }
  }
});

/** A run on floor 2, by the floorkeeper, with 95 gold. */
function atKeepers(): string {
  const world = createWorld(11, generateFloor(11, 2));
  addHero(world, 0, HeroClass.Warrior);
  catchUp(world, world.heroes[0]!);
  const { x, y } = keeperSpot(world.room)!;
  Object.assign(world.heroes[0]!, { x: x + 30, y: y + 20, health: 5000 });
  Object.assign(world, { gold: 95, spawnPacks: true });
  return JSON.stringify({ floor: 1, world: packWorld(world) });
}

test("the floorkeeper sells his maps, and the saved run keeps it", async ({ page }) => {
  const { lacking, errors } = await openWith(page, atKeepers());
  await goOn(page);
  await tapIn(page, "#help", "Go on");
  await expect(page.locator("#keeper")).toContainText("It costs 10 gold.");
  await expect(page.locator("#use")).toHaveText("Buy the map");
  await page.waitForTimeout(1200);
  await page.locator("#use").tap();
  await expect(page.locator("#keeper")).toContainText("It is all on your map.");
  // The next floor's has a button of its own in his panel until this floor's is bought.
  await expect(page.locator("#use")).toHaveText("Buy the next map");
  await page.waitForTimeout(1200);
  await page.locator("#use").tap();
  await expect(page.locator("#keeper")).toContainText("You have my map of the next floor.");
  await page.screenshot({ path: test.info().outputPath("bought.png") });
  await leave(page);
  const { gold, floorMaps } = (await saved(page))!.world.body.world as Record<string, unknown>;
  expect([gold, floorMaps]).toEqual([76, (1 << 2) | (1 << 3)]);
  expect(lacking).toEqual([]);
  expect(errors).toEqual([]);
});

test("the floorkeeper has no map of a floor that is not bought yet", async ({ page }) => {
  await openWith(page, atKeepers(), FOR_SALE);
  await goOn(page);
  await tapIn(page, "#help", "Go on");
  const panel = page.locator("#keeper");
  await expect(panel).toContainText("It costs 10 gold.");
  await expect(panel).not.toContainText("next");
  await page.waitForTimeout(1200);
  await page.locator("#use").tap();
  await expect(panel).toContainText("It is all on your map.");
  await expect(panel).not.toContainText("next");
  await expect(page.locator("#use")).toBeHidden();
  await page.screenshot({ path: test.info().outputPath("free.png") });
});

test("the map opens in large, and the game waits meanwhile", async ({ page }) => {
  const world = surrounded(4, HeroClass.Warrior);
  Object.assign(world, { enemies: [], spawnPacks: false });
  await openWith(page, JSON.stringify({ floor: 1, world: packWorld(world) }));
  await goOn(page);
  await tapIn(page, "#help", "Go on");
  await page.locator("#map-open").tap();
  await expect(page.locator("#help")).toHaveAttribute("data-page", "map");
  /** What of the map is painted: the rim, the ground that has been seen and the hero. */
  const painted = (selector: string): Promise<number> =>
    page.locator(selector).evaluate((canvas: HTMLCanvasElement) => {
      const { data } = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height);
      return data.filter((value, i) => i % 4 === 3 && value > 0).length / (data.length / 4);
    });
  await expect.poll(() => painted("#help canvas")).toBeGreaterThan(0.3);
  const map = (await page.locator("#help canvas").boundingBox())!;
  const { width, height } = page.viewportSize()!;
  expect(map.width).toBeGreaterThan(width / 2);
  expect(map.y).toBeGreaterThanOrEqual(0);
  expect(map.y + map.height).toBeLessThanOrEqual(height);
  await leave(page);
  const at = tickOf(await saved(page));
  await page.waitForTimeout(700);
  await leave(page);
  expect(tickOf(await saved(page))).toBe(at);
  // From the game straight back to it, but from the pause back to the pause.
  await tapIn(page, "#help", "Go on");
  await expect(page.locator("#help")).toBeHidden();
  await page.locator("#help-hint").tap();
  await tapIn(page, "#help", "The map in large");
  await tapIn(page, "#help", "Back");
  await expect(page.locator("#help")).toHaveAttribute("data-page", "standing");
});

/** A game controller that is there from the start. */
const plugIn = (page: Page): Promise<unknown> =>
  page.addInitScript(() => {
    const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }));
    const pad = { connected: true, mapping: "standard", buttons, axes: [0, 0, 0, 0] };
    Object.assign(window, { pad });
    navigator.getGamepads = () => [pad as unknown as Gamepad];
    window.addEventListener("load", () => window.dispatchEvent(new Event("gamepadconnected")));
  });
/**
 * Presses one of its buttons for one picture, since that is how often it is asked: on a slow machine
 * a few would be long enough for a second step.
 */
const press = (page: Page, button: keyof typeof PAD): Promise<void> =>
  page.evaluate(async (at) => {
    const { pad } = window as unknown as { pad: { buttons: { pressed: boolean }[] } };
    const picture = (): Promise<unknown> => new Promise((next) => requestAnimationFrame(next));
    pad.buttons[at]!.pressed = true;
    await picture();
    pad.buttons[at]!.pressed = false;
    await picture();
    await picture();
  }, PAD[button]);
/** The panel is there and takes a press. */
async function ready(page: Page, panel: string): Promise<void> {
  await expect(page.locator(panel)).toBeVisible();
  await expect(page.locator(panel)).not.toHaveAttribute("data-fresh");
}

test("a game controller goes through the menus and plays", async ({ page }) => {
  await plugIn(page);
  const { errors } = await open(page);
  await ready(page, "#title");
  await press(page, "down");
  await expect(page.locator("#title button:focus")).toHaveText("New run");
  await press(page, "down");
  await press(page, "a");
  await ready(page, "#leaf");
  await press(page, "b");
  await ready(page, "#title");
  await press(page, "a");
  await press(page, "a");
  await ready(page, "#phone-start");
  await press(page, "b");
  await ready(page, "#title");
  await page.locator("#title").getByRole("button", { name: "New run" }).focus();
  await press(page, "a");
  await ready(page, "#phone-start");
  await page.locator("#phone-start [type=submit]").focus();
  await press(page, "a");
  await expect(page.locator("#loading")).toBeHidden();
  await ready(page, "#prologue");
  await press(page, "b");
  await expect(page.locator("#prologue")).toBeHidden();
  await ready(page, "#welcome");
  await press(page, "a");
  await expect(page.locator("#welcome button")).toBeFocused();
  await press(page, "a");
  await expect(page.locator("#welcome")).toBeHidden();

  const dodge = page.locator("#bar .slots button").last();
  await expect(dodge).toBeVisible();
  const rested = await dodge.innerHTML();
  await press(page, "b");
  await expect.poll(() => dodge.innerHTML()).not.toBe(rested);
  await press(page, "start");
  await ready(page, "#help");
  await press(page, "b");
  await expect(page.locator("#help")).toBeHidden();
  await press(page, "select");
  await expect(page.locator("#help")).toHaveAttribute("data-page", "map");
  await ready(page, "#help");
  await press(page, "b");
  await expect(page.locator("#help")).toBeHidden();
  expect(errors).toEqual([]);
});

test("a controller takes the card that is marked, and keeps its place at the merchant", async ({
  page,
}) => {
  await plugIn(page);
  const world = surrounded(4, HeroClass.Warrior);
  Object.assign(world, { gold: 5000, enemies: [] });
  startCamp(world);
  await openWith(page, JSON.stringify({ floor: 4, world: packWorld(world) }));
  await goOn(page);
  await ready(page, "#help");
  await press(page, "start");
  await ready(page, "#camp");
  const cards = page.locator("#camp .cards button");
  await press(page, "a");
  await expect(cards.first()).toBeFocused();
  await press(page, "right");
  await expect(cards.nth(1)).toBeFocused();
  await press(page, "a");
  await expect(cards.nth(1)).toHaveAttribute("aria-pressed", "true");
  await press(page, "a");
  await ready(page, "#camp");
  await expect(page.locator("#camp .barrow")).toBeVisible();
  await leave(page);
  const { world: kept } = (await saved(page))!;
  const own = world.heroes[0]!;
  const [hero] = kept.body.world.heroes as { boons: number[] }[];
  const second = own.offer[1]!;
  expect(hero!.boons).toEqual(own.boons.map((had, i) => had + Number(i === second)));
  await ready(page, "#help");
  await press(page, "start");
  await ready(page, "#camp");

  // The second ware: bought, and the way goes on from there.
  const wares = page.locator("#camp .ware:enabled");
  await press(page, "a");
  await expect(wares.first()).toBeFocused();
  await press(page, "right");
  const ware = page.locator("#camp .ware:focus");
  const name = await ware.locator("b").innerText();
  const first = await wares.first().locator("b").innerText();
  expect(name).not.toBe(first);
  const gold = page.locator("#camp h2 span");
  const before = await gold.innerText();
  await press(page, "a");
  await expect(gold).not.toHaveText(before);
  await press(page, "right");
  await expect(ware).toBeVisible();
  expect([first, name]).not.toContain(await ware.locator("b").innerText());
});

test("B goes back a page in the pause, and Start back to the game", async ({ page }) => {
  await plugIn(page);
  await open(page);
  await begin(page, "Warrior");
  await expect(page.locator("#loading")).toBeHidden();
  await press(page, "start");
  const pause = page.locator("#help");
  for (const [name, at] of [
    ["Controls", "controls"],
    ["How to play", "how"],
  ] as const) {
    await tapIn(page, "#help", name);
    await expect(pause).toHaveAttribute("data-page", at);
    await press(page, "b");
    await expect(pause).toBeVisible();
    await expect(pause).toHaveAttribute("data-page", "standing");
  }
  await press(page, "b");
  await expect(pause).toBeHidden();
  await press(page, "start");
  await tapIn(page, "#help", "Controls");
  await press(page, "start");
  await expect(pause).toBeHidden();
});

test("a controller opens the pause and the map while the hero is down", async ({ page }) => {
  await plugIn(page);
  const world = surrounded(4, HeroClass.Warrior);
  Object.assign(world, { enemies: [], spawnPacks: false });
  // Somebody has to be on their feet, or the run is over; from far off nobody comes in time.
  addHero(world, 1, HeroClass.Ranger);
  catchUp(world, world.heroes[1]!);
  Object.assign(world.heroes[0]!, { health: 0 });
  await openWith(page, JSON.stringify({ floor: 4, world: packWorld(world) }));
  await goOn(page);
  await ready(page, "#help");
  await press(page, "b");
  const pause = page.locator("#help");
  await expect(pause).toBeHidden();
  const down = page.locator("body.no-thumbs");
  await expect(down).toHaveCount(1);
  await press(page, "start");
  await expect(pause).toHaveAttribute("data-page", "standing");
  await expect(pause).toBeVisible();
  await ready(page, "#help");
  await press(page, "b");
  await expect(pause).toBeHidden();
  await expect(down).toHaveCount(1);
  await press(page, "select");
  await expect(pause).toBeVisible();
  await expect(pause).toHaveAttribute("data-page", "map");
});

/** Width, height, what the notch takes at each side, and the line at the lower edge. */
type Size = readonly [number, number, number, number];
const SIZES: readonly Size[] = [
  // The smallest iPhone with iOS 16, once with everything enlarged in its settings; the largest one.
  ...([
    [568, 320, 0, 0],
    [667, 375, 0, 0],
    [956, 440, 62, 21],
  ] as const),
  // iPad mini and the largest iPad.
  ...([
    [1133, 744, 0, 20],
    [1376, 1032, 0, 20],
  ] as const),
  // Windows: two thirds of an iPad, nearly square, just below what counts as a tablet, small, low.
  ...([
    [910, 880, 0, 20],
    [700, 640, 0, 0],
    [610, 602, 0, 0],
    [760, 590, 0, 0],
  ] as const),
  ...([
    [600, 500, 0, 0],
    [780, 700, 0, 0],
    [1376, 420, 0, 0],
  ] as const),
];

/** iPadOS gives the window another size, in one step. */
async function resize(page: Page, [width, height, side, bottom]: Size): Promise<void> {
  const cdp = await page.context().newCDPSession(page);
  const insets = { left: side, right: side, bottom, top: 0 };
  await cdp.send("Emulation.setSafeAreaInsetsOverride" as never, { insets } as never);
  await page.setViewportSize({ width, height });
  await cdp.detach();
  await page.evaluate(
    () => new Promise((then) => requestAnimationFrame(() => setTimeout(then, 50))),
  );
}

/**
 * What is wrong with a panel at this size: words or buttons that stick out, are cut off, lie over each
 * other, or take no finger. What scrolls may be further down.
 */
const wrongIn = (page: Page, panel: string, side: number): Promise<string[]> =>
  page.evaluate(
    ([selector, notch]) => {
      const wrong: string[] = [];
      const { innerWidth, innerHeight } = window;
      const root = document.querySelector(selector)!;
      const seen = (e: Element): boolean =>
        e.checkVisibility({ checkVisibilityCSS: true }) && e.getBoundingClientRect().width > 2;
      const controls = [...root.querySelectorAll("button, label, summary, a")].filter(seen);
      const parts = controls.map((of) => ({ of, control: true, box: of.getBoundingClientRect() }));
      const texts = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      while (texts.nextNode()) {
        const of = texts.currentNode.parentElement!;
        if (!texts.currentNode.textContent!.trim() || !seen(of) || of.closest("legend")) continue;
        if (of.closest("button, label, summary, a")) continue;
        const range = document.createRange();
        range.selectNodeContents(texts.currentNode);
        parts.push({ of, control: false, box: range.getBoundingClientRect() });
      }
      const name = (e: Element): string =>
        (e.textContent ?? "").trim().slice(0, 30) || e.id || e.className;
      const scroller = (e: Element): Element | undefined => {
        for (let up: Element | null = e; up; up = up.parentElement)
          if (
            /auto|scroll/.test(getComputedStyle(up).overflowY) &&
            up.scrollHeight > up.clientHeight + 1
          )
            return up;
        return undefined;
      };
      const stuck = (e: Element): boolean => !!e.closest(".foot, .ways");
      parts.forEach(({ of, control, box }, i) => {
        if (box.left < notch || box.right > innerWidth - notch) wrong.push(`${name(of)}: too wide`);
        if (!scroller(of) && (box.top < 0 || box.bottom > innerHeight))
          wrong.push(`${name(of)}: too high`);
        if (
          control &&
          (of.scrollWidth > of.clientWidth + 1 || of.scrollHeight > of.clientHeight + 1)
        )
          wrong.push(`${name(of)}: more words than room`);
        for (const other of parts.slice(i + 1)) {
          if (stuck(of) !== stuck(other.of)) continue;
          const [a, b] = [box, other.box];
          const across = Math.min(a.right, b.right) - Math.max(a.left, b.left);
          const down = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
          if (across > 1 && down > 3)
            wrong.push(`${name(of)} and ${name(other.of)}: one over the other`);
        }
      });
      for (const control of controls) {
        if ((control as HTMLButtonElement).disabled) continue;
        control.scrollIntoView({ block: "center" });
        const { x, y, width, height } = control.getBoundingClientRect();
        const hit = document.elementFromPoint(x + width / 2, y + height / 2);
        if (!hit || !control.contains(hit)) wrong.push(`${name(control)}: takes no finger`);
      }
      for (const e of root.querySelectorAll("*")) e.scrollTop = 0;
      root.scrollTop = 0;
      return wrong;
    },
    [panel, side] as const,
  );

/** The panel at these sizes, also with larger text, and then as it was. */
async function fits(page: Page, panel: string, what: string, sizes = SIZES): Promise<void> {
  const { width, height } = page.viewportSize()!;
  const wrong: string[] = [];
  for (const text of sizes === SIZES ? ["usual", "larger"] : ["larger"]) {
    await page.evaluate((to) => (document.documentElement.dataset.text = to), text);
    for (const size of sizes) {
      await resize(page, size);
      for (const found of await wrongIn(page, panel, size[2]))
        wrong.push(`${size[0]} by ${size[1]}, ${text} text: ${found}`);
    }
  }
  await page.evaluate(() => (document.documentElement.dataset.text = "usual"));
  await resize(page, [width, height, 0, 0]);
  expect(wrong, what).toEqual([]);
}
/** Where something was wrong once, and the ends of the range: the game behind a panel is slow to draw. */
const FEW = SIZES.filter(([width]) => [568, 667, 956, 1376, 610, 780].includes(width));

test("every screen before a game is whole at every size of the window", async ({ page }) => {
  test.setTimeout(8 * 60_000);
  await open(page, FOR_SALE);
  await fits(page, "#title", "title");
  await tapIn(page, "#title", "Settings");
  await fits(page, "#leaf", "settings");
  await tapIn(page, "#leaf", "Unlock the full game");
  await fits(page, "#unlock", "purchase");
  await tapIn(page, "#unlock", "Back");
  await tapIn(page, "#leaf", "Privacy and contact");
  await fits(page, "#leaf", "privacy");
  await tapIn(page, "#leaf", "Back");
  await tapIn(page, "#leaf", "Licences");
  await fits(page, "#leaf", "licences");
  await tapIn(page, "#leaf", "Back");
  await tapIn(page, "#leaf", "Back");
  await tapIn(page, "#title", "How to play");
  await fits(page, "#leaf", "how to play");
  await tapIn(page, "#leaf", "Back");
  await tapIn(page, "#title", "New run");
  await fits(page, "#phone-start", "new run");
});

/** A Cleric with four healers, all of them hurt, so that whatever can be on the screen is. */
function company(level: number): World {
  const world = standing(level);
  Object.assign(world.heroes[0]!, { heroClass: HeroClass.Cleric });
  for (const slot of [1, 2, 3, 4]) {
    addHero(world, slot, HeroClass.Cleric);
    catchUp(world, world.heroes[slot]!);
  }
  for (const hero of world.heroes) if (hero) hero.health = 5;
  return Object.assign(world, { gold: 5000 });
}

test("the title with a run and the pause are whole at every size", async ({ page }) => {
  test.setTimeout(8 * 60_000);
  await openWith(page, JSON.stringify({ floor: 1, world: packWorld(company(9)) }));
  await fits(page, "#title", "title with a run");
  await tapIn(page, "#title", "New run");
  await fits(page, "#title", "title that asks");
  await tapIn(page, "#title", "Keep it");
  await goOn(page);
  await fits(page, "#help", "pause", FEW);
  for (const tab of ["Controls", "Sound and picture", "How to play"]) {
    await tapIn(page, "#help", tab);
    await fits(page, "#help", tab, FEW);
  }
  await tapIn(page, "#help", "Back");
  await tapIn(page, "#help", "The map in large");
  await fits(page, "#help", "map", FEW);
});

test("the camp and the end of a run are whole at every size", async ({ page }) => {
  test.setTimeout(8 * 60_000);
  const world = company(4);
  startCamp(world);
  await openWith(page, JSON.stringify({ floor: 4, world: packWorld(world) }));
  await goOn(page);
  await tapIn(page, "#help", "Go on");
  await ready(page, "#camp");
  // Neither the words nor a card lies under the button of the pause.
  const beside = async (): Promise<void> => {
    await resize(page, SIZES[0]!);
    const [pause, story] = [
      (await page.locator("#help-hint").boundingBox())!,
      await page.locator("#camp .story").evaluate((e) => {
        const range = document.createRange();
        range.selectNodeContents(e);
        return range.getBoundingClientRect().right;
      }),
    ];
    expect(story).toBeLessThanOrEqual(pause.x);
  };
  await beside();
  await fits(page, "#camp", "cards", FEW);
  const cards = page.locator("#camp .cards button");
  await cards.nth(1).tap();
  await cards.nth(1).tap();
  await expect(page.locator("#camp .barrow")).toBeVisible();
  await ready(page, "#camp");
  await fits(page, "#camp", "merchant", FEW);
  await page.locator("#camp .ware", { hasText: "Polish" }).tap();
  await fits(page, "#camp", "for whom", FEW);
  // "Done" is seen without scrolling on the smallest of them.
  await resize(page, SIZES[0]!);
  await expect(page.locator("#camp .done")).toBeInViewport({ ratio: 1 });

  const last = surrounded(4, HeroClass.Ranger);
  const moments: PackedWorld[] = [];
  while (last.result === RunResult.None) {
    moments.push(packWorld(last));
    if (moments.length > 30) moments.shift();
    step(last, new Map());
  }
  const run = JSON.stringify({ floor: 4, world: moments[0] });
  // The run of the camp is saved as the page goes: the other one comes after that.
  await page.addInitScript(([key, value]) => localStorage.setItem(key!, value!), [STORE, run]);
  await page.reload();
  await goOn(page);
  await tapIn(page, "#help", "Go on");
  await ready(page, "#summary");
  await fits(page, "#summary", "end", FEW);
});

/** Whatever may be on the screen while one plays. */
const PLAYED = [
  ...["#bar .health", "#bar .resource", "#faces", "#place", "#help-hint", "#map-open", "#stick"],
  ...["#attack", "#use", "#plight", "#practice", "#boss"],
  ...[1, 2, 3, 4, 5, 6, 7].map((nth) => `#bar .slots button:nth-child(${nth})`),
];
/** What of it is off the screen, or over something else; the game not all over the window. */
const crowded = (page: Page, side: number): Promise<string[]> =>
  page.evaluate(
    ([all, notch]) => {
      const { innerWidth, innerHeight } = window;
      const wrong: string[] = [];
      const canvas = document.querySelector("canvas")!.getBoundingClientRect();
      if (innerWidth - canvas.width > 4 || innerHeight - canvas.height > 4)
        wrong.push(`the game has ${canvas.width} by ${canvas.height}`);
      // With words of the usual length, at once: neither is there without a fiend about.
      const [plight, boss] = ["#plight", "#boss"].map((id) => document.querySelector(id)!);
      const before = [plight!, boss!].map((e) => e.innerHTML);
      plight!.querySelector("b")!.textContent = "Snuffed out: your light is gone";
      plight!.querySelector("div")!.textContent = "Stand beside a friend whose light still burns";
      boss!.querySelector("b")!.textContent = "The Lantern King x3.25";
      boss!.querySelector("p")!.textContent =
        "Watch the plates light up, then step on them in the same order";
      // The first minute with its longest words, and both of its buttons.
      const practice = document.querySelector("#practice")!;
      const card = [practice.querySelector("p")!, practice.querySelector("small")!] as const;
      const said = card.map((e) => e.textContent);
      const away = practice.hasAttribute("hidden");
      const next = practice.querySelector(".next")!.hasAttribute("hidden");
      card[0].textContent =
        "Tap the glowing window: you shout, and fiends near you come for you instead of your friends.";
      card[1].textContent = "Held, it shows its reach. Slide to aim, let go to use it.";
      practice.querySelector(".next")!.toggleAttribute("hidden", false);
      const boxes: { name: string; box: DOMRect }[] = [];
      for (const shown of [plight!, practice, boss!]) {
        shown.toggleAttribute("hidden", false);
        // The words about the floor make way for the boss.
        // The card of the first minute and what is wrong are never there together.
        const other = shown === practice ? "#plight" : "#practice";
        practice.toggleAttribute("hidden", shown !== practice);
        const there = all.filter((one) => one !== "#boss" && one !== other);
        for (const name of shown === boss ? ["#boss"] : there) {
          const e = document.querySelector(name)!;
          if (e.checkVisibility({ checkVisibilityCSS: true }))
            boxes.push({ name, box: e.getBoundingClientRect() });
          else wrong.push(`${name} is not there`);
        }
        shown.toggleAttribute("hidden", true);
      }
      card.forEach((e, i) => (e.textContent = said[i]!));
      practice.toggleAttribute("hidden", away);
      practice.querySelector(".next")!.toggleAttribute("hidden", next);
      // All four at once: a row of small faces in place of the name and the bar.
      boss!.classList.add("several");
      boss!
        .querySelector("p")!
        .insertAdjacentHTML(
          "beforebegin",
          `<ul>${"<li><img alt=''><span>Hoarfrost Hog</span><s><i></i></s></li>".repeat(4)}</ul>`,
        );
      boss!.toggleAttribute("hidden", false);
      const row = boss!.getBoundingClientRect();
      boxes.push({ name: "#boss", box: row });
      for (const face of boss!.querySelectorAll("li")) {
        const { left, right, width } = face.getBoundingClientRect();
        if (left < row.left || right > row.right || width < 20)
          wrong.push("a boss's face sticks out");
      }
      boss!.toggleAttribute("hidden", true);
      boss!.classList.remove("several");
      [plight!, boss!].forEach((e, i) => (e.innerHTML = before[i]!));
      boxes.forEach(({ name, box }, i) => {
        const inside =
          box.left >= notch &&
          box.right <= innerWidth - notch &&
          box.top >= 0 &&
          box.bottom <= innerHeight;
        if (!inside) wrong.push(`${name} sticks out`);
        for (const other of boxes.slice(i + 1)) {
          if (name === other.name) continue;
          if ([name, other.name].sort().join() === "#plight,#practice") continue;
          if (
            [name, other.name].includes("#boss") &&
            [name, other.name].some((one) => /place|plight|practice/.test(one))
          )
            continue;
          const [a, b] = [box, other.box];
          const gap = Math.max(b.x - a.right, a.x - b.right, b.y - a.bottom, a.y - b.bottom);
          // Round ones and arched ones: their corners are empty.
          const round = [name, other.name].every((one) => /attack|slots/.test(one));
          if (gap < (round ? -16 : 0)) wrong.push(`${name} and ${other.name}: ${Math.round(gap)}`);
        }
      });
      return wrong;
    },
    [PLAYED, side] as const,
  );

test("no control is over another at any size of the window", async ({ page }) => {
  test.setTimeout(8 * 60_000);
  const world = company(4);
  const { x, y } = world.room.exit!;
  Object.assign(world.heroes[0]!, { x: x + 5, y: y + 5 });
  await openWith(page, JSON.stringify({ floor: 1, world: packWorld(world) }));
  await goOn(page);
  await tapIn(page, "#help", "Go on");
  await expect(page.locator("#use")).toBeVisible();
  const wrong: string[] = [];
  for (const wish of [
    { left: false, size: "usual", place: "in-the-corners", text: "usual" },
    { left: true, size: "large", place: "higher-up", text: "larger" },
    { left: false, size: "large", place: "further-in", text: "usual" },
    { left: true, size: "small", place: "further-in", text: "usual" },
  ]) {
    await page.evaluate(({ left, ...rest }) => {
      document.body.classList.toggle("left-handed", left);
      Object.assign(document.documentElement.dataset, rest);
    }, wish);
    for (const size of SIZES) {
      await resize(page, size);
      for (const found of await crowded(page, size[2]))
        wrong.push(`${size[0]} by ${size[1]}, ${Object.values(wish).join(", ")}: ${found}`);
    }
  }
  expect(wrong).toEqual([]);
});

/** Where the small map is painted, which the game does and not the page: all that is golden there. */
async function paintedMap(page: Page): Promise<{ left: number; right: number; bottom: number }> {
  const cover = (opacity: string): Promise<void> =>
    page.evaluate((to) => {
      for (const e of document.querySelectorAll<HTMLElement>("body > :not(#game), #bar *"))
        e.style.setProperty("opacity", to, "important");
    }, opacity);
  await cover("0");
  const picture = (await page.screenshot({ scale: "css" })).toString("base64");
  await cover("");
  return page.evaluate(async (data) => {
    const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
    const image = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
    const canvas = new OffscreenCanvas(image.width, image.height);
    const c = canvas.getContext("2d")!;
    c.drawImage(image, 0, 0);
    // The part of the room behind it is empty, see the test.
    const from = Math.round(image.width * 0.55);
    const high = Math.round(image.height * 0.3);
    const { data: colours } = c.getImageData(from, 0, image.width - from, high);
    const [xs, ys]: [number[], number[]] = [[], []];
    for (let i = 0; i < colours.length; i += 4) {
      if (colours[i]! - colours[i + 2]! < 40) continue;
      xs.push(from + ((i / 4) % (image.width - from)));
      ys.push(Math.floor(i / 4 / (image.width - from)));
    }
    return { left: Math.min(...xs), right: Math.max(...xs), bottom: Math.max(...ys) };
  }, picture);
}

test("a window that gets another size during a run is filled again, and the map moves along", async ({
  page,
}) => {
  test.setTimeout(6 * 60_000);
  const world = company(4);
  // In the corner of the floor at the right, so that there is nothing behind the map.
  Object.assign(world.heroes[0]!, { x: 3830, y: 30 });
  await page.setViewportSize({ width: 1376, height: 1032 });
  await openWith(page, JSON.stringify({ floor: 1, world: packWorld(world) }));
  await goOn(page);
  await tapIn(page, "#help", "Go on");
  await expect(page.locator("#map-open")).toBeVisible();
  const mapInPlace = async (what: string): Promise<void> => {
    // The next picture has it.
    await expect(async () => {
      const [painted, box] = [
        await paintedMap(page),
        (await page.locator("#map-open").boundingBox())!,
      ];
      expect(Math.abs(painted.left - box.x), `${what}: left`).toBeLessThan(6);
      // The dot of the hero is at the very edge.
      expect(Math.abs(painted.right - box.x - box.width), `${what}: right`).toBeLessThan(16);
      expect(painted.bottom, `${what}: bottom`).toBeLessThan(box.y + box.height + 8);
    }).toPass({ timeout: 20_000 });
  };
  await mapInPlace("at first");
  const note = page.locator("#turn");
  for (const size of [
    [700, 640, 0, 0],
    [1376, 420, 0, 0],
    [667, 375, 0, 0],
    // A window on a screen beside the iPad.
    [2560, 1440, 0, 0],
    [1133, 744, 0, 20],
  ] as const) {
    await resize(page, size);
    await expect(note).toBeHidden();
    await mapInPlace(size.slice(0, 2).join(" by "));
    expect(
      await crowded(page, size[2]).then((all) => all.filter((one) => /the game/.test(one))),
    ).toEqual([]);
  }

  // Half of an iPad, and a very small window: the game says what to do, and waits.
  for (const size of [
    [683, 1032, 0, 20],
    [500, 300, 0, 0],
  ] as const) {
    await resize(page, size);
    await expect(note).toBeVisible();
    await expect(note).toContainText("make the window larger");
    const at = await tick(page);
    await page.waitForTimeout(700);
    expect(await tick(page)).toBe(at);
  }
  await resize(page, [1133, 744, 0, 20]);
  await expect(note).toBeHidden();
  const from = await tick(page);
  await expect.poll(() => tick(page)).toBeGreaterThan(from);
});

/**
 * The King has just fallen: the run as the app keeps it while it asks. It goes on with the question, not
 * behind a pause.
 */
function kingBeaten(): World {
  const world = createWorld(11, generateFloor(11, FINAL_FLOOR));
  addHero(world, 0, HeroClass.Warrior);
  catchUp(world, world.heroes[0]!);
  return Object.assign(world, {
    ...{ result: RunResult.Won, bossesBeaten: 4, deepest: FINAL_FLOOR, spawnPacks: true },
  });
}
/** SHOTS names a folder for the pictures. */
const shot = (page: Page, name: string): Promise<unknown> =>
  page.screenshot({
    path: process.env.SHOTS
      ? join(process.env.SHOTS, `${name}.png`)
      : test.info().outputPath(`${name}.png`),
  });

test("after the King one goes down to all four, and may try that again", async ({ page }) => {
  const world = kingBeaten();
  const { lacking, errors } = await openWith(
    page,
    JSON.stringify({ floor: 1, world: packWorld(world) }),
  );
  await tapIn(page, "#title", /^Continue/);
  const summary = page.locator("#summary");
  await expect(summary).toContainText("One more shift?");
  await expect(summary).not.toContainText("session");
  await expect(summary.getByRole("button")).toHaveText(["Go down", "End here"]);
  await shot(page, "8-app-offer");
  await tapIn(page, "#summary", "Go down");
  await expect(summary).toBeHidden();
  await expect(page.locator("#place b")).toContainText("The Old Foundry, floor 11");
  const floorOf = (run: Saved | null): unknown => run?.world.body.world.deepest;
  await expect.poll(async () => floorOf(await saved(page))).toBe(FINAL_FLOOR + 1);

  // Later, at the end of a fight down there.
  const below = new Below();
  below.go(world);
  below.step(
    Object.assign(surrounded(CASTING_HALL - 1, HeroClass.Warrior), { travel: 1, clearedTicks: 1 }),
  );
  const lost = surrounded(CASTING_HALL, HeroClass.Warrior);
  Object.assign(lost, { bossesBeaten: 4, deepest: CASTING_HALL });
  Object.assign(lost.heroes[0]!, { health: 1, secondWindUsed: true });
  const text = JSON.stringify({ floor: 1, world: packWorld(lost), below: below.packed(world) });
  await page.goto("about:blank");
  await page.goto(`${APP}/`);
  await page.evaluate(([key, value]) => localStorage.setItem(key!, value!), [STORE, text]);
  await page.reload();
  await goOn(page);
  await tapIn(page, "#help", "Go on");
  await expect(summary.locator("h1")).toHaveText("You fell in the Casting Hall. Your win stands.");
  await expect(summary.getByRole("button")).toHaveText([
    ...["Restart from the Casting Hall", "Play again", "Back to the start"],
  ]);
  await shot(page, "9-app-fell-below");
  await tapIn(page, "#summary", "Restart from the Casting Hall");
  await expect(summary).toBeHidden();
  await expect(page.locator("#place b")).toContainText("The Casting Hall");
  expect(lacking).toEqual([]);
  expect(errors).toEqual([]);
});

test("after the King the run can end there, and then nothing of it is left", async ({ page }) => {
  await openWith(page, JSON.stringify({ floor: 1, world: packWorld(kingBeaten()) }));
  await tapIn(page, "#title", /^Continue/);
  await tapIn(page, "#summary", "End here");
  const summary = page.locator("#summary");
  await expect(summary.getByRole("button")).toHaveText(["Play again", "Back to the start"]);
  await expect(summary.locator("h1")).toHaveText("You did it: the dungeon is yours");
  await shot(page, "10-app-end-here");
  await expect.poll(() => saved(page)).toBeNull();
});

test("the hall below the King belongs to the full game", async ({ page }) => {
  await openWith(page, JSON.stringify({ floor: 1, world: packWorld(kingBeaten()) }), FOR_SALE);
  await tapIn(page, "#title", /^Continue/);
  await tapIn(page, "#summary", "Go down");
  await expect(page.locator("#unlock")).toBeVisible();
  await shot(page, "11-app-full-game");
});
