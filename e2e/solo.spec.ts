/// <reference types="node" />
/** The built app for gamers (docs/specs/solo-app.md), offline: nothing answers but its own files. */
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test, type Page } from "@playwright/test";
import { FRESH_MS } from "../apps/game/src/freshPanels";
import { PAD } from "../apps/game/src/gamepad";
import { FREE_FLOORS } from "../apps/solo/src/instead/fullGame";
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
    await expect(page.locator("#bar .slots button")).toHaveCount(5);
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

test("a new run has no choice of the floor, and leads back to the title", async ({ page }) => {
  await open(page);
  // Not by the address either.
  await page.goto(`${APP}/?floor=7`);
  await tapIn(page, "#title", "New run");
  const start = page.locator("#phone-start");
  await expect(start.locator("input[name=class]")).toHaveCount(3);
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
  expect(new Set(paintings.map(([url]) => url)).size).toBe(3);
  for (const [, width] of paintings) expect(width).toBeGreaterThan(400);
  await tapIn(page, "#phone-start", "Back");
  await expect(page.locator("#title")).toBeVisible();
  await begin(page, "Warrior");
  await expect(page.locator("#loading")).toBeHidden();
  await expect(page.locator("#place b")).toContainText("The Crypt, floor 1");
});

test("settings, how to play and licences are there before a game", async ({ page }) => {
  const { lacking, errors } = await open(page);
  await tapIn(page, "#title", "How to play");
  await expect(page.locator("#leaf h1")).toHaveText("How to play");
  await tapIn(page, "#leaf", "Back");
  await tapIn(page, "#title", "Settings");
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
