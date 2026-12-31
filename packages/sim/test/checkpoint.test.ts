import { HeroClass } from "@couch-crawl/protocol";
import { describe, expect, it } from "vitest";
import {
  Boon,
  DropKind,
  EnemyState,
  RUN_FORMAT,
  addHero,
  createWorld,
  generateFloor,
  hashWorld,
  packRun,
  heroSpeed,
  resumeRun,
  saveRun,
  step,
  unpackRun,
  type Returning,
  type World,
} from "../src/index";

const RUN = 40;

/** Three heroes, some way into a run, in the tick in which the boss of `level` has fallen. */
function fallen(level = 3): World {
  const world = createWorld(RUN, generateFloor(RUN + level, level));
  world.spawnPacks = true;
  world.quests = 7;
  for (const heroClass of [HeroClass.Warrior, HeroClass.Cleric, HeroClass.Ranger]) {
    addHero(world, undefined, heroClass);
  }
  step(world, new Map());
  const { arena } = world.room;
  world.heroes.forEach((hero, i) => {
    if (!hero) return;
    Object.assign(hero, { x: arena!.x + 100, y: arena!.y + 20 * i });
    hero.boons[Boon.Hearty] = 1;
    hero.boons[Boon.Fleet] = level - 2;
    hero.gear = [i, 1, 0];
    hero.speed = heroSpeed(hero);
    hero.stats.kills = 10 + i;
  });
  Object.assign(world, { gold: 77, found: 0b101, fallen: 90, revives: 4, cageKeys: 2, gifts: 5 });
  world.questDone = [0b11, 0b1, 0b101, 0b1, 0, 0b1];
  world.floorTicks = [10, 200, 300, 400];
  world.interventions = [1, 0, 0, 0];
  const boss = world.enemies.find((e) => e.id === world.bosses[0]?.id)!;
  Object.assign(boss, { state: EnemyState.Walk, immune: false, health: 0 });
  step(world, new Map());
  expect(world.bossesBeaten).toBe(level / 3);
  return world;
}

const party = (world: World, saved: ReturnType<typeof saveRun>): Returning[] =>
  world.heroes.flatMap((h) =>
    h ? [{ slot: h.slot, heroClass: h.heroClass, kept: saved.heroes[h.slot] }] : [],
  );

/** What lasts from floor to floor, but for the luck of the camp. */
const lasting = (world: World) => {
  const { gold, found, fallen, revives, bossesBeaten, interventions, quests, questDone } = world;
  const { cageKeys, keyHolder, gifts, giftGold, rubbed, runTicks, floorTicks, deepest } = world;
  const { shrineUsed, shrineStood, exploredBefore, spawnPacks, puzzle, seed } = world;
  const heroes = world.heroes.map(
    (h) => h && [h.heroClass, h.boons, h.gear, h.stats, h.speed, h.health, h.offer.length],
  );
  return {
    ...{ gold, found, fallen, revives, bossesBeaten, interventions, quests, questDone },
    ...{ cageKeys, keyHolder, gifts, giftGold, rubbed, runTicks, floorTicks, deepest },
    ...{ shrineUsed, shrineStood, exploredBefore, spawnPacks, puzzle, seed, heroes },
    floor: [world.room.seed, world.room.level],
    camp: world.campTicks,
  };
};

describe("a run taken back to the last boss beaten", () => {
  it("is as if the party had taken the stairs when it fell", () => {
    const world = fallen();
    const saved = saveRun(world);
    expect(saved.floor).toBe(4);
    const back = resumeRun(saved, world, party(world, saved));
    // The stairs, at once: gear that lies there flies to its owners on the way.
    expect(world.drops.some((d) => d.kind === DropKind.Gear)).toBe(true);
    world.drops = world.drops.filter((d) => d.kind === DropKind.Gear);
    Object.assign(world, { travel: 1, clearedTicks: 1, runTicks: world.runTicks - 1 });
    world.floorTicks[3]!--;
    step(world, new Map());
    expect(world.room.level).toBe(4);
    expect(world.campTicks).toBeGreaterThan(0);
    expect(lasting(back)).toEqual(lasting(world));
    expect(back.enemies).toEqual([]);
  });

  it("can be taken back again and again, whatever happened in between", () => {
    const world = fallen(6);
    const saved = saveRun(world);
    const first = resumeRun(saved, world, party(world, saved));
    const before = lasting(first);
    const copy = structuredClone(before);
    first.campTicks = 0;
    for (const hero of first.heroes) {
      if (!hero) continue;
      hero.gear[0] = 5;
      hero.boons[Boon.Sharp]!++;
      hero.stats.kills = 999;
    }
    Object.assign(first, { gold: 0, found: 511 });
    first.questDone[0] = 0;
    first.floorTicks[7] = 5000;
    first.exploredBefore.get(6)!.add(-1);
    const second = resumeRun(saved, first, party(world, saved));
    expect(lasting(second)).toEqual(copy);
  });

  it("treats who came later as a late joiner, and leaves out who has gone", () => {
    const world = fallen();
    const saved = saveRun(world);
    const back = resumeRun(saved, world, [
      { slot: 5, heroClass: HeroClass.Warrior, kept: saved.heroes[2] },
      { slot: 1, heroClass: HeroClass.Cleric, kept: undefined },
    ]);
    expect(back.heroes.flatMap((h) => (h ? [h.slot] : []))).toEqual([1, 5]);
    // The class it had then, not the one of the moment.
    expect(back.heroes[5]).toMatchObject({ heroClass: HeroClass.Ranger, stats: { kills: 12 } });
    const late = back.heroes[1]!;
    expect(late.boons.reduce((a, b) => a + b)).toBe(2);
    expect(late.gear.every((rarity) => rarity > 0)).toBe(true);
    expect(late.offer).toHaveLength(3);
  });

  it("is the same from the same state", () => {
    const hash = (): number => {
      const world = fallen();
      const saved = saveRun(world);
      const back = resumeRun(saved, world, party(world, saved));
      for (let t = 0; t < 3000; t++) step(back, new Map());
      return hashWorld(back);
    };
    expect(hash()).toBe(hash());
  });
});

describe("a run in a file", () => {
  const through = (value: unknown): unknown => JSON.parse(JSON.stringify(value));

  it("comes back as it was, down or up the stairs", () => {
    const world = fallen(6);
    world.exploredBefore = new Map([[5, new Set([3, 4, 9])]]);
    world.explored = new Set([12, 11]);
    // Nothing is known of the surface.
    world.shrineStood = [];
    world.shrineStood[2] = 3;
    for (const travel of [1, -1] as const) {
      const saved = saveRun(world, travel);
      const read = unpackRun(through(packRun(saved)))!;
      expect(read.floor).toBe(6 + travel);
      const back = resumeRun({ ...read, heroes: saved.heroes }, world, party(world, saved));
      const same = resumeRun(saved, world, party(world, saved));
      expect(back.room.level).toBe(6 + travel);
      same.shrineStood = [0, 0, 3];
      same.floorTicks = Array.from(same.floorTicks, (ticks) => ticks ?? 0);
      expect(lasting(back)).toEqual(lasting(same));
      expect(back.broken).toEqual(same.broken);
      expect(back.deepBroken).toEqual(same.deepBroken);
      if (travel === -1) expect(back.deepBroken).toEqual(world.broken);
    }
  });

  it("is still read as it was written before several bosses could be weakened together", () => {
    const now = through(packRun(saveRun(fallen()))) as { world: Record<string, unknown> };
    const { interventionsTogether, floorMaps, ...before } = now.world;
    expect([interventionsTogether, floorMaps]).toEqual([0, 0]);
    const old = { ...now, format: 1, world: before };
    expect(unpackRun(old)).toEqual(unpackRun(now));
    expect(unpackRun(old)!.world.interventions).toEqual([1, 0, 0, 0]);
    // Neither is taken for the other.
    expect(unpackRun({ ...now, format: 1 })).toBeUndefined();
    expect(unpackRun({ ...old, format: RUN_FORMAT })).toBeUndefined();
    expect(unpackRun({ format: 1 })).toBeUndefined();
  });

  it("is still read as it was written before the floorkeeper sold maps", () => {
    const world = fallen();
    world.floorMaps = 0b110;
    const now = through(packRun(saveRun(world))) as { world: Record<string, unknown> };
    expect(unpackRun(now)!.world.floorMaps).toBe(0b110);
    const { floorMaps, ...before } = now.world;
    expect(floorMaps).toBe(0b110);
    const old = { ...now, format: 2, world: before };
    expect(unpackRun(old)!.world.floorMaps).toBe(0);
    expect(unpackRun({ ...now, format: 2 })).toBeUndefined();
    expect(unpackRun({ ...old, format: 1 })).toBeUndefined();
    expect(unpackRun({ ...old, format: RUN_FORMAT })).toBeUndefined();
  });

  it("is refused if anything in it has another shape", () => {
    const packed = packRun(saveRun(fallen()));
    expect(unpackRun(through(packed))).toBeDefined();
    const { gold, ...without } = packed.world;
    const others: unknown[] = [
      ...[undefined, null, 1, [], {}],
      { ...packed, format: 0 },
      { ...packed, travel: 0 },
      { ...packed, from: [1] },
      { ...packed, explored: ["1"] },
      { ...packed, world: without },
      { ...packed, world: { ...packed.world, gold: String(gold) } },
      { ...packed, world: { ...packed.world, difficulty: "unheard of" } },
      { ...packed, world: { ...packed.world, keyHolder: [1] } },
      { ...packed, world: { ...packed.world, more: 1 } },
    ];
    for (const other of others) expect(unpackRun(other)).toBeUndefined();
  });
});
