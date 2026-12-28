/// <reference types="node" />
/** The solo game on a phone held sideways (docs/specs/phone.md), played with the fingers alone. */
import { devices, expect, test, type Page } from "@playwright/test";
import { FRESH_MS } from "../apps/game/src/freshPanels";

const GAME = process.env.GAME_URL ?? "http://localhost:5173";
const { userAgent, deviceScaleFactor, isMobile, hasTouch } = devices["Pixel 7"];

interface Point {
  x: number;
  y: number;
}
/** As much of the running game as this looks at (main.ts, `couchScene`). */
interface Scene {
  world: {
    tick: number;
    exitOpen: boolean;
    gold: number;
    introTicks: number;
    /** Down or up. */
    travel: number;
    bought: { ware: number; target: number }[];
    enemies: (Point & { health: number })[];
    heroes: (
      | (Point & {
          health: number;
          attackCooldown: number;
          dodgeCooldown: number;
          skillCooldown: number[];
          /** The boon in the camp, or -1. */
          picked: number;
        })
      | undefined
    )[];
    room: { level: number; exit: Point; up: Point; arena?: Point; packs: Point[] };
  };
  game: { canvas: HTMLCanvasElement };
  pointed(at: Point): { ground: Point };
}

/** Where on the page a place of the room is: the other way round than the game reckons. */
const onPage = (page: Page, at: Point): Promise<Point> =>
  page.evaluate(({ x, y }) => {
    const { couchScene: scene } = window as unknown as { couchScene: Scene };
    const { canvas } = scene.game;
    const box = canvas.getBoundingClientRect();
    const ground = (px: number, py: number): Point =>
      scene.pointed({
        x: ((px - box.x) * canvas.width) / box.width,
        y: ((py - box.y) * canvas.height) / box.height,
      }).ground;
    const [o, a, b] = [ground(0, 0), ground(1, 0), ground(0, 1)];
    const [ax, ay, bx, by] = [a.x - o.x, a.y - o.y, b.x - o.x, b.y - o.y];
    const whole = ax * by - ay * bx;
    return {
      x: ((x - o.x) * by - (y - o.y) * bx) / whole,
      y: (ax * (y - o.y) - ay * (x - o.x)) / whole,
    };
  }, at);

const world = <T>(page: Page, look: (world: Scene["world"]) => T): Promise<T> =>
  page.evaluate(
    (text) =>
      // The function as text: a page cannot get one from here.
      new Function("world", `return (${text})(world)`)(
        (window as unknown as { couchScene: Scene }).couchScene.world,
      ) as T,
    look.toString(),
  );

/** What `holdFresh` leaves in the page. */
interface Held {
  held?: (() => void)[];
}

/**
 * A panel takes no tap in the first moment (freshPanels.ts). That is over too soon for a slow
 * machine to put a tap into it, so it lasts until `ready` is asked for.
 */
const holdFresh = (page: Page): Promise<unknown> =>
  page.addInitScript((moment) => {
    const later = window.setTimeout.bind(window);
    const held: (() => void)[] = ((window as unknown as Held).held = []);
    window.setTimeout = ((then: () => void, ms?: number, ...rest: unknown[]) => {
      if (ms !== moment) return later(then, ms, ...rest);
      held.push(then);
      return 0;
    }) as typeof window.setTimeout;
  }, FRESH_MS);

const ready = async (page: Page, panel: string): Promise<void> => {
  await expect(page.locator(panel)).toBeVisible();
  await expect(async () => {
    await page.evaluate(() =>
      (window as unknown as Held).held?.splice(0).forEach((then) => then()),
    );
    await expect(page.locator(panel)).not.toHaveAttribute("data-fresh", { timeout: 1000 });
  }).toPass();
};

/** Taps on a button of a panel that has only just opened, or has just put it there. */
async function tapTooEarly(page: Page, panel: string, button: string): Promise<void> {
  const fresh = page.locator(`${panel}[data-fresh]`);
  await fresh.locator(button).first().tap();
  // Time enough for it to have done something.
  await page.waitForTimeout(500);
  await expect(fresh).toBeVisible();
}

async function begin(page: Page, address: string): Promise<void> {
  await page.goto(`${GAME}/playphone.html${address}`);
  await ready(page, "#phone-start");
  await page.getByRole("button", { name: "Start" }).tap();
  await expect(page.locator("#bar .health")).toBeVisible();
  await expect(page.locator("#loading")).toBeHidden();
}

test.use({
  ...{ userAgent, deviceScaleFactor, isMobile, hasTouch },
  viewport: { width: 844, height: 390 },
});

test("a phone chooses, walks, attacks and uses a skill by touch", async ({ page }) => {
  const errors: string[] = [];
  const requests: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => requests.push(request.url()));
  // A code opens no session here.
  await page.goto(`${GAME}/playphone.html?code=PHONE1`);
  const start = page.locator("#phone-start");
  await ready(page, "#phone-start");
  await expect(start.locator("[name=class]:checked")).toHaveValue("warrior");
  await expect(start.locator("[name=healers]:checked")).toHaveValue("2");
  await expect(start.locator("[name=floor]:checked")).toHaveValue("1");
  await start.locator("label", { hasText: "Ranger" }).tap();
  await start.locator(".floor label", { hasText: "2" }).tap();
  await start.getByRole("button", { name: "Start" }).tap();
  await expect(page.locator("#party li:not(.own)")).toHaveCount(2);
  await expect(page.locator("#loading")).toBeHidden();
  expect(page.url()).toMatch(/\?class=ranger&healers=2&floor=2$/);
  expect(await world(page, (w) => w.room.level)).toBe(2);

  const before = await world(page, (w) => ({ x: w.heroes[0]!.x, y: w.heroes[0]!.y }));
  await page.touchscreen.tap(330, 240);
  await expect
    .poll(async () => {
      const me = await world(page, (w) => ({ x: w.heroes[0]!.x, y: w.heroes[0]!.y }));
      return Math.hypot(me.x - before.x, me.y - before.y);
    })
    .toBeGreaterThan(15);

  // To where a pack waits. A walk ends when a hero is put elsewhere, so no tap until that is done.
  await world(page, (w) => {
    const pack = w.room.packs[2]!;
    for (const hero of w.heroes) if (hero) [hero.x, hero.y] = [pack.x, pack.y];
  });
  await expect.poll(() => world(page, (w) => w.enemies.length)).toBeGreaterThan(0);
  // One fiend, that lasts, in reach of a tap.
  await world(page, (w) => {
    const me = w.heroes[0]!;
    w.enemies.length = 1;
    Object.assign(w.enemies[0]!, { x: me.x + 70, y: me.y, health: 30_000, maxHealth: 30_000 });
  });
  // The healers hit it too, so what counts is the hero's own shot.
  expect(await world(page, (w) => w.heroes[0]!.attackCooldown)).toBe(0);
  await expect(async () => {
    const foe = await onPage(page, await world(page, ({ enemies: [e] }) => ({ x: e!.x, y: e!.y })));
    await page.touchscreen.tap(foe.x, foe.y - 8);
    await expect
      .poll(() => world(page, (w) => w.heroes[0]!.attackCooldown), { timeout: 5000 })
      .toBeGreaterThan(0);
  }).toPass();

  await page.locator("#bar .slots button").first().tap();
  await expect.poll(() => world(page, (w) => w.heroes[0]!.skillCooldown[0])).toBeGreaterThan(0);

  expect(requests.filter((url) => /\/sessions|8787|\/surface\.(webp|etc2|json)/.test(url))).toEqual(
    [],
  );
  expect(errors).toEqual([]);
});

test("a button works with a finger on the floor, and the game waits while upright", async ({
  page,
  context,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "two fingers need Chromium's own tools");
  // As on an iPhone, which has no full screen: there alone can a phone be turned upright during a
  // run, and a window in full screen cannot be resized by the test.
  await page.addInitScript(() => {
    Element.prototype.requestFullscreen = () => Promise.reject(new Error("no full screen"));
  });
  await begin(page, "?healers=0");
  const cdp = await context.newCDPSession(page);
  const walk = { x: 300, y: 270, id: 0 };
  const box = (await page.locator("#bar .slots button").last().boundingBox())!;
  const dodge = { x: box.x + box.width / 2, y: box.y + box.height / 2, id: 1 };
  const touch = (type: "touchStart" | "touchEnd", touchPoints: object[]): Promise<unknown> =>
    cdp.send("Input.dispatchTouchEvent", { type, touchPoints } as never);
  await touch("touchStart", [walk]);
  await touch("touchStart", [walk, dodge]);
  await expect.poll(() => world(page, (w) => w.heroes[0]!.dodgeCooldown)).toBeGreaterThan(0);
  await touch("touchEnd", []);

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole("heading", { name: "Turn your phone sideways" })).toBeVisible();
  const tick = await world(page, (w) => w.tick);
  await page.waitForTimeout(700);
  expect(await world(page, (w) => w.tick)).toBe(tick);
  await page.setViewportSize({ width: 844, height: 390 });
  await expect.poll(() => world(page, (w) => w.tick)).toBeGreaterThan(tick);
});

test("a Cleric heals by a row of the party with a second finger", async ({
  page,
  context,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "two fingers need Chromium's own tools");
  await begin(page, "?class=cleric&healers=1");
  const row = page.locator("#party li:not(.own)");
  const box = (await row.boundingBox())!;
  expect(box.height).toBeGreaterThanOrEqual(44);
  const cdp = await context.newCDPSession(page);
  const touch = (type: "touchStart" | "touchEnd", touchPoints: object[]): Promise<unknown> =>
    cdp.send("Input.dispatchTouchEvent", { type, touchPoints } as never);
  const walk = { x: 330, y: 240, id: 0 };
  const mend = { x: box.x + box.width / 2, y: box.y + box.height / 2, id: 1 };
  await expect(async () => {
    await world(page, (w) => void (w.heroes[1]!.health = 5));
    // The page has to have drawn the wound.
    await expect(row).toHaveClass(/low/, { timeout: 5000 });
    await touch("touchStart", [walk]);
    await touch("touchStart", [walk, mend]);
    await expect
      .poll(() => world(page, (w) => w.heroes[0]!.skillCooldown[0]), { timeout: 5000 })
      .toBeGreaterThan(0);
  }).toPass();
  await touch("touchEnd", []);
});

test("nothing used beside the stairs up on floor 1 ends the run", async ({ page }) => {
  await begin(page, "?healers=0");
  await world(page, (w) => void Object.assign(w.heroes[0]!, { x: w.room.up.x, y: w.room.up.y }));
  // The same use as that of a tap on a thing beside them.
  await page.keyboard.press("e", { delay: 300 });
  await page.waitForTimeout(3000);
  expect(await world(page, (w) => [w.room.level, w.travel])).toEqual([1, 1]);
});

for (const [width, height, heroClass] of [
  [844, 390, "warrior"],
  // Whose party has larger rows.
  [740, 360, "cleric"],
] as const) {
  test(`everything has its place at ${width} by ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await holdFresh(page);
    await begin(page, `?class=${heroClass}&healers=4&floor=2`);
    await expect(page.locator("#party li:not(.own)")).toHaveCount(4);
    const boxes = await page.evaluate(() =>
      Object.fromEntries(
        [
          "#bar .health",
          "#bar .resource",
          "#party",
          "#place",
          "#purse",
          "#help-hint",
          "#bar .slots",
        ].map((selector) => {
          const { x, y, right, bottom } = document.querySelector(selector)!.getBoundingClientRect();
          return [selector, { x, y, right, bottom }];
        }),
      ),
    );
    // The hero with room around them.
    const all = Object.entries({
      ...boxes,
      hero: {
        x: width / 2 - 60,
        y: height / 2 - 90,
        right: width / 2 + 60,
        bottom: height / 2 + 40,
      },
    });
    for (const [i, [name, a]] of all.entries()) {
      expect(a.x >= 0 && a.y >= 0 && a.right <= width && a.bottom <= height, name).toBe(true);
      for (const [other, b] of all.slice(i + 1)) {
        const apart = a.right <= b.x || b.right <= a.x || a.bottom <= b.y || b.bottom <= a.y;
        expect(apart, `${name} and ${other}`).toBe(true);
      }
    }
    for (const slot of await page.locator("#bar .slots button").all()) {
      const { width: wide, height: high } = (await slot.boundingBox())!;
      expect(Math.min(wide, high)).toBeGreaterThanOrEqual(44);
    }

    // Down the stairs by touch, through the cards, and on.
    await world(page, (w) => {
      const { exit } = w.room;
      w.enemies.length = 0;
      w.gold = 1000;
      for (const hero of w.heroes) if (hero) [hero.x, hero.y] = [exit.x + 30, exit.y + 30];
    });
    await expect.poll(() => world(page, (w) => w.exitOpen)).toBe(true);
    let exit: Point = { x: 0, y: 0 };
    await expect(async () => {
      await world(page, (w) => void (w.enemies.length = 0));
      exit = await onPage(page, await world(page, ({ room }) => ({ ...room.exit })));
      await page.touchscreen.tap(exit.x, exit.y);
      await page.waitForSelector("#camp[data-fresh]", { timeout: 20_000 });
    }).toPass();
    // The finger comes down once more, where the stairs were and where a boon now is.
    await page.touchscreen.tap(exit.x, exit.y);
    await tapTooEarly(page, "#camp", ".cards button");
    const camp = (await page.locator("#camp").boundingBox())!;
    expect(camp.y).toBeGreaterThanOrEqual(0);
    expect(camp.y + camp.height).toBeLessThanOrEqual(height);
    const card = page.locator("#camp .cards button").first();
    await expect(card.locator("b")).not.toHaveText(/^\d/);
    // A second, impatient tap picks nothing, and one after the pick buys nothing.
    const picked = (): Promise<number> => world(page, (w) => w.heroes[0]!.picked);
    expect(await picked()).toBe(-1);
    await ready(page, "#camp");
    await card.tap();
    await tapTooEarly(page, "#camp.chosen", ".ware");
    expect(await picked()).toBe(0);

    // Polish for a healer at the merchant's.
    const large = async (): Promise<void> => {
      for (const button of await page.locator("#camp button:visible").all())
        expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    };
    const polish = page.locator("#camp .ware", { hasText: "Polish" });
    await expect(polish).toBeInViewport({ ratio: 1 });
    await large();
    await ready(page, "#camp");
    const bought = (): Promise<number[]> => world(page, (w) => w.bought.map((b) => b.target));
    expect(await bought()).toEqual([]);
    await polish.tap();
    const healer = page.locator("#camp .whom > div button", { hasText: "Healer 1" });
    await expect(healer).toBeInViewport({ ratio: 1 });
    await large();
    await ready(page, "#camp");
    await healer.tap();
    await expect.poll(bought).toEqual([1]);
    expect(await world(page, (w) => w.gold)).toBeLessThan(1000);
    const done = page.locator("#camp .done");
    await expect(done).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: test.info().outputPath("merchant.png") });
    await ready(page, "#camp");
    await done.tap();
    await expect(page.locator("#camp")).toBeHidden();
    expect(await world(page, (w) => w.room.level)).toBe(3);

    // The film of the boss: a tap meant for the fight does not skip it, one a moment later does.
    await world(page, (w) => {
      const { x, y } = w.room.arena!;
      for (const hero of w.heroes) if (hero) [hero.x, hero.y] = [x, y];
    });
    await tapTooEarly(page, "#intro", "button");
    expect(await world(page, (w) => w.introTicks)).toBeGreaterThan(0);
    await ready(page, "#intro");
    await page.locator("#intro button").tap();
    await expect(page.locator("#intro")).toBeHidden();

    // Defeat, and once more.
    await world(page, (w) => {
      for (const hero of w.heroes) if (hero) hero.health = 0;
    });
    const again = page.getByRole("button", { name: "Play again" });
    await tapTooEarly(page, "#summary", ".ways button");
    await expect(again).toBeInViewport({ ratio: 1 });
    await ready(page, "#summary");
    await again.tap();
    await expect(page.locator("#summary")).toBeHidden();
    expect(await world(page, (w) => w.room.level)).toBe(2);
    await page.locator("#help-hint").tap();
    await ready(page, "#help");
    await page.getByRole("button", { name: "Change class, healers or floor" }).tap();
    await expect(page.locator("#phone-start [name=healers]:checked")).toHaveValue("4");
  });
}
