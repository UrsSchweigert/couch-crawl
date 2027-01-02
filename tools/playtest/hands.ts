/**
 * Plays the real game page from the yard to the first boss with the keyboard alone, or with the
 * mouse alone: a brain of the playtests decides, and what it wants is done with key presses or with
 * clicks that the browser itself makes. It shows that every step can be done that way; how it feels
 * to a person it cannot show.
 *
 * `npx tsx tools/playtest/hands.ts keys|mouse`, with the game's dev server running. `GAME_URL`,
 * `CHROMIUM` (path of a browser), `SEED` and `SHOTS=<folder>` are optional.
 */
import { chromium, type Page } from "@playwright/test";
import { Button } from "@couch-crawl/protocol";

const how = process.argv[2] === "mouse" ? "mouse" : "keys";
const GAME = process.env.GAME_URL ?? "http://localhost:5173";
const SEED = process.env.SEED ?? "7";
const MINUTES = 45;
const BOTS = 3;

interface Want {
  level: number;
  tick: number;
  result: number;
  health: number;
  packs: string;
  boss: number | undefined;
  exitOpen: boolean;
  camp: boolean;
  /** Which way on the screen; none: stand still. */
  way: [number, number] | undefined;
  attack: boolean;
  /** Buttons pressed since the last look. */
  pressed: number;
  /** Places in the window: ahead, the nearest fiend, and what can be used. */
  ahead: [number, number];
  foe: [number, number] | undefined;
  use: [number, number] | undefined;
  at: string;
  /** For the log: where the hero is, and where the brain wants to go. */
  about: string;
}

/** In the page: asks the brain once a tick. Text, so that no tool rewrites it for Node. */
const BRAIN = `(async () => {
  const { FloorPlan, PROFILES, newBot } = await import("/@fs${process.cwd()}/tools/playtest/bots.ts");
  const scene = window.couchScene;
  const bots = Array.from({ length: 10 }, (_, i) => newBot(i + 1));
  const profile = PROFILES.practised;
  let plan, room, input, pressed = 0;
  const collect = scene.collectInputs.bind(scene);
  scene.collectInputs = () => {
    const { world } = scene;
    const inputs = collect();
    if (world.campTicks > 0 || world.clearedTicks > 0) { input = undefined; return inputs; }
    if (room !== world.room || !plan) {
      room = world.room;
      const players = world.heroes.filter(Boolean).length;
      plan = new FloorPlan(world, bots, { players, profile, route: "full", shrines: true });
    }
    input = plan.inputs().get(0);
    pressed |= input?.buttons ?? 0;
    return inputs;
  };
  const at = (x, y, up = 0) => {
    const { worldView: v } = scene.cameras.main;
    const box = scene.game.canvas.getBoundingClientRect();
    return [box.left + (((x - y) * 2 - v.x) / v.width) * box.width,
            box.top + ((x + y - up - v.y) / v.height) * box.height];
  };
  window.want = () => {
    const { world } = scene;
    const hero = world.heroes[0];
    const off = (p) => Math.hypot(p.x - hero.x, p.y - hero.y);
    const near = (all) => [...all].sort((a, b) => off(a) - off(b))[0];
    const { stickX = 0, stickY = 0, buttons = 0 } = input ?? {};
    const moves = Math.hypot(stickX, stickY) > 0.1;
    const foe = near(world.enemies.filter((e) => e.health > 0 && !e.immune && e.state !== 0));
    const doors = (world.room.doors ?? []).map((d) => ({ x: d.x, y: d.y }));
    const use = near([world.room.exit, ...(world.room.shrines ?? []), ...doors].filter(Boolean));
    const said = pressed;
    pressed = 0;
    const boss = world.enemies.find((e) => e.maxHealth > 1000 || world.room.arena?.bosses.includes(e.type));
    return {
      level: world.room.level ?? 0, tick: world.tick, result: world.result, health: hero.health,
      packs: world.packsSpawned.filter(Boolean).length + "/" + world.room.packs.length,
      boss: boss?.health, exitOpen: world.exitOpen, camp: world.campTicks > 0,
      way: moves ? [stickX - stickY, (stickX + stickY) / 2] : undefined,
      attack: (buttons & 1) !== 0 || (said & 1) !== 0, pressed: said,
      ahead: at(hero.x + stickX * 90, hero.y + stickY * 90),
      foe: foe && at(foe.x, foe.y, 24), use: use && at(use.x, use.y),
      at: Math.round(hero.x) + "," + Math.round(hero.y),
      about: [hero, plan?.goal].map((p) => p && Math.round(p.x) + "," + Math.round(p.y)).join(" to "),
    };
  };
})()`;

const KEYS: readonly (readonly [number, string])[] = [
  [Button.Skill1, "Digit1"],
  [Button.Skill2, "Digit2"],
  [Button.Skill3, "Digit3"],
  [Button.Skill4, "Digit4"],
  [Button.Skill5, "Digit5"],
  [Button.Dodge, "ShiftLeft"],
  [Button.Potion, "KeyQ"],
  [Button.Use, "KeyE"],
];

/** Only keys: the four ways in eight directions, Space, and the rest as taps. */
class Keyboard {
  private readonly held = new Set<string>();
  readonly used = new Set<string>();
  constructor(private readonly page: Page) {}

  private async tap(code: string): Promise<void> {
    this.used.add(code);
    await this.page.keyboard.press(code);
  }

  async begin(): Promise<void> {
    await this.tap("KeyX");
    for (let i = 0; i < BOTS; i++) await this.tap("KeyB");
  }

  async camp(): Promise<void> {
    await this.hold(new Set());
    await this.tap("Digit1");
    await this.page.waitForTimeout(400);
    await this.tap("Digit0");
  }

  async play(want: Want): Promise<void> {
    const keys = new Set<string>();
    if (want.way) {
      const [x, y] = want.way;
      const eighth = Math.round(Math.atan2(y, x) / (Math.PI / 4));
      const [dx, dy] = [Math.cos((eighth * Math.PI) / 4), Math.sin((eighth * Math.PI) / 4)];
      if (dx > 0.1) keys.add("KeyD");
      if (dx < -0.1) keys.add("KeyA");
      if (dy > 0.1) keys.add("KeyS");
      if (dy < -0.1) keys.add("KeyW");
    }
    if (want.attack) keys.add("Space");
    await this.hold(keys);
    for (const [button, code] of KEYS) if (want.pressed & button) await this.tap(code);
  }

  private async hold(keys: ReadonlySet<string>): Promise<void> {
    for (const code of this.held) {
      if (keys.has(code)) continue;
      this.held.delete(code);
      await this.page.keyboard.up(code);
    }
    for (const code of keys) {
      if (this.held.has(code)) continue;
      this.held.add(code);
      this.used.add(code);
      await this.page.keyboard.down(code);
    }
  }
}

const SLOTS = [
  ...[Button.Skill1, Button.Skill2, Button.Skill3, Button.Skill4, Button.Skill5],
  ...[Button.Potion, Button.Dodge],
];

/** Only the mouse: the button held to steer, clicks on fiends, stairs and the skills below. */
class Mouse {
  private down = false;
  private was = "";
  private still = 0;
  readonly used = new Set<string>();
  constructor(private readonly page: Page) {}

  private async click(selector: string): Promise<void> {
    await this.release();
    const button = this.page.locator(selector).first();
    // Gone or used meanwhile, as it happens to people too.
    const done = await button.click({ timeout: 1500 }).then(
      () => true,
      () => false,
    );
    if (done) this.used.add(selector);
  }

  private async release(): Promise<void> {
    if (this.down) await this.page.mouse.up();
    this.down = false;
  }

  async begin(): Promise<void> {
    await this.click("#practice .skip");
    await this.click("#help-hint");
    await this.click("#help .options button");
    await this.click("#help .close");
  }

  async camp(): Promise<void> {
    await this.click("#camp .cards button:enabled");
    await this.click("#camp .done:enabled");
  }

  async play(want: Want): Promise<void> {
    const slot = SLOTS.findIndex((button) => want.pressed & button);
    if (slot >= 0) await this.click(`#bar .slots button:nth-child(${slot + 1})`);
    if (want.pressed & Button.Use && want.use) await this.at(want.use, "stairs or shrine");
    else if (want.attack && want.foe) await this.at(want.foe, "fiend");
    else if (want.way) {
      await this.page.mouse.move(...want.ahead);
      // Pressed on a door, the button is no longer held for the game: press again, as people do.
      this.still = want.at === this.was ? this.still + 1 : 0;
      this.was = want.at;
      if (this.still > 12) await this.release();
      if (!this.down) await this.page.mouse.down();
      this.down = true;
      this.used.add("held to walk");
    } else if (this.down) {
      // At the own feet: stand still.
      await this.at(want.ahead, "own feet");
    }
  }

  private async at(place: [number, number], what: string): Promise<void> {
    await this.release();
    await this.page.mouse.click(...place);
    this.used.add(what);
  }
}

const browser = await chromium.launch({
  ...(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {}),
});
const page = await (await browser.newContext({ viewport: { width: 1100, height: 700 } })).newPage();
const errors: string[] = [];
page.on("pageerror", (error) => errors.push(error.message));
await page.addInitScript(() => localStorage.setItem("cc.sharp", "0"));
const healers = how === "mouse" ? `&healers=${BOTS}` : "";
await page.goto(`${GAME}/?lights=off&seed=${SEED}${healers}`);
await page.locator("#prologue button").click({ timeout: 120_000 });
await page.locator("#welcome button").click();
await page.locator("#practice").waitFor();
await page.evaluate(BRAIN);
const hand = how === "mouse" ? new Mouse(page) : new Keyboard(page);
await hand.begin();

const begun = Date.now();
let last = "";
let told = 0;
let met = false;
let end = "out of time";
while (Date.now() - begun < MINUTES * 60_000) {
  const want = (await page.evaluate("window.want()")) as Want;
  const { level, packs, boss, exitOpen, camp } = want;
  const now = `floor ${level}, packs ${packs}, stairs ${exitOpen ? "open" : "shut"}${camp ? ", camp" : ""}`;
  if (now !== last) {
    const seconds = Math.round((Date.now() - begun) / 1000);
    console.log(`${seconds} s, tick ${want.tick}: ${now}, health ${want.health}`);
    if (process.env.SHOTS && last.slice(0, 8) !== now.slice(0, 8))
      await page.screenshot({ path: `${process.env.SHOTS}/${how}-floor-${level}.png` });
  }
  last = now;
  if (level === 3 && boss !== undefined) {
    if (!met && process.env.SHOTS)
      await page.screenshot({ path: `${process.env.SHOTS}/${how}-boss.png` });
    met = true;
  }
  if (want.result !== 0) {
    end = "the party was beaten";
    break;
  }
  if (level === 3 && met && exitOpen) {
    end = "the first boss is beaten";
    break;
  }
  if (Date.now() - told > 30_000) {
    told = Date.now();
    const { tick, health, way, attack, about } = want;
    console.log(`  tick ${tick}, health ${health}, at ${about}, way ${way}, attack ${attack}`);
  }
  if (camp) await hand.camp();
  else await hand.play(want);
  await page.waitForTimeout(40);
}
if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${how}-end.png` });
console.log(`${how}: ${end}; boss met: ${met}; used: ${[...hand.used].sort().join(", ")}`);
if (errors.length > 0) console.log("errors:", errors);
await browser.close();
process.exitCode = end === "the first boss is beaten" ? 0 : 1;
