/// <reference types="node" />
/** The solo game on a phone held sideways (docs/specs/phone.md), played with the thumbs alone. */
import { devices, expect, test, type BrowserContext, type Page } from "@playwright/test";
import { FRESH_MS } from "../apps/game/src/freshPanels";

// Each test opens a page of its own, so CI may deal them out over its machines (ci.yml).
test.describe.configure({ mode: "parallel" });

const GAME = process.env.GAME_URL ?? "http://localhost:5173";
const { userAgent, deviceScaleFactor, isMobile, hasTouch } = devices["Pixel 7"];

/** For what Playwright itself has no tools: several fingers. */
const chromium = (): boolean => (process.env.E2E_BROWSER || "chromium") === "chromium";
const TWO = "two fingers need Chromium's own tools";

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
    enemies: (Point & { id: number; health: number })[];
    heroes: (
      | (Point & {
          health: number;
          attackCooldown: number;
          dodgeCooldown: number;
          skillCooldown: number[];
          inspireTicks: number;
          potions: number;
          stats: { kills: number };
          /** The boon in the camp, or -1. */
          picked: number;
        })
      | undefined
    )[];
    room: {
      level: number;
      exit: Point;
      up: Point;
      arena?: Point;
      packs: Point[];
      shrines: Point[];
    };
  };
  game: { canvas: HTMLCanvasElement; loop: { smoothStep: boolean } };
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

/**
 * For tests that measure how long something takes: the game goes by the clock from here on. Phaser
 * smooths the time between two frames: the first 120 frames, and all that take over a fifth of a
 * second, count as a sixtieth. So where the processor draws the pictures, at three a second, the hero
 * would live one tick per picture, a twentieth of the usual speed. A picture still counts for a
 * quarter of a second at most (main.ts, `update`).
 */
const byTheClock = (page: Page): Promise<void> =>
  page.evaluate(() => {
    (window as unknown as { couchScene: Scene }).couchScene.game.loop.smoothStep = false;
  });

/** Waits in the time of the game, 60 to the second, however slowly the machine gets there. */
async function ticks(page: Page, count: number): Promise<void> {
  const from = await world(page, (w) => w.tick);
  await expect.poll(() => world(page, (w) => w.tick)).toBeGreaterThanOrEqual(from + count);
}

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

/** Every run begins with the intro. */
async function skipIntro(page: Page): Promise<void> {
  const intro = page.locator("#prologue");
  await expect(intro).toContainText("There was once a town that never got dark.");
  await ready(page, "#prologue");
  await intro.getByRole("button", { name: "Skip" }).tap();
  await expect(intro).toBeHidden();
}

/** The intro; then what to do, until that has been read once in this browser. */
async function gotIt(page: Page): Promise<void> {
  await skipIntro(page);
  if (await page.evaluate(() => localStorage.getItem("cc.welcome") !== null)) return;
  const welcome = page.locator("#welcome");
  await expect(welcome).toContainText("Bring the lights back.");
  await ready(page, "#welcome");
  await welcome.getByRole("button", { name: "Got it" }).tap();
  await expect(welcome).toBeHidden();
}

async function begin(page: Page, address: string): Promise<void> {
  await page.goto(`${GAME}/playphone.html${address}`);
  await ready(page, "#phone-start");
  await page.getByRole("button", { name: "Start" }).tap();
  await gotIt(page);
  await expect(page.locator("#bar .health")).toBeVisible();
  await expect(page.locator("#loading")).toBeHidden();
  // With the game's own letters: in others a line can break in two, and all below it moves.
  await page.evaluate(() => Promise.all([...document.fonts].map((face) => face.load())));
}

/** Several fingers at once, each with a number; `down` and `move` say where they are, `up` lifts them. */
class Fingers {
  private readonly at = new Map<number, Point>();
  private constructor(
    private readonly send: (type: string, points: object[], time?: number) => Promise<unknown>,
  ) {}

  static async on(page: Page, context: BrowserContext): Promise<Fingers> {
    const cdp = await context.newCDPSession(page);
    return new Fingers((type, touchPoints, timestamp) =>
      cdp.send("Input.dispatchTouchEvent", { type, touchPoints, timestamp } as never),
    );
  }
  private get points(): object[] {
    return [...this.at].map(([id, at]) => ({ ...at, id }));
  }
  async down(id: number, at: Point): Promise<void> {
    this.at.set(id, at);
    await this.send("touchStart", this.points);
  }
  async move(id: number, at: Point): Promise<void> {
    this.at.set(id, at);
    await this.send("touchMove", this.points);
  }
  /** Here the browser is told which finger goes, not which stay. */
  async up(id: number): Promise<void> {
    const at = this.at.get(id)!;
    this.at.delete(id);
    await this.send("touchEnd", [{ ...at, id }]);
  }
  /** As short as a tap is, however long a slow machine takes to hear of it. */
  async tap(id: number, at: Point): Promise<void> {
    const now = Date.now() / 1000;
    await this.send("touchStart", [...this.points, { ...at, id }], now);
    await this.send("touchEnd", [{ ...at, id }], now + 0.05);
  }
  /** The phone takes all of them away, for a call or a swipe from the edge. */
  async lose(): Promise<void> {
    this.at.clear();
    await this.send("touchCancel", []);
  }
}

/** The middle of a control. */
async function middle(page: Page, control: string): Promise<Point> {
  const { x, y, width, height } = (await page.locator(control).first().boundingBox())!;
  return { x: x + width / 2, y: y + height / 2 };
}
const slot = (nth: number): string => `#bar .slots button:nth-child(${nth})`;
/** Four abilities, the ultimate, the potion with its number, and the dodge. */
const [ULTIMATE, POTION, DODGE] = [5, 6, 7];
/** Where the left thumb lands, and how far it pushes the stick. */
const THUMB = { x: 150, y: 270 };
const PUSH = 50;
/** Whatever the page's language makes of the numbers, a hero of the world. */
const me = (page: Page) => world(page, (w) => ({ ...w.heroes[0]! }));

test.use({
  ...{ userAgent, deviceScaleFactor, isMobile, hasTouch },
  viewport: { width: 844, height: 390 },
});

test("a phone chooses, walks, attacks and uses a skill by touch", async ({ page, context }) => {
  test.skip(!chromium(), TWO);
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
  await gotIt(page);
  await expect(page.locator("#faces button")).toHaveCount(2);
  await expect(page.locator("#loading")).toBeHidden();
  expect(page.url()).toMatch(/\?class=ranger&healers=2&floor=2$/);
  expect(await world(page, (w) => w.room.level)).toBe(2);

  const thumbs = await Fingers.on(page, context);
  const before = await me(page);
  await thumbs.down(0, THUMB);
  // The stick stands where the thumb landed.
  const { x, y } = await middle(page, "#stick");
  expect(Math.hypot(x - THUMB.x, y - THUMB.y)).toBeLessThan(2);
  await thumbs.move(0, { x: THUMB.x + PUSH, y: THUMB.y });
  await expect
    .poll(async () => {
      const now = await me(page);
      return Math.hypot(now.x - before.x, now.y - before.y);
    })
    .toBeGreaterThan(15);
  // To the right on the screen, which is this way in the room.
  const after = await me(page);
  expect(after.x - before.x).toBeGreaterThan(0);
  expect(after.y - before.y).toBeLessThan(0);
  await thumbs.up(0);
  // A tap on the floor is no walk: that is the stick's.
  await page.waitForTimeout(500);
  const stands = await me(page);
  await page.touchscreen.tap(560, 250);
  await page.waitForTimeout(700);
  expect(await me(page)).toMatchObject({ x: stands.x, y: stands.y });

  // To where a pack waits.
  await world(page, (w) => {
    const pack = w.room.packs[2]!;
    for (const hero of w.heroes) if (hero) [hero.x, hero.y] = [pack.x, pack.y];
  });
  await expect.poll(() => world(page, (w) => w.enemies.length)).toBeGreaterThan(0);
  // One fiend, that lasts, in reach.
  await world(page, (w) => {
    const me = w.heroes[0]!;
    w.enemies.length = 1;
    Object.assign(w.enemies[0]!, { x: me.x + 70, y: me.y, health: 30_000, maxHealth: 30_000 });
  });
  // The healers hit it too, so what counts is the hero's own shot.
  expect(await world(page, (w) => w.heroes[0]!.attackCooldown)).toBe(0);
  await page.locator("#attack").tap();
  await expect.poll(() => world(page, (w) => w.heroes[0]!.attackCooldown)).toBeGreaterThan(0);

  await page.locator("#bar .slots button").first().tap();
  await expect.poll(() => world(page, (w) => w.heroes[0]!.skillCooldown[0])).toBeGreaterThan(0);

  // The port with its colon: the random id in a blob: address may hold "8787" too.
  expect(
    requests.filter((url) => /\/sessions|:8787|\/surface\.(webp|etc2|json)/.test(url)),
  ).toEqual([]);
  expect(errors).toEqual([]);
});

test("no second tap ends the first minute: its card waits like every panel", async ({ page }) => {
  await holdFresh(page);
  await begin(page, "?healers=0");
  const [card, skip, next] = ["#practice", "#practice .skip", "#practice .next"];
  const guide = (): Promise<string | null> => page.evaluate(() => localStorage.getItem("cc.guide"));
  // It has come where "Got it" was tapped.
  await tapTooEarly(page, card, ".skip");
  await ready(page, card);
  for (const words of ["Attack:", "Tap the glowing window:"]) {
    await page.locator(next).tap();
    await expect(page.locator(card)).toContainText(words);
  }
  // "Good." for a second, without "Next": "Skip practice" is in the middle then.
  await page.locator(slot(1)).tap();
  await tapTooEarly(page, card, ".skip");
  await expect(page.locator(next)).toBeVisible();
  await tapTooEarly(page, card, ".skip");
  await ready(page, card);

  // A tip, whose button says "Close" for as long as it is there.
  await world(page, (w) => void (w.heroes[0]!.health = 80));
  await expect(page.locator(card)).toContainText("Tap the flask to drink a potion.");
  await expect(page.locator(skip)).toHaveText("Close");
  await tapTooEarly(page, card, ".skip");
  await expect(page.locator(skip)).toHaveText("Close");
  await ready(page, card);
  await page.locator(skip).tap();
  await expect(page.locator(skip)).toHaveText("Skip practice");
  await tapTooEarly(page, card, ".skip");
  expect(await guide()).toBeNull();

  await ready(page, card);
  await page.locator(skip).tap();
  await expect(page.locator(card)).toBeHidden();
  expect(await guide()).toBe("done");
});

test("a button works while the stick is held, and the game waits while upright", async ({
  page,
  context,
}) => {
  test.skip(!chromium(), TWO);
  // As on an iPhone, which has no full screen: there alone can a phone be turned upright during a
  // run, and a window in full screen cannot be resized by the test.
  await page.addInitScript(() => {
    Element.prototype.requestFullscreen = () => Promise.reject(new Error("no full screen"));
  });
  await begin(page, "?healers=0");
  const thumbs = await Fingers.on(page, context);
  await thumbs.down(0, THUMB);
  await thumbs.move(0, { x: THUMB.x, y: THUMB.y + PUSH });
  await thumbs.down(1, await middle(page, slot(DODGE)));
  await expect.poll(() => world(page, (w) => w.heroes[0]!.dodgeCooldown)).toBeGreaterThan(0);
  await thumbs.up(1);
  await thumbs.up(0);

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole("heading", { name: "Turn your phone sideways" })).toBeVisible();
  const tick = await world(page, (w) => w.tick);
  await page.waitForTimeout(700);
  expect(await world(page, (w) => w.tick)).toBe(tick);
  await page.setViewportSize({ width: 844, height: 390 });
  await expect.poll(() => world(page, (w) => w.tick)).toBeGreaterThan(tick);
});

test("the game waits for the intro, and the intro for a boss's film", async ({ page }) => {
  await page.goto(`${GAME}/playphone.html?healers=0`);
  await ready(page, "#phone-start");
  await page.getByRole("button", { name: "Start" }).tap();
  const intro = page.locator("#prologue");
  await expect(intro).toBeVisible();
  const tick = (): Promise<number> => world(page, (w) => w.tick);
  const before = await tick();
  await page.waitForTimeout(1000);
  expect(await tick()).toBe(before);
  // Whether there is a film is asked of the scene. It takes ticks, so the game has to go on.
  await page.evaluate(() => {
    const scene = (window as unknown as { couchScene: Record<string, unknown> }).couchScene;
    scene.introState = () => ({ boss: 0, left: 1, paused: false });
  });
  await expect(intro).toBeHidden();
  await expect.poll(tick).toBeGreaterThan(before);
  await page.evaluate(() => {
    const scene = (window as unknown as { couchScene: Record<string, unknown> }).couchScene;
    delete scene.introState;
  });
  await expect(intro).toBeVisible();
  const after = await tick();
  await page.waitForTimeout(1000);
  expect(await tick()).toBe(after);
});

test("a phone turned upright while the art loads has its map where it is tapped", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Element.prototype.requestFullscreen = () => Promise.reject(new Error("no full screen"));
  });
  await page.goto(`${GAME}/playphone.html?healers=0`);
  await ready(page, "#phone-start");
  // The art is held back until the phone has been turned.
  let turned = (): void => {};
  const held = new Promise<void>((done) => (turned = done));
  let asked = 0;
  await page.route(/\/assets\/(etc2|atlas)\//, async (route) => {
    asked++;
    await held;
    await route.continue();
  });
  await page.getByRole("button", { name: "Start" }).tap();
  // The game has begun, and waits for its art.
  await page.waitForSelector("canvas", { state: "attached" });
  await expect.poll(() => asked).toBeGreaterThan(0);
  await page.setViewportSize({ width: 390, height: 844 });
  turned();
  await expect(page.locator("#loading")).toBeHidden({ timeout: 120_000 });
  await page.setViewportSize({ width: 844, height: 390 });
  await gotIt(page);
  /** How far the painted map is from the place that takes the tap, in CSS pixels. */
  const apart = (): Promise<number> =>
    page.evaluate(() => {
      const scene = (window as never as Painted).couchScene;
      if (!scene?.minimap) return 1000;
      const canvas = document.querySelector("canvas")!.getBoundingClientRect();
      const wide = scene.scale.gameSize.width / scene.sharpness.scale;
      const painted = canvas.x + (scene.minimap.x * canvas.width) / wide;
      return Math.abs(painted - document.querySelector("#map-open")!.getBoundingClientRect().x);
    });
  await expect.poll(apart).toBeLessThan(8);
});

interface Painted {
  couchScene?: {
    minimap?: { x: number };
    scale: { gameSize: { width: number } };
    sharpness: { scale: number };
  };
}

test("a Cleric heals who is chosen: by a face, by sliding to one, or whoever is hurt most", async ({
  page,
  context,
}) => {
  test.skip(!chromium(), TWO);
  await begin(page, "?class=cleric&healers=3");
  const faces = page.locator("#faces button");
  await expect(faces).toHaveCount(3);
  for (const face of await faces.all()) {
    const { width, height } = (await face.boundingBox())!;
    expect(Math.min(width, height)).toBeGreaterThanOrEqual(44);
  }
  // The healers would heal each other, and the room is not what this is about.
  await world(page, (w) => {
    const { heroes } = w;
    const hurt = [0, 45, 20, 50];
    setInterval(() => {
      heroes.forEach((hero, i) => {
        if (!hero) return;
        if (i > 0) Object.assign(hero, { x: heroes[0]!.x + 30 * i, y: heroes[0]!.y });
        if (hurt[i]) hero.health = hurt[i]!;
      });
    }, 5);
  });
  await expect(faces.nth(1)).toHaveClass(/low/);
  /** Whom each Mend was for. */
  await page.evaluate(() => {
    const kept = window as unknown as { couchScene: { net?: unknown }; mended: number[] };
    kept.mended = [];
    const scene = kept.couchScene as unknown as { ownInput(hero: unknown): { target?: number } };
    const own = scene.ownInput.bind(scene);
    scene.ownInput = (hero) => {
      const input = own(hero) as { target?: number; buttons: number };
      if (input.buttons & SKILL1) kept.mended.push(input.target ?? -1);
      return input;
    };
    const SKILL1 = 2;
  });
  const mended = (): Promise<number[]> =>
    page.evaluate(() => {
      const kept = window as unknown as { mended: number[] };
      return [...new Set(kept.mended.splice(0))];
    });
  const cooled = async (): Promise<void> => {
    // The last press is held for a few ticks.
    await page.waitForTimeout(700);
    await mended();
    await world(page, (w) => void w.heroes[0]!.skillCooldown.fill(0));
  };
  const cast = (): Promise<unknown> =>
    expect.poll(() => world(page, (w) => w.heroes[0]!.skillCooldown[0])).toBeGreaterThan(0);

  const thumbs = await Fingers.on(page, context);
  await thumbs.down(0, THUMB);
  await thumbs.move(0, { x: THUMB.x + PUSH, y: THUMB.y });
  // A tap on a face at the upper left, while walking.
  await thumbs.down(1, await middle(page, "#faces button:nth-child(3)"));
  await thumbs.up(1);
  await cast();
  await thumbs.up(0);
  expect(await mended()).toEqual([3]);

  // Slid to a face of the fan.
  await cooled();
  const window = await middle(page, slot(1));
  await thumbs.down(1, window);
  await expect(page.locator("#fan button")).toHaveCount(3);
  await expect(page.locator("#fan button").first()).toBeVisible();
  const face = await middle(page, "#fan button:nth-child(1)");
  await thumbs.move(1, { x: (window.x + face.x) / 2, y: (window.y + face.y) / 2 });
  await expect(page.locator("#fan button").first()).toHaveClass(/picked/);
  await thumbs.up(1);
  await cast();
  await expect(page.locator("#fan button").first()).toBeHidden();
  expect(await mended()).toEqual([1]);

  // Back onto the window: nobody.
  await cooled();
  await thumbs.down(1, window);
  await thumbs.move(1, face);
  await expect(page.locator("#fan button").first()).toHaveClass(/picked/);
  await thumbs.move(1, window);
  await expect(page.locator("#aim-hint")).toHaveText(/nothing/);
  await thumbs.up(1);
  await page.waitForTimeout(700);
  expect(await mended()).toEqual([]);

  // A tap: the simulation finds the most hurt.
  await page.locator(slot(1)).tap();
  await cast();
  expect(await mended()).toEqual([-1]);
});

/** So long a hero may take for a pack: a minute of the game. Ten seconds are usual. */
const FIGHT_TICKS = 60 * 60;
/** What a hero has done since the fight began, however short it showed. */
interface Done {
  cast: boolean;
  dodged: boolean;
  struck: boolean;
}

for (const [heroClass, skill] of [
  ["warrior", 2],
  ["cleric", 3],
  ["ranger", 1],
  ["battlemage", 2],
  ["rogue", 1],
] as const) {
  test(`a ${heroClass} walks, attacks, casts and dodges at once, and beats a pack alone`, async ({
    page,
    context,
  }) => {
    test.skip(!chromium(), TWO);
    // What limits the fight is the clock of the game; a slow machine may take longer over it.
    test.setTimeout(10 * 60_000);
    // Nobody else is there to do it.
    await begin(page, `?class=${heroClass}&healers=0`);
    await byTheClock(page);
    const thumbs = await Fingers.on(page, context);
    // Beside the first pack, which wakes.
    await world(page, (w) => {
      const pack = w.room.packs[0]!;
      for (const hero of w.heroes) if (hero) [hero.x, hero.y] = [pack.x, pack.y];
      // This is about the thumbs, not about how well a test fights on a slow machine.
      const done: Done = { cast: false, dodged: false, struck: false };
      (window as unknown as { done: Done }).done = done;
      setInterval(() => {
        const hero = w.heroes[0]!;
        hero.health = 60;
        done.cast ||= hero.skillCooldown.some((ticks) => ticks > 0);
        done.dodged ||= hero.dodgeCooldown > 0;
        done.struck ||= hero.attackCooldown > 0;
      }, 5);
    });
    await expect.poll(() => world(page, (w) => w.enemies.length)).toBeGreaterThan(0);

    // The pack itself, not what lurks behind the walls: the test knows no way round them.
    const pack = await world(page, (w) => {
      const me = w.heroes[0]!;
      const far = (e: Point): number => Math.hypot(e.x - me.x, e.y - me.y);
      w.enemies.sort((a, b) => far(a) - far(b));
      return (w.enemies.length = Math.min(w.enemies.length, 8));
    });

    // All at once: one thumb on the stick, one on the attack, and more fingers on the rest.
    const start = await me(page);
    await thumbs.down(0, THUMB);
    await thumbs.move(0, { x: THUMB.x - PUSH, y: THUMB.y });
    await thumbs.down(1, await middle(page, "#attack"));
    await thumbs.down(2, await middle(page, slot(skill)));
    await thumbs.up(2);
    await thumbs.down(3, await middle(page, slot(DODGE)));
    await thumbs.up(3);
    await expect
      .poll(() => page.evaluate(() => (window as unknown as { done: Done }).done))
      .toEqual({ cast: true, dodged: true, struck: true });
    await expect
      .poll(async () => {
        const gone = await me(page);
        return Math.hypot(gone.x - start.x, gone.y - start.y);
      })
      .toBeGreaterThan(5);

    // The pack by the thumbs alone: the stick towards them, the attack held.
    const look = (): Promise<{
      tick: number;
      kills: number;
      /** The health of all fiends together. */
      health: number;
      next?: { way: Point; far: number };
    }> =>
      world(page, ({ tick, enemies, heroes: [hero] }) => {
        const near = enemies
          .filter((e) => e.health > 0)
          .map((e) => ({ e, far: Math.hypot(e.x - hero!.x, e.y - hero!.y) }))
          .sort((a, b) => a.far - b.far)[0];
        const now = {
          ...{ tick, kills: hero!.stats.kills },
          health: enemies.reduce((sum, e) => sum + e.health, 0),
        };
        if (!near) return now;
        // As on the screen: right is +x -y, down is +x +y and half as long.
        const [dx, dy] = [near.e.x - hero!.x, near.e.y - hero!.y];
        const way = { x: dx - dy, y: (dx + dy) / 2 };
        const long = Math.hypot(way.x, way.y) || 1;
        return { ...now, next: { way: { x: way.x / long, y: way.y / long }, far: near.far } };
      });
    const reach = heroClass === "warrior" || heroClass === "rogue" ? 40 : 150;
    let now = await look();
    const end = now.tick + FIGHT_TICKS;
    // When it last went on: the way to the next one changed, or somebody was hit.
    let went = { tick: now.tick, health: now.health, far: now.next?.far ?? 0 };
    while (now.kills < pack && now.tick < end) {
      const { next, tick, health } = now;
      if (next) {
        if (health < went.health || Math.abs(next.far - went.far) > 8)
          went = { tick, health, far: next.far };
        // Else a wall is between: closer still, then along it for a while, and again.
        const idle = (tick - went.tick) % 420;
        const go = next.far > reach || idle > 120 ? PUSH : 0;
        const { x, y } = idle > 240 ? { x: next.way.y, y: -next.way.x } : next.way;
        await thumbs.move(0, { x: THUMB.x + go * x, y: THUMB.y + go * y });
      }
      await page.waitForTimeout(100);
      now = await look();
    }
    expect(now.kills).toBeGreaterThanOrEqual(pack);
    await thumbs.up(1);
    await thumbs.up(0);
  });
}

test("a skill slid to one side goes there, and none when the finger comes back", async ({
  page,
  context,
}) => {
  test.skip(!chromium(), TWO);
  await begin(page, "?class=ranger&healers=0");
  const thumbs = await Fingers.on(page, context);
  const window = await middle(page, slot(1));
  await thumbs.down(1, window);
  await thumbs.move(1, { x: window.x - 60, y: window.y });
  await expect(page.locator("#aim-hint")).toHaveText(/cancel/);
  await thumbs.move(1, window);
  await expect(page.locator("#aim-hint")).toHaveText(/nothing/);
  await thumbs.up(1);
  await page.waitForTimeout(700);
  expect(await world(page, (w) => w.heroes[0]!.skillCooldown[0])).toBe(0);

  await thumbs.down(1, window);
  await thumbs.move(1, { x: window.x - 60, y: window.y });
  await thumbs.up(1);
  const arrows = (): Promise<Point[]> =>
    world(page, (w) =>
      (w as unknown as { bolts: { dx: number; dy: number }[] }).bolts.map(({ dx, dy }) => ({
        x: dx,
        y: dy,
      })),
    );
  await expect.poll(async () => (await arrows()).length).toBe(5);
  // To the left on the screen is this way in the room.
  const third = (await arrows())[2]!;
  expect(third.x).toBeCloseTo(-Math.SQRT1_2);
  expect(third.y).toBeCloseTo(Math.SQRT1_2);
});

/** Nothing is held, aimed or walked any more, whatever the fingers do. */
async function letGo(page: Page): Promise<void> {
  await expect(page.locator("body")).not.toHaveClass(/aims/);
  await expect(page.locator("#thumbs")).not.toHaveClass(/aiming/);
  await expect(page.locator("#stick")).not.toHaveClass(/walks/);
  await expect(page.locator(".held, .back")).toHaveCount(0);
}
/** The stick pushed, the attack held and the first skill aimed, with three fingers. */
async function allHeld(page: Page, thumbs: Fingers): Promise<void> {
  const window = await middle(page, slot(1));
  await thumbs.down(0, THUMB);
  await thumbs.move(0, { x: THUMB.x + PUSH, y: THUMB.y });
  await thumbs.down(1, await middle(page, "#attack"));
  await thumbs.down(2, window);
  await thumbs.move(2, { x: window.x - 60, y: window.y });
  await expect(page.locator("body")).toHaveClass(/aims/);
  await expect(page.locator("#stick")).toHaveClass(/walks/);
  await expect(page.locator(".held")).toHaveCount(2);
}

test("a call, a hidden page, a menu and a fall let go of everything", async ({ page, context }) => {
  test.skip(!chromium(), TWO);
  await begin(page, "?class=ranger&healers=0");
  await byTheClock(page);
  const thumbs = await Fingers.on(page, context);
  /** Lifted later, the fingers do nothing either: no skill, no step. */
  const nothing = async (): Promise<void> => {
    await letGo(page);
    await ticks(page, 30);
    const { x, y } = await me(page);
    await ticks(page, 30);
    expect(await me(page)).toMatchObject({ x, y, skillCooldown: [0, 0, 0, 0, 0] });
  };
  const lift = async (): Promise<void> => {
    for (const id of [2, 1, 0]) await thumbs.up(id);
  };

  await allHeld(page, thumbs);
  await thumbs.lose();
  await nothing();

  await allHeld(page, thumbs);
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await letGo(page);
  await lift();
  await nothing();

  // The pause, with a fourth finger; the game waits meanwhile.
  await allHeld(page, thumbs);
  await thumbs.down(3, await middle(page, "#help-hint"));
  await expect(page.locator("#help")).toBeVisible();
  await letGo(page);
  await thumbs.up(3);
  await lift();
  await expect(page.locator("#help")).toBeVisible();
  await ready(page, "#help");
  await page.locator("#help .close").tap();
  await expect(page.locator("#help")).toBeHidden();
  await nothing();

  // Fallen, which alone is the end.
  await allHeld(page, thumbs);
  await world(page, (w) => void (w.heroes[0]!.health = 0));
  await expect(page.locator("#thumbs")).toHaveAttribute("hidden");
  await letGo(page);
  await lift();
  await letGo(page);
});

test("what opens and closes works while the stick is held", async ({ page, context }) => {
  test.skip(!chromium(), TWO);
  await begin(page, "?healers=0");
  const thumbs = await Fingers.on(page, context);
  await thumbs.down(0, THUMB);
  const tap = async (control: string): Promise<void> => {
    await thumbs.down(1, await middle(page, control));
    await thumbs.up(1);
  };
  await expect(page.locator("#story")).toBeVisible();
  await tap("#story");
  await expect(page.locator("#story")).toBeHidden();

  // What a quest's deed has to say; there is none to do in a moment.
  await page.evaluate(() => {
    const { couchScene } = window as unknown as {
      couchScene: { quests: { deeds: { add(...of: unknown[]): boolean; clear(): void } } };
    };
    const { deeds } = couchScene.quests;
    // Without a quest nothing is kept for one.
    deeds.clear = () => undefined;
    const deed = { title: "A deed", text: "Why it matters.", next: "What comes next." };
    deeds.add("step", deed, { level: 1, covered: false, busy: false });
  });
  await ready(page, "#deed");
  await tap("#deed button");
  await expect(page.locator("#deed")).toBeHidden();

  // A line of a quest: one tap is one click, not two.
  await page.evaluate(() => {
    const quests = document.querySelector<HTMLElement>("#quests")!;
    const line = document.createElement("button");
    line.textContent = "A quest";
    quests.replaceChildren(line);
    quests.hidden = false;
    quests.addEventListener("click", () => (quests.dataset["clicks"] += "+"));
    quests.dataset["clicks"] = "";
  });
  await expect(page.locator("#quests button")).toBeVisible();
  await tap("#quests button");
  await expect(page.locator("#quests")).toHaveAttribute("data-clicks", "+");

  await tap("#help-hint");
  await ready(page, "#help");
  await tap("#help .close");
  await expect(page.locator("#help")).toBeHidden();
  await thumbs.up(0);

  // In the pause the line stands in a part that scrolls: a swipe that begins on it is no tap.
  await tap("#help-hint");
  await ready(page, "#help");
  const clicks = page.locator("#quests");
  const line = await middle(page, "#help #quests button");
  await thumbs.down(1, line);
  for (const far of [15, 30, 60]) await thumbs.move(1, { x: line.x, y: line.y - far });
  await thumbs.up(1);
  await expect(clicks).toHaveAttribute("data-clicks", "+");
  await expect(page.locator("#help")).toBeVisible();
  // The floor's words fade in their corner after half a minute; in the pause they still take a finger.
  const takes = await page.evaluate(() => {
    document.querySelector("#place")!.classList.add("faded");
    return getComputedStyle(document.querySelector("#help #quests button")!).pointerEvents;
  });
  expect(takes).toBe("auto");
  // A tap is one, by the browser's own click.
  await thumbs.tap(1, line);
  await expect(clicks).toHaveAttribute("data-clicks", "++");
  await expect(page.locator("#help")).toBeHidden();

  // With one finger alone, where the browser makes a click too: open, and it stays open.
  await page.locator("#help-hint").tap();
  await page.waitForTimeout(500);
  await expect(page.locator("#help")).toBeVisible();
});

test("a Cleric alone heals herself however the finger slides", async ({ page, context }) => {
  test.skip(!chromium(), TWO);
  await begin(page, "?class=cleric&healers=0");
  const thumbs = await Fingers.on(page, context);
  // In safety wounds close by themselves, faster than this test is.
  await world(page, (w) => void setInterval(() => (w.heroes[0]!.health = 20), 5));
  for (const nth of [1, 2]) {
    const window = await middle(page, slot(nth));
    await thumbs.down(1, window);
    await thumbs.move(1, { x: window.x - 60, y: window.y });
    await expect(page.locator("#aim-hint")).toHaveText(/^Let go to use it/);
    await expect(page.locator("#fan")).toHaveAttribute("hidden");
    await thumbs.up(1);
    await expect
      .poll(() =>
        page.evaluate(
          (i) =>
            (window as unknown as { couchScene: Scene }).couchScene.world.heroes[0]!.skillCooldown[
              i
            ],
          nth - 1,
        ),
      )
      .toBeGreaterThan(0);
  }
});

test("the fourth ability, the ultimate and the potion work with a tap", async ({ page }) => {
  await begin(page, "?class=cleric&healers=0");
  await byTheClock(page);
  // Always hurt, but not so badly that a potion drinks itself.
  await world(page, (w) => void setInterval(() => (w.heroes[0]!.health = 45), 5));
  const count = page.locator(`${slot(POTION)} .count`);
  await expect(count).toHaveText("2");
  const own = (): Promise<number[]> =>
    world(page, (w) => {
      const { skillCooldown, inspireTicks, potions } = w.heroes[0]!;
      return [skillCooldown[4]!, inspireTicks, potions];
    });
  // One after the other: only one action at a time.
  await page.locator(slot(POTION)).tap();
  await expect.poll(async () => (await own())[2]).toBe(1);
  await expect(count).toHaveText("1");
  await page.locator(slot(4)).tap();
  await expect.poll(async () => (await own())[1]).toBeGreaterThan(0);
  await page.locator(slot(ULTIMATE)).tap();
  await expect.poll(async () => (await own())[0]).toBeGreaterThan(0);
});

test("the attack goes on until its last finger is gone", async ({ page, context }) => {
  test.skip(!chromium(), TWO);
  await begin(page, "?class=ranger&healers=0");
  await byTheClock(page);
  const thumbs = await Fingers.on(page, context);
  const { x, y } = await middle(page, "#attack");
  await thumbs.down(1, { x: x - 15, y });
  await thumbs.down(2, { x: x + 15, y });
  await thumbs.up(1);
  // Longer than a tap goes on.
  await ticks(page, 90);
  await expect(page.locator("#attack")).toHaveClass(/held/);
  const shoots = (): Promise<number> => world(page, (w) => w.heroes[0]!.attackCooldown);
  await world(page, (w) => void (w.heroes[0]!.attackCooldown = 0));
  await expect.poll(shoots).toBeGreaterThan(0);
  await thumbs.up(2);
  await expect(page.locator("#attack")).not.toHaveClass(/held/);
  await ticks(page, 90);
  await world(page, (w) => void (w.heroes[0]!.attackCooldown = 0));
  await ticks(page, 60);
  expect(await shoots()).toBe(0);
});

test("a tap on the stairs counts only with the stick and the attack free", async ({
  page,
  context,
}) => {
  test.skip(!chromium(), TWO);
  await begin(page, "?healers=0&floor=2");
  await byTheClock(page);
  const thumbs = await Fingers.on(page, context);
  await world(page, (w) => {
    setInterval(() => (w.enemies.length = 0), 5);
    Object.assign(w.heroes[0]!, { x: w.room.exit.x + 70, y: w.room.exit.y + 70 });
  });
  // The picture has followed the hero there.
  await ticks(page, 60);
  const from = await me(page);
  const tap = async (): Promise<void> => {
    const exit = await onPage(page, await world(page, ({ room }) => ({ ...room.exit })));
    await thumbs.tap(5, exit);
  };
  const gone = async (): Promise<number> => {
    const now = await me(page);
    return Math.hypot(now.x - from.x, now.y - from.y);
  };
  // A thumb at rest on the stick, then one on the attack, which has nobody to go to.
  await thumbs.down(0, THUMB);
  await tap();
  await ticks(page, 90);
  expect(await gone()).toBe(0);
  await thumbs.up(0);
  await thumbs.down(1, await middle(page, "#attack"));
  await tap();
  await ticks(page, 90);
  expect(await gone()).toBe(0);
  await thumbs.up(1);
  await tap();
  await expect.poll(gone).toBeGreaterThan(5);
});

test("the button with words says what is near and does it", async ({ page }) => {
  await begin(page, "?healers=0&floor=2");
  const use = page.locator("#use");
  // Where the party arrives, to the point: on some floors a step aside of it is in reach of the stairs.
  await world(
    page,
    (w) => void Object.assign(w.heroes[0]!, { x: w.room.up.x, y: w.room.up.y + 60 }),
  );
  await expect(use).toBeHidden();
  // The shrine: a flame over a stone.
  await world(page, (w) => {
    w.enemies.length = 0;
    const { x, y } = w.room.shrines[0]!;
    Object.assign(w.heroes[0]!, { x: x + 25, y: y + 20 });
  });
  await expect(use).toHaveText("Use the shrine");
  await use.tap();
  await expect(use).toBeHidden();
  await world(page, (w) => {
    w.enemies.length = 0;
    Object.assign(w.heroes[0]!, { x: w.room.exit.x + 30, y: w.room.exit.y + 20 });
  });
  await expect(use).toHaveText("Go down");
  await use.tap();
  // The next floor loads first: over a minute on a machine of GitHub's on a bad day.
  await expect(page.locator("#camp")).toBeVisible({ timeout: 3 * 60_000 });
});

test("the floorkeeper says what is left, and sells both of his maps once", async ({ page }) => {
  await begin(page, "?healers=0&floor=2");
  await page.evaluate(() => {
    const { couchScene: scene } = window as unknown as {
      couchScene: Scene & { keeperPlace(): Point };
    };
    const { x, y } = scene.keeperPlace();
    Object.assign(scene.world, { gold: 41 });
    Object.assign(scene.world.heroes[0]!, { x: x + 30, y: y + 20, health: 9999 });
  });
  const panel = page.locator("#keeper");
  await expect(panel).toContainText("Still on this floor:");
  await expect(panel).toContainText("It costs 5 gold.");
  const use = page.locator("#use");
  await expect(use).toHaveText("Buy the map");
  // The price has to be read first.
  await page.waitForTimeout(1200);
  await use.tap();
  await expect(panel).toContainText("It is all on your map.");
  expect(await world(page, (w) => w.gold)).toBe(36);
  // Then the button is for the next floor's.
  await expect(panel).toContainText("My map of the next floor costs 4 gold.");
  await expect(use).toHaveText("Buy the next map");
  await page.waitForTimeout(1200);
  await use.tap();
  await expect(panel).toContainText("You have my map of the next floor.");
  await expect(use).toBeHidden();
  expect(await world(page, (w) => w.gold)).toBe(32);
});

for (const name of ["the phone page", "the page of a computer"]) {
  test(`after the King one press goes down, and nothing runs out, on ${name}`, async ({
    page: phone,
    browser,
  }) => {
    let page = phone;
    if (name === "the phone page") await begin(page, "?healers=2&floor=10");
    else {
      const computer = { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 720 } };
      page = await (await browser.newContext(computer)).newPage();
      await page.goto(`${GAME}/?healers=2&floor=10`);
      await expect(page.locator("#party li")).toHaveCount(3);
    }
    await expect(page.locator("#loading")).toBeHidden();
    const summary = page.locator("#summary");
    // As it is when he falls.
    await world(
      page,
      (w) => void Object.assign(w, { result: 1, bossesBeaten: 4, deepest: 10, enemies: [] }),
    );
    await expect(summary).toContainText("One more shift?");
    await expect(summary.locator("button:visible")).toHaveText(["Go down", "End here"]);
    // Longer than it takes until a run that is over begins anew.
    await page.waitForTimeout(25_000);
    await expect(summary).toContainText("One more shift?");
    await summary.getByRole("button", { name: "Go down" }).click();
    await expect(summary).toBeHidden();
    await expect.poll(() => world(page, (w) => w.room.level)).toBe(11);
    // The healers come along.
    expect(await world(page, (w) => w.heroes.filter(Boolean).length)).toBe(3);
  });
}

test("nothing used beside the stairs up on floor 1 ends the run", async ({ page }) => {
  await begin(page, "?healers=0");
  await world(page, (w) => void Object.assign(w.heroes[0]!, { x: w.room.up.x, y: w.room.up.y }));
  // The same use as that of a tap on a thing beside them.
  await page.keyboard.press("e", { delay: 300 });
  await page.waitForTimeout(3000);
  expect(await world(page, (w) => [w.room.level, w.travel])).toEqual([1, 1]);
});

/** What must not overlap: all controls, with the hero in the middle. */
const CONTROLS = [
  ...["#bar .health", "#bar .resource", "#faces", "#place", "#help-hint", "#map-open", "#stick"],
  ...["#attack", "#use", ...[1, 2, 3, 4, 5, 6, 7].map(slot)],
];

for (const [width, height, side, bottom] of [
  // An iPhone SE has no notch; the newest have 62 points at the sides and a line below.
  [667, 375, 0, 0],
  [844, 390, 47, 21],
  [956, 440, 62, 21],
  [1180, 820, 0, 20],
] as const)
  for (const [hand, size, place, text] of [
    ["right", 0, 0, 0],
    ["left", 0, 0, 0],
    ["right", 1, 2, 1],
    ["left", 1, 1, 0],
    ["left", 1, 2, 1],
    ["right", 2, 2, 0],
  ] as const) {
    const wishes = [
      `${hand}-handed`,
      ["", "large", "small"][size],
      ["", "further in", "higher up"][place],
      text && "larger text",
    ].filter(Boolean);
    test(`no control is over another at ${width} by ${height}, ${wishes.join(", ")}`, async ({
      page,
      context,
    }) => {
      test.skip(!chromium(), "the notch needs Chromium's own tools");
      await page.setViewportSize({ width, height });
      const cdp = await context.newCDPSession(page);
      const insets = { left: side, right: side, bottom, top: 0 };
      await cdp.send("Emulation.setSafeAreaInsetsOverride" as never, { insets } as never);
      await page.addInitScript(
        ([h, touch]) => {
          localStorage.setItem("cc.hand", h);
          localStorage.setItem("cc.touch", touch);
        },
        [hand, JSON.stringify({ size, place, text })] as const,
      );
      await begin(page, "?class=cleric&healers=4&floor=2");
      // At the stairs, hurt, so that every control there is shows.
      await world(page, (w) => {
        const { exit } = w.room;
        w.enemies.length = 0;
        setInterval(() => (w.heroes[0]!.health = 30), 5);
        Object.assign(w.heroes[0]!, { x: exit.x + 30, y: exit.y + 25 });
      });
      await expect(page.locator("#use")).toBeVisible();
      await expect(page.locator(slot(POTION))).toBeVisible();
      // The longest of the floor's words: a few seconds in, the secrets are counted.
      await expect(page.locator("#secrets")).toContainText("Secrets found");
      const boxes = await page.evaluate(
        (all) =>
          all.map((name) => {
            const { x, y, right, bottom } = document.querySelector(name)!.getBoundingClientRect();
            return { name, x, y, right, bottom };
          }),
        CONTROLS,
      );
      const free = { x: side, y: 0, right: width - side, bottom: height };
      const hero = {
        ...{ name: "hero", x: width / 2 - 45, y: height / 2 - 80 },
        ...{ right: width / 2 + 45, bottom: height / 2 + 30 },
      };
      const all = [...boxes, hero];
      for (const [i, a] of all.entries()) {
        const inside =
          a.x >= free.x && a.y >= free.y && a.right <= free.right && a.bottom <= free.bottom;
        expect(inside, `${a.name} is on the screen and beside the notch`).toBe(true);
        for (const b of all.slice(i + 1)) {
          const gap = Math.max(b.x - a.right, a.x - b.right, b.y - a.bottom, a.y - b.bottom);
          // Round ones and arched ones: their corners are empty.
          const round = [a.name, b.name].every((n) => /attack|slots/.test(n));
          expect(gap, `${a.name} and ${b.name}`).toBeGreaterThanOrEqual(round ? -13 : 0);
        }
      }
      // Each is as large as a finger needs, and really takes the finger that lands in its middle.
      for (const name of [
        "#attack",
        "#use",
        "#help-hint",
        "#map-open",
        ...[1, 2, 3, 4, 5, 6, 7].map(slot),
      ]) {
        const { x, y, right, bottom } = boxes.find((box) => box.name === name)!;
        expect(Math.min(right - x, bottom - y), name).toBeGreaterThanOrEqual(44);
        const hit = await page.evaluate(
          ([sel, px, py]) =>
            document.elementFromPoint(px, py)?.closest("button") === document.querySelector(sel),
          [name, (x + right) / 2, (y + bottom) / 2] as const,
        );
        expect(hit, name).toBe(true);
      }
      // The thumbs are on the sides they were asked for.
      const middleOf = (name: string): number => {
        const { x, right } = boxes.find((box) => box.name === name)!;
        return (x + right) / 2;
      };
      expect(middleOf("#attack") > width / 2).toBe(hand === "right");
      expect(middleOf("#stick") < width / 2).toBe(hand === "right");
      await page.screenshot({ path: test.info().outputPath("controls.png") });
    });
  }

test("the pause turns the controls round for the left hand", async ({ page }) => {
  await begin(page, "?healers=0");
  const { x } = await middle(page, "#attack");
  await page.locator("#help-hint").tap();
  await ready(page, "#help");
  await expect(page.locator("#attack")).toBeHidden();
  await page.getByRole("button", { name: "Controls", exact: true }).tap();
  await page.getByRole("button", { name: "Left-handed: off" }).tap();
  await expect(page.getByRole("button", { name: "Left-handed: on" })).toBeVisible();
  await page.locator("#help .close").tap();
  expect((await middle(page, "#attack")).x).toBeCloseTo(844 - x, 0);
});

for (const [width, height, heroClass] of [
  [844, 390, "warrior"],
  [740, 360, "cleric"],
] as const) {
  test(`down the stairs and through every panel at ${width} by ${height}`, async ({ page }) => {
    // A long way through the game: 3 to 5 minutes on GitHub's machines, too near the usual limit.
    test.setTimeout(8 * 60_000);
    await page.setViewportSize({ width, height });
    await holdFresh(page);
    await begin(page, `?class=${heroClass}&healers=4&floor=2`);
    await expect(page.locator("#faces button")).toHaveCount(4);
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
    // The first tap marks a card, the second takes it.
    await card.tap();
    await expect(card).toHaveAttribute("aria-pressed", "true");
    await ticks(page, 10);
    expect(await picked()).toBe(-1);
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

    // The film of the boss: a tap meant for the fight does not bring the button that skips it, one a
    // moment later does.
    await world(page, (w) => {
      const { x, y } = w.room.arena!;
      for (const hero of w.heroes) if (hero) [hero.x, hero.y] = [x, y];
    });
    const skip = page.locator("#intro button");
    await expect(page.locator("#intro[data-fresh]")).toBeVisible();
    // It would be over before a slow machine has tapped three times.
    const film = await world(page, (w) => {
      const left = w.introTicks;
      return window.setInterval(() => void (w.introTicks = left), 5);
    });
    await page.locator("#intro").tap();
    await page.waitForTimeout(500);
    await expect(skip).toBeHidden();
    expect(await world(page, (w) => w.introTicks)).toBeGreaterThan(0);
    await ready(page, "#intro");
    await page.locator("#intro").tap();
    // It has come under the finger, so it waits a moment as well.
    await tapTooEarly(page, "#intro.asking", "button");
    expect(await world(page, (w) => w.introTicks)).toBeGreaterThan(0);
    await ready(page, "#intro");
    await page.evaluate((id) => window.clearInterval(id), film);
    await skip.tap();
    await expect(page.locator("#intro")).toBeHidden();

    // Defeat, and once more.
    await world(page, (w) => {
      for (const hero of w.heroes) if (hero) hero.health = 0;
    });
    const again = page.getByRole("button", { name: "Play again" });
    await tapTooEarly(page, "#summary", ".ways button:visible");
    await expect(again).toBeInViewport({ ratio: 1 });
    await ready(page, "#summary");
    await again.tap();
    await expect(page.locator("#summary")).toBeHidden();
    expect(await world(page, (w) => w.room.level)).toBe(2);
    // A new run, so the intro again.
    await skipIntro(page);
    await page.locator("#help-hint").tap();
    await ready(page, "#help");
    await page.getByRole("button", { name: "Change class, healers or floor" }).tap();
    await expect(page.locator("#phone-start [name=healers]:checked")).toHaveValue("4");
  });
}
