import { describe, expect, it } from "vitest";
import {
  Shrine,
  addEnemy,
  addHero,
  createWorld,
  generateFloor,
  secretFound,
  shrineUsed,
  standingShrines,
  step,
  type SecretKind,
  type World,
} from "@couch-crawl/sim";
import { MIXED, playRun } from "./balance";
import { FloorPlan, PROFILES, newBot, type PlanOptions } from "./bots";
import { SECRET_TICKS } from "./secretBots";

const SECOND = 60;

/** A floor of a run with its packs beaten already, and the party at the top of the stairs. */
function emptied(seed: number, level: number, players: number): World {
  const world = createWorld(seed, generateFloor(seed * 100 + level, level));
  world.spawnPacks = true;
  world.packsSpawned.fill(true);
  for (let i = 0; i < players; i++) addHero(world, i, MIXED[i % 3]);
  return world;
}

function plan(world: World, more: Partial<PlanOptions>): FloorPlan {
  const players = world.heroes.filter(Boolean).length;
  const bots = world.heroes.map((_, i) => newBot(world.seed * 131 + i + 1));
  const profile = PROFILES["casual"]!;
  return new FloorPlan(world, bots, { players, profile, route: "full", ...more });
}

/** Steps until the secret is found or the party has left; the seconds it took. */
function solve(world: World, bots: FloorPlan): number {
  let ticks = 0;
  while (ticks < 2 * SECRET_TICKS && !secretFound(world) && world.clearedTicks === 0) {
    step(world, bots.inputs());
    ticks++;
  }
  return ticks / SECOND;
}

describe("bots that look for the floor secrets", () => {
  // Criterion 10 of docs/specs/secrets.md, without the fights before.
  for (const players of [1, 6, 10]) {
    it(`solve all nine of a run with ${players}`, { timeout: 120_000 }, () => {
      const kinds = new Set<SecretKind>();
      let whole = 0;
      for (let seed = 1; seed <= 10; seed++) {
        let found = 0;
        for (let level = 1; level <= 9; level++) {
          const world = emptied(seed, level, players);
          solve(world, plan(world, { hunt: true }));
          if (!secretFound(world)) continue;
          found++;
          kinds.add(world.room.secret!.kind);
        }
        if (found === 9) whole++;
      }
      expect(whole).toBeGreaterThanOrEqual(9);
      expect([...kinds].sort()).toEqual(["barrels", "lamps", "stones", "wall"]);
    });
  }

  it("leave by the stairs once it is solved, and pass it by when not told to look", () => {
    const world = emptied(1, 1, 6);
    const bots = plan(world, { hunt: true });
    solve(world, bots);
    expect(secretFound(world)).toBe(true);
    for (let t = 0; t < 120 * SECOND && world.clearedTicks === 0; t++) step(world, bots.inputs());
    expect(world.clearedTicks).toBeGreaterThan(0);

    const other = emptied(1, 1, 6);
    solve(other, plan(other, {}));
    expect(secretFound(other)).toBe(false);
    expect(other.clearedTicks).toBeGreaterThan(0);
  });

  it("wait until the packs are done", () => {
    const world = emptied(1, 1, 6);
    world.packsSpawned[0] = false;
    const bots = plan(world, { hunt: true });
    bots.inputs();
    expect(bots.goal).toEqual(world.room.packs[0]);
    world.packsSpawned[0] = true;
    bots.inputs();
    expect(bots.goal).toEqual(world.room.secret!.chamber);
  });

  it("do not leave from a fight beside the stairs before they have looked", () => {
    const world = emptied(1, 1, 1);
    const { exit } = world.room;
    Object.assign(world.heroes[0]!, { x: exit!.x, y: exit!.y });
    addEnemy(world, 1, exit!.x + 60, exit!.y, 5000);
    const bots = plan(world, { hunt: true });
    for (let t = 0; t < 5 * SECOND; t++) step(world, bots.inputs());
    expect(world.enemies.some((e) => e.health > 0)).toBe(true);
    expect(world.clearedTicks).toBe(0);
    expect(world.room.level).toBe(1);
  });

  it("give up after a while and go on", () => {
    const world = emptied(1, 1, 6);
    // As if it could not be solved.
    Object.defineProperty(world.secret, "ring", { get: () => false, set: () => {} });
    const bots = plan(world, { hunt: true });
    for (let t = 0; t < 2 * SECRET_TICKS && world.clearedTicks === 0; t++) {
      step(world, bots.inputs());
    }
    expect(bots.secretTicks).toBe(SECRET_TICKS);
    expect(world.clearedTicks).toBeGreaterThan(0);
  });
});

describe("bots that take shrines", () => {
  /** The middle of a chamber (floor.ts: 16 cells of 20); its shrine is north, south or west of it. */
  const middleOf = (at: { x: number; y: number }): { x: number; y: number } => ({
    x: Math.floor(at.x / 320) * 320 + 170,
    y: Math.floor(at.y / 320) * 320 + 170,
  });

  const beside = (players: number, shrines: boolean): World => {
    const world = emptied(1, 1, players);
    step(world, new Map());
    const [shrine] = standingShrines(world);
    for (const hero of world.heroes) if (hero) Object.assign(hero, middleOf(shrine!));
    const bots = plan(world, { shrines });
    for (let t = 0; t < 10 * SECOND; t++) step(world, bots.inputs());
    return world;
  };

  it("take one that is near, one hero to a shrine", () => {
    for (const players of [1, 6]) {
      const world = beside(players, true);
      expect(shrineUsed(world, 0)).toBe(true);
      expect(world.heroes.filter((h) => h && h.shrine !== Shrine.None)).toHaveLength(1);
    }
  });

  it("leave them alone when told to", () => {
    expect(shrineUsed(beside(6, false), 0)).toBe(false);
  });

  it("wait until the pack there is beaten", () => {
    // Not every chamber has a pack: the first floor whose shrine stands beside one.
    let [world, pack] = [emptied(1, 1, 1), -1];
    for (let seed = 1; pack < 0 && seed < 20; seed++) {
      world = emptied(seed, 1, 1);
      step(world, new Map());
      const [at] = standingShrines(world);
      pack = world.room.packs.findIndex((p) => Math.hypot(p.x - at!.x, p.y - at!.y) <= 200);
    }
    const [shrine] = standingShrines(world);
    expect(pack).toBeGreaterThanOrEqual(0);
    world.packsSpawned[pack] = false;
    Object.assign(world.heroes[0]!, { x: shrine!.x, y: shrine!.y });
    const bots = plan(world, { shrines: true });
    expect(bots.inputs().get(0)!.buttons).toBe(0);
    world.packsSpawned[pack] = true;
    expect(bots.inputs().get(0)!.buttons | bots.inputs().get(0)!.buttons).not.toBe(0);
  });
});

describe("a run with secrets and shrines", () => {
  it("is the same every time", { timeout: 120_000 }, () => {
    // Given up on floor 1: nobody gets further in so little time.
    const options = {
      players: 1,
      floor: 2,
      profile: PROFILES["casual"]!,
      route: "full",
      limit: 240,
      hunt: true,
      shrines: true,
    } as const;
    expect(playRun(options)).toEqual(playRun(options));
  });
});
