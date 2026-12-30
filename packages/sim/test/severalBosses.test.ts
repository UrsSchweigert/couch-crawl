/**
 * Several bosses in one arena (docs/specs/foundry.md). No floor of the game has that yet, so here
 * floors 3 and 10 get more of them than they are made with.
 */
import { HeroClass } from "@couch-crawl/protocol";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ALL_BOSSES,
  ALL_INTROS,
  DropKind,
  EnemyState,
  EnemyType,
  RunResult,
  bossAwake,
  generateFloor,
  hallNews,
  hallOf,
  hallState,
  hashWorld,
  intervene,
  interventionTarget,
  isBoss,
  loneBoss,
  packWorld,
  resumeRun,
  saveRun,
  step,
  unpackWorld,
  type World,
} from "../src/index";
import { bossWorld, think } from "./bossBots";
import { guard } from "../../../tools/playtest/bots";

const { Clapper, Morel, Hog, King } = EnemyType;
const cast = vi.hoisted(() => new Map<number, number[]>());
vi.mock("../src/floor", async (original) => {
  const real = await original<typeof import("../src/floor")>();
  return {
    ...real,
    generateFloor: (seed: number, level?: number) => {
      const room = real.generateFloor(seed, level);
      const bosses = cast.get(level ?? 1);
      return bosses ? { ...room, arena: { ...room.arena!, bosses } } : room;
    },
  };
});
afterEach(() => cast.clear());

const ALL_FOUR = [Clapper, Morel, Hog, King];
function several(level: number, bosses: number[], heroes = 4): World {
  cast.set(level, bosses);
  const world = bossWorld(level, heroes);
  world.intros = ALL_INTROS;
  return world;
}
/** Everybody by the wall, where the stairs are. */
const outside = ({ heroes, room }: World): void => {
  for (const hero of heroes) if (hero) Object.assign(hero, { x: room.up!.x, y: room.up!.y + 40 });
};
/** Those still there, without the fiends they have called. */
const left = (world: World): number[] =>
  world.enemies.filter((e) => isBoss(e.type)).map((e) => e.type);
const find = (world: World, type: number) => world.enemies.find((e) => e.type === type);
const stateOf = (world: World, type: number) =>
  world.bosses[world.room.arena!.bosses.indexOf(type)]!;
const idle = (world: World, ticks = 1): void => {
  for (let t = 0; t < ticks; t++) {
    guard(world);
    step(world, new Map());
  }
};
/** Awake, and none of them begins anything by itself. */
function awake(level: number, bosses: number[], heroes = 4): World {
  const world = several(level, bosses, heroes);
  // For one alone there would be a film.
  world.intros = 0;
  idle(world, 40);
  for (const boss of world.bosses) boss.wait = 1e6;
  return world;
}
/** This one begins the attack of this number of its cycle in the next tick. */
const strike = (world: World, type: number, at: number): void => {
  Object.assign(stateOf(world, type), { step: at, wait: 1 });
  Object.assign(find(world, type)!, { state: EnemyState.Walk, stateTicks: 0 });
};
/** From one blow to the end of its fall. */
const fell = (world: World, type: number, ticks = 1): void => {
  Object.assign(find(world, type)!, { health: 0 });
  idle(world, ticks);
};

describe("several bosses in one arena", () => {
  it("sleep apart, the King in the middle, and are put there once", () => {
    const world = several(10, ALL_FOUR);
    outside(world);
    idle(world, 30);
    expect(world.enemies.map((e) => e.type)).toEqual(ALL_FOUR);
    expect(world.bosses.map((b) => b.id)).toEqual(world.enemies.map((e) => e.id));
    expect(world.enemies.every((e) => e.state === EnemyState.Asleep)).toBe(true);
    const { x, y } = world.room.arena!;
    expect(find(world, King)).toMatchObject({ x, y });
    for (const a of world.enemies) {
      for (const b of world.enemies) {
        if (a !== b) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(250);
      }
    }
    expect(world.bosses.map((b) => !!b.hall)).toEqual([false, false, false, true]);
    expect(bossAwake(world)).toBeUndefined();
  });

  it("wake together, without the introduction of a single one", () => {
    const world = several(10, ALL_FOUR);
    const { arena } = world.room;
    outside(world);
    for (const slot of [0, 1])
      Object.assign(world.heroes[slot]!, { x: arena!.x, y: arena!.y + 90 });
    idle(world, 5);
    expect(world.enemies.every((e) => e.state === EnemyState.Asleep)).toBe(true);
    Object.assign(world.heroes[2]!, { x: arena!.x, y: arena!.y + 90 });
    idle(world);
    expect(world.enemies.some((e) => e.state === EnemyState.Asleep)).toBe(false);
    expect([world.introTicks, world.introsSeen, loneBoss(arena)]).toEqual([0, 0, undefined]);
    expect(world.bosses.map((b) => b.scaledFor)).toEqual([3, 3, 3, 3]);
    expect(bossAwake(world)).toBe(find(world, Clapper));
  });

  it("throw circles that count each for themselves, also in the same tick", () => {
    const world = awake(10, ALL_FOUR);
    // Each its tenth: with the number of the attack alone a hero would be hurt once.
    for (const type of [Clapper, Morel, Hog]) strike(world, type, 9);
    idle(world);
    const volleys = [...new Set(world.shots.map((s) => s.volley))];
    expect(volleys.length).toBe(3);
    const rings = volleys.map((volley) => world.shots.find((s) => s.volley === volley)!);
    const hero = world.heroes[0]!;
    const cost = (of: number): number => {
      const copy = structuredClone({ ...rings[of]! });
      Object.assign(copy, { x: hero.x, y: hero.y, fuse: 1 });
      world.shots = [copy];
      hero.health = 200;
      step(world, new Map());
      return 200 - hero.health;
    };
    world.enemies = [];
    const each = [0, 1, 2].map(cost);
    world.shots = rings.map((s) => ({ ...s, x: hero.x, y: hero.y, fuse: 1 }));
    hero.health = 200;
    step(world, new Map());
    expect(Math.min(...each)).toBeGreaterThan(0);
    expect(200 - hero.health).toBe(Math.min(each[0]! + each[1]! + each[2]!, 200));
  });

  it("go one by one: what one threw goes along, and the others fight on", () => {
    const world = awake(10, ALL_FOUR);
    strike(world, Clapper, 0);
    strike(world, Hog, 4);
    strike(world, Morel, 2);
    idle(world);
    // Nobody's: spat by a fiend.
    world.shots.push({ id: 999, x: 90, y: 90, fuse: 50, targetSlot: -1, power: 100 });
    const { beaten, stood } = { beaten: world.bossesBeaten, stood: world.shots.length };
    expect(stood).toBe(4);
    fell(world, Hog);
    expect(world.shots.length).toBe(3);
    expect(world.shots.map((s) => s.radius)).toEqual([140, 120, undefined]);
    idle(world, 30);
    expect(find(world, Hog)).toBeUndefined();
    expect([world.result, world.bossesBeaten]).toEqual([RunResult.None, beaten]);
    expect(left(world)).toEqual([Clapper, Morel, King]);
    expect(world.enemies.every((e) => e.health > 0)).toBe(true);
    expect(world.bosses.length).toBe(4);
    // The numbers of the others stay their own, though one is gone.
    strike(world, King, 1);
    idle(world);
    expect(world.shots.at(-1)!.volley! % 4).toBe(3);
  });

  it("take the bell along only with the one who rings it", () => {
    const bell = (world: World) => world.shots.filter((s) => s.bell).length;
    for (const [who, hanging] of [
      [Morel, 1],
      [Clapper, 0],
    ] as const) {
      const world = awake(10, ALL_FOUR);
      strike(world, Clapper, 2);
      idle(world);
      expect(bell(world)).toBe(1);
      fell(world, who);
      expect(bell(world)).toBe(hanging);
    }
  });

  it("lose the puzzle with the King, and only his circles when his shield goes down", () => {
    const world = awake(10, ALL_FOUR);
    strike(world, Clapper, 0);
    strike(world, King, 1);
    idle(world);
    expect(world.shots.length).toBe(2);
    const hall = hallOf(world)!;
    Object.assign(hall, { puzzle: 5, done: hall.need });
    idle(world);
    expect(hall.window).toBeGreaterThan(0);
    expect(find(world, King)!.immune).toBe(false);
    expect(world.shots.map((s) => s.radius)).toEqual([140]);

    expect(hallState(world)).toBeDefined();
    fell(world, King, 30);
    expect([hallOf(world), hallState(world)]).toEqual([undefined, undefined]);
    expect(left(world)).toEqual([Clapper, Morel, Hog]);
    expect(world.result).toBe(RunResult.None);
    // The run is saved without him, too.
    const back = unpackWorld(JSON.parse(JSON.stringify(packWorld(world))))!;
    expect(hashWorld(back)).toBe(hashWorld(world));
  });

  it("tell the pages that the puzzle is over once the King has fallen before the others", () => {
    const world = several(10, ALL_FOUR);
    outside(world);
    idle(world, 5);
    expect(hallNews(world)).toBeUndefined();
    const fight = awake(10, ALL_FOUR);
    expect(hallNews(fight)).toEqual(hallState(fight));
    fell(fight, King);
    expect(hallNews(fight)).toMatchObject({ puzzle: 0, until: 0, plates: [], embers: [] });
    for (const type of [Clapper, Morel, Hog]) fell(fight, type);
    // Decided: nothing more to tell, as in the last hall.
    expect([fight.result, hallNews(fight)]).toEqual([RunResult.Won, undefined]);
    const alone = awake(10, [King]);
    fell(alone, King);
    expect(hallNews(alone)).toBeUndefined();
    expect(hallNews(awake(3, [Clapper, Morel]))).toBeUndefined();
  });

  it("are weakened together, those who stand, and counted apart from before", () => {
    const world = awake(10, ALL_FOUR);
    // All that could be had against each on the way: here it neither helps nor counts.
    world.interventions = [2, 1, 0, 2];
    fell(world, King, 30);
    const health = () => [Clapper, Morel, Hog].map((type) => find(world, type)!.maxHealth);
    const full = health();
    find(world, Hog)!.health = Math.round(full[2]! / 2);
    expect(interventionTarget(world)).toEqual({ type: ALL_BOSSES, left: 2 });
    expect(intervene(world)).toEqual({ type: ALL_BOSSES, left: 1 });
    expect(health()).toEqual(full.map((most) => Math.round(most * 0.75)));
    expect(find(world, Hog)!.health / find(world, Hog)!.maxHealth).toBeCloseTo(0.5, 2);
    expect([Clapper, Morel, Hog].map((type) => find(world, type)!.power)).toEqual([75, 75, 75]);
    expect(intervene(world)).toEqual({ type: ALL_BOSSES, left: 0 });
    expect(health().map((most, i) => Math.abs(most - full[i]! / 2) <= 1)).toEqual([
      ...[true, true, true],
    ]);
    expect(intervene(world)).toBeUndefined();
    expect([world.interventions, world.interventionsTogether]).toEqual([[2, 1, 0, 2], 2]);
    for (const type of [Clapper, Morel]) fell(world, type, 30);
    expect(interventionTarget(world)?.type).toBe(ALL_BOSSES);
    find(world, Hog)!.health = 0;
    expect(interventionTarget(world)).toBeUndefined();
    idle(world);
    expect(interventionTarget(world)).toBeUndefined();
  });

  it("are weakened while they sleep and before they are there, and it lasts", () => {
    const world = several(10, ALL_FOUR);
    outside(world);
    expect(intervene(world)?.left).toBe(1);
    idle(world, 5);
    expect(world.enemies.map((e) => e.power)).toEqual([75, 75, 75, 75]);
    expect(intervene(world)?.left).toBe(0);
    expect(world.enemies.map((e) => e.power)).toEqual([50, 50, 50, 50]);
    const { x, y } = world.room.arena!;
    for (const hero of world.heroes) Object.assign(hero ?? {}, { x, y: y + 90 });
    idle(world, 2);
    const full = awake(10, ALL_FOUR);
    for (const type of ALL_FOUR) {
      const share = find(world, type)!.maxHealth / find(full, type)!.maxHealth;
      expect(share).toBeCloseTo(0.5, 2);
    }
    // In the hash, in a run saved at any moment and in one kept from the stairs.
    const hash = hashWorld(world);
    const back = unpackWorld(JSON.parse(JSON.stringify(packWorld(world))))!;
    expect([back.interventionsTogether, hashWorld(back)]).toEqual([2, hash]);
    world.interventionsTogether = 1;
    expect(hashWorld(world)).not.toBe(hash);
    expect(resumeRun(saveRun(world, -1), world, []).interventionsTogether).toBe(1);
  });

  it("are beaten when the last has fallen, in whatever order", () => {
    for (const order of [ALL_FOUR, [...ALL_FOUR].reverse()]) {
      const world = awake(10, ALL_FOUR);
      order.forEach((type, i) => {
        expect(world.result).toBe(RunResult.None);
        fell(world, type, i < 3 ? 25 : 1);
      });
      expect([world.result, world.bossesBeaten]).toEqual([RunResult.Won, 4]);
    }
  });

  it("open the stairs and leave their gear once, also when they fall in the same tick", () => {
    const gear = (world: World): number =>
      world.drops.filter((d) => d.kind === DropKind.Gear).length;
    const one = awake(3, [Clapper]);
    fell(one, Clapper);
    const world = awake(3, [Clapper, Morel]);
    // Their share is only for those who are near.
    for (const hero of world.heroes) if (hero) hero.y -= 200;
    find(world, Clapper)!.health = 0;
    expect(world.exitOpen).toBe(false);
    fell(world, Morel);
    expect([world.bossesBeaten, world.exitOpen]).toEqual([1, true]);
    expect([gear(world), gear(one)]).toEqual([8, 8]);
    expect(interventionTarget(world)).toBeUndefined();

    // The run kept at that moment goes on below, as after a single one.
    const saved = saveRun(world);
    const party = [{ slot: 0, heroClass: HeroClass.Warrior, kept: saved.heroes[0] }];
    const next = resumeRun(saved, world, party);
    expect([next.room.level, next.bossesBeaten, next.bosses]).toEqual([4, 1, []]);
  });

  it(
    "can be saved in any moment of the fight, and it goes on the same",
    { timeout: 60_000 },
    () => {
      const open = several(10, ALL_FOUR);
      let closed = open;
      for (let t = 0; t < 2400; t++) {
        if (t % 97 === 0) {
          const text = JSON.stringify(packWorld(closed));
          closed = unpackWorld(JSON.parse(text))!;
          expect(closed, `tick ${t}`).toBeDefined();
          expect(JSON.stringify(packWorld(closed))).toBe(text);
        }
        if (t === 1500) for (const w of [open, closed]) find(w, Morel)!.health = 0;
        const inputs = new Map(open.heroes.flatMap((h) => (h ? [[h.slot, think(open, h)]] : [])));
        for (const world of [open, closed]) {
          guard(world);
          step(world, inputs);
        }
        if (hashWorld(closed) !== hashWorld(open)) throw new Error(`another run, tick ${t}`);
      }
      expect(open.bosses.every((b) => b.step > 3)).toBe(true);
      expect(find(open, Morel)).toBeUndefined();
    },
  );

  it("are all in the hash", () => {
    const world = awake(10, ALL_FOUR);
    const hash = hashWorld(world);
    for (const boss of world.bosses) {
      boss.step++;
      expect(hashWorld(world)).not.toBe(hash);
      boss.step--;
    }
    expect(hashWorld(world)).toBe(hash);
  });

  it("are not taken from a save that has others than the arena", () => {
    const packed = JSON.stringify(packWorld(awake(10, ALL_FOUR)));
    expect(unpackWorld(JSON.parse(packed))).toBeDefined();
    for (const bosses of [[King], [Clapper, Morel, King, Hog], [Clapper, Morel, Hog]]) {
      cast.set(10, bosses);
      expect(unpackWorld(JSON.parse(packed))).toBeUndefined();
    }
  });
});

describe("floors 1 to 10", () => {
  it("have one boss each on 3, 6, 9 and 10, and none elsewhere", () => {
    for (let level = 0; level <= 10; level++) {
      const { arena } = generateFloor(40 + level, level);
      const boss = { 3: Clapper, 6: Morel, 9: Hog, 10: King }[level];
      expect(arena?.bosses).toEqual(boss && [boss]);
      expect(loneBoss(arena)).toBe(boss);
    }
  });
});
