/** The run the app for gamers keeps on the device (docs/specs/solo-app.md, "Saving"). */
import { HeroClass } from "@couch-crawl/protocol";
import {
  Difficulty,
  EnemyType,
  FINAL_FLOOR,
  FOUNDRY_FIRST,
  HeroWays,
  RunResult,
  addEnemy,
  addHero,
  catchUp,
  createWorld,
  generateFloor,
  hashWorld,
  step,
  type World,
} from "@couch-crawl/sim";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Below } from "../src/below";
import { addHealers, botInputs } from "../src/bots";
import {
  RUN_STORE,
  RunKeeper,
  goOnWith,
  healersIn,
  savedRun,
  takeChosen,
  whenLeft,
  type SavedRun,
} from "../src/savedRun";

let stored: Map<string, string>;
let full: boolean;
let heard: Map<string, () => void>;
let page: { visibilityState: string };

beforeEach(() => {
  stored = new Map();
  full = false;
  heard = new Map();
  const addEventListener = (type: string, then: () => void): void => void heard.set(type, then);
  vi.stubGlobal("window", {
    addEventListener,
    localStorage: {
      getItem: (key: string) => stored.get(key) ?? null,
      removeItem: (key: string) => stored.delete(key),
      setItem: (key: string, value: string) => {
        if (full) throw new Error("QuotaExceededError");
        stored.set(key, value);
      },
    },
  });
  page = { visibilityState: "visible" };
  vi.stubGlobal("document", Object.assign(page, { addEventListener }));
});
afterEach(() => vi.unstubAllGlobals());

const play = (world: World, ticks: number): void => {
  const ways = new HeroWays();
  for (let i = 0; i < ticks; i++) step(world, botInputs(world, healersIn(world), ways));
};

/** A Ranger with two healers, among fiends that have woken up. */
function fight(level = 4): World {
  const world = createWorld(11, generateFloor(11, level));
  addHero(world, 0, HeroClass.Ranger);
  catchUp(world, world.heroes[0]!);
  addHealers(world, 2);
  world.spawnPacks = true;
  const { x, y } = world.room.spawn;
  for (const dx of [-60, 60]) addEnemy(world, EnemyType.Bramblet, x + dx, y + 40, 1000);
  play(world, 90);
  return world;
}

const found = (): SavedRun => {
  const run = savedRun();
  if (typeof run === "string") throw new Error(run);
  return run;
};

it("goes on in the middle of a fight as if it had never stopped", () => {
  const world = fight();
  expect(world.enemies.length).toBeGreaterThan(0);
  expect(savedRun()).toBe("none");
  expect(new RunKeeper(2).save(world)).toBe(true);
  const run = found();
  expect(run.choice).toEqual({ heroClass: "ranger", healers: 2, floor: 2, hard: false });
  expect(healersIn(run.world)).toEqual([1, 2]);
  expect(hashWorld(run.world)).toBe(hashWorld(world));
  play(world, 300);
  play(run.world, 300);
  expect(hashWorld(run.world)).toBe(hashWorld(world));
});

it("saves by itself at the start and on every new floor, and not in between", () => {
  const keeper = new RunKeeper(4);
  const world = fight();
  keeper.follow(world);
  const first = stored.get(RUN_STORE);
  expect(first).toBeDefined();
  play(world, 10);
  keeper.follow(world);
  expect(stored.get(RUN_STORE)).toBe(first);
  keeper.follow(fight(5));
  expect(found().world.room.level).toBe(5);
});

it.each([RunResult.Wiped, RunResult.Won])("ends the save with the run (%i)", (result) => {
  const keeper = new RunKeeper(4);
  const world = fight();
  keeper.follow(world);
  world.result = result;
  keeper.follow(world);
  expect(savedRun()).toBe("none");
  // Leaving the app at the summary brings nothing back.
  expect(keeper.save(world)).toBe(false);
  expect(savedRun()).toBe("none");
  // Playing again is a new run.
  keeper.follow(fight());
  expect(found().world.result).toBe(RunResult.None);
});

it("says that a save cannot be read, whatever is in it", () => {
  new RunKeeper(4).save(fight());
  const good = stored.get(RUN_STORE)!;
  const saved = JSON.parse(good) as { floor: number; world: { format: number } };
  const other = { ...saved, world: { ...saved.world, format: saved.world.format + 1 } };
  for (const bad of ["", "{", "null", "7", "{}", good.slice(0, -40), JSON.stringify(other)]) {
    stored.set(RUN_STORE, bad);
    expect(savedRun(), bad.slice(0, 20)).toBe("unreadable");
  }
});

it("does not go on without the hero of the one who plays", () => {
  const world = fight();
  world.heroes[0] = undefined;
  new RunKeeper(4).save(world);
  expect(savedRun()).toBe("unreadable");
});

it("begins on floor 1 when it is played again and the first floor is not known", () => {
  new RunKeeper(4).save(fight());
  const saved = JSON.parse(stored.get(RUN_STORE)!) as object;
  for (const floor of [undefined, 0, 11, 1.5, "4"]) {
    stored.set(RUN_STORE, JSON.stringify({ ...saved, floor }));
    expect(found().choice.floor).toBe(1);
  }
});

it("keeps the last save and says so when the device takes no more", () => {
  const keeper = new RunKeeper(4);
  const world = fight();
  keeper.save(world);
  const before = stored.get(RUN_STORE);
  full = true;
  expect(keeper.save(world)).toBe(false);
  expect(keeper.failed).toBe(true);
  expect(stored.get(RUN_STORE)).toBe(before);
  full = false;
  expect(keeper.save(world)).toBe(true);
  expect(keeper.failed).toBe(false);
});

it("says that a new run is not saved, and its death leaves the older save alone", () => {
  new RunKeeper(4).save(fight());
  const older = stored.get(RUN_STORE);
  const keeper = new RunKeeper(1);
  const world = fight(5);
  full = true;
  keeper.follow(world);
  expect(keeper.notice).toContain("not being saved");
  full = false;
  world.result = RunResult.Wiped;
  keeper.follow(world);
  expect(stored.get(RUN_STORE)).toBe(older);
  // The next run is saved again, takes its place and ends with its own death.
  const next = fight(5);
  keeper.follow(next);
  expect(keeper.notice).toBe("");
  expect(found().world.room.level).toBe(5);
  next.result = RunResult.Wiped;
  keeper.follow(next);
  expect(savedRun()).toBe("none");
});

it("ends the save of a run that goes on, also when the device takes no new one", () => {
  new RunKeeper(4).save(fight());
  const { world, choice } = found();
  const keeper = new RunKeeper(choice.floor, true);
  full = true;
  keeper.follow(world);
  world.result = RunResult.Wiped;
  keeper.follow(world);
  expect(savedRun()).toBe("none");
});

it("hands the chosen run to the game once", () => {
  expect(takeChosen()).toBeUndefined();
  const run: SavedRun = {
    choice: { heroClass: "ranger", healers: 2, floor: 1, hard: false },
    world: fight(),
    below: new Below(),
  };
  goOnWith(run);
  expect(takeChosen()).toBe(run);
  expect(takeChosen()).toBeUndefined();
});

it("goes on as hard as it began", () => {
  for (const [difficulty, hard] of [
    [Difficulty.Relaxed, false],
    [Difficulty.Normal, true],
  ] as const) {
    const world = fight();
    world.difficulty = difficulty;
    new RunKeeper(1).save(world);
    expect(found().choice.hard).toBe(hard);
    expect(found().world.difficulty).toBe(difficulty);
  }
});

it("hears that the app is left, and not that it comes back", () => {
  const left = vi.fn();
  whenLeft(left);
  heard.get("visibilitychange")!();
  expect(left).not.toHaveBeenCalled();
  page.visibilityState = "hidden";
  heard.get("visibilitychange")!();
  heard.get("pagehide")!();
  heard.get("blur")!();
  expect(left).toHaveBeenCalledTimes(3);
});

it("keeps the run while the player is asked about the hall below the King, and on down there", () => {
  const below = new Below();
  const keeper = new RunKeeper(4, false, below);
  const world = fight(FINAL_FLOOR);
  keeper.follow(world);
  Object.assign(world, { result: RunResult.Won, bossesBeaten: 4, deepest: FINAL_FLOOR });
  keeper.follow(world);
  // The app was closed over the offer: it is there again.
  const asked = found();
  expect(asked.world).toMatchObject({ result: RunResult.Won, bossesBeaten: 4 });
  expect(asked.below.offered(asked.world)).toBe(true);
  expect(keeper.save(world)).toBe(true);

  below.go(world);
  keeper.follow(world);
  for (let i = 0; i < 200; i++) step(world, new Map());
  keeper.follow(world);
  const kept = found();
  expect(kept.world.room.level).toBe(FOUNDRY_FIRST);
  expect(kept.below.canReturn({ ...kept.world, result: RunResult.Wiped })).toBe(true);

  world.result = RunResult.Wiped;
  keeper.follow(world);
  expect(savedRun()).toBe("none");
  // The next try is a run like any other.
  keeper.follow(below.again(world));
  expect(found().world.result).toBe(RunResult.None);
});

it("ends the save once the player has had enough", () => {
  const below = new Below();
  const keeper = new RunKeeper(4, false, below);
  const world = fight(FINAL_FLOOR);
  Object.assign(world, { result: RunResult.Won, bossesBeaten: 4, deepest: FINAL_FLOOR });
  keeper.follow(world);
  expect(found().world.result).toBe(RunResult.Won);
  below.stay(world);
  keeper.follow(world);
  expect(savedRun()).toBe("none");
  expect(keeper.save(world)).toBe(false);
});
