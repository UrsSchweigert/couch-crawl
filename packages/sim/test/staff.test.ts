/** The King's Staff (docs/specs/story.md), so far with Afternoons Off, the favour for Old Clapper. */
import { HeroClass } from "@couch-crawl/protocol";
import { describe, expect, it } from "vitest";
import {
  EnemyState,
  FIRST_STAFF,
  LATCH_TICKS,
  QUEST_RANGE,
  Quest,
  STAFF,
  addHero,
  catchUp,
  createWorld,
  favour,
  generateFloor,
  hashWorld,
  lineOfSight,
  nodeOf,
  questSpots,
  questState,
  resumeRun,
  saveRun,
  step,
  summarise,
  type Hero,
  type HeroInput,
  type Point,
  type QuestSpot,
  type World,
} from "../src/index";
import { resetRoom } from "../src/world";
import { bossWorld } from "./bossBots";

const WORK = [90, 120, 180];
const RUN = 40;
const run = (world: World, ticks: number): void => {
  for (let t = 0; t < ticks; t++) step(world, new Map());
};
const heroes = (world: World): Hero[] => world.heroes.filter((h): h is Hero => !!h);
const put = (hero: Hero | undefined, at: Point): void =>
  void Object.assign(hero!, { x: at.x, y: at.y });
const gather = (world: World, slots: readonly number[], at: Point): void =>
  slots.forEach((slot) => put(world.heroes[slot], at));

/** Nobody about, and everybody by the stairs. */
function calm(world: World): void {
  world.packsSpawned = world.packsSpawned.map(() => true);
  for (const hero of heroes(world)) put(hero, world.room.spawn);
}
function start(size: number, level = 1, classes = [0, 1, 2]): World {
  const world = createWorld(RUN, generateFloor(RUN + level, level));
  world.spawnPacks = true;
  world.quests = STAFF;
  for (let i = 0; i < size; i++) addHero(world, i, classes[i % classes.length] as 0 | 1 | 2);
  calm(world);
  return world;
}
function goTo(world: World, level: number): void {
  while (world.room.level! < level) resetRoom(world);
  world.campTicks = 0;
  calm(world);
}
/** Where the work is, and what has to be held for it, if anything. */
const things = (world: World): QuestSpot[] =>
  questSpots(world.room).filter((s) => s.quest === Quest.Afternoons);
const work = (world: World): number =>
  world.questWork[questSpots(world.room).indexOf(things(world)[0]!)] ?? 0;
const done = (world: World): number => world.questDone[Quest.Afternoons];

/** The step of this floor by everybody there, as the table in the spec says for each size. */
function doStep(world: World): void {
  const [at, hold] = things(world) as [QuestSpot, QuestSpot | undefined];
  const slots = heroes(world).map((h) => h.slot);
  if (hold) put(world.heroes[slots[0]!], hold);
  if (hold && slots.length === 1) run(world, 1);
  gather(world, hold && slots.length > 1 ? slots.slice(1) : slots, at);
  run(world, WORK[at.node]! + 1);
  calm(world);
}

describe("where the steps are", () => {
  it("leaves cages, doors and keys where they were", { timeout: 60_000 }, () => {
    let hash = 0;
    const mix = (value: number): void => {
      hash = Math.imul(hash ^ value, 16777619) >>> 0;
    };
    for (let seed = 1; seed <= 200; seed++) {
      for (let level = 1; level <= 9; level++) {
        const room = generateFloor(seed + level, level);
        const plain = { ...room, solid: room.walls as boolean[] };
        for (const { quest, node, part, x, y } of questSpots(room)) {
          if (quest < FIRST_STAFF) for (const v of [level, quest, node, part, x, y]) mix(v);
        }
        const [at, hold] = questSpots(room).filter((s) => s.quest === Quest.Afternoons);
        expect(at === undefined).toBe(level > 3);
        if (!at) continue;
        for (const thing of [...room.traps, ...room.containers]) {
          for (const spot of hold ? [at, hold] : [at]) {
            const away = Math.hypot(thing.x - spot.x, thing.y - spot.y);
            expect(away, `seed ${seed} floor ${level}`).toBeGreaterThan(QUEST_RANGE);
          }
        }
        if (hold) expect(lineOfSight(plain, at, hold)).toBe(true);
      }
    }
    // As worked out by the code before there were steps.
    expect(hash).toBe(229490874);
  });

  it("changes nothing in a run without them, bit for bit", () => {
    const hashes = [0, 1, 2, 3].map((quests) => {
      const world = createWorld(7, generateFloor(7, 3));
      world.spawnPacks = true;
      world.quests = quests;
      for (let i = 0; i < 2; i++) addHero(world, i);
      for (let t = 0; t < 2400; t++) {
        const inputs = new Map<number, HeroInput>();
        for (const i of [0, 1]) {
          const angle = Math.floor(t / 90) * 2.4 + i;
          const [stickX, stickY] = [Math.cos(angle), Math.sin(angle)];
          inputs.set(i, { stickX, stickY, buttons: t % 40 ? 0 : 1 });
        }
        step(world, inputs);
      }
      return hashWorld(world);
    });
    // As before there were steps.
    expect(hashes).toEqual([1780030542, 866619162, 1033644274, 1255639334]);
  });

  it("has a hash that knows them when they are on", () => {
    const world = start(1);
    const hash = hashWorld(world);
    world.questDone[Quest.Afternoons] = 1;
    expect(hashWorld(world)).not.toBe(hash);
  });
});

describe("Afternoons Off", () => {
  const { Warrior, Cleric, Ranger } = HeroClass;
  it.each([
    [1, [Warrior]],
    [1, [Cleric]],
    [1, [Ranger]],
    [2, [Cleric]],
    [3, [Warrior]],
    [3, [Cleric]],
    [3, [Ranger]],
    [6, [Warrior, Cleric, Ranger]],
    [10, [Warrior, Cleric, Ranger]],
  ])("can be done by %i heroes of classes %j", (size, classes) => {
    const world = start(size, 1, classes);
    for (const level of [1, 2, 3]) {
      if (level > 1) goTo(world, level);
      expect(favour(world, 1)).toBe(false);
      doStep(world);
      expect(done(world)).toBe(2 ** level - 1);
    }
    expect(favour(world, 1)).toBe(true);
    expect(world.gold).toBe(20 * size);
    expect(summarise(world).quests).toEqual([[Quest.Afternoons, 1, 1]]);
    // Paid once, however long they stay.
    doStep(world);
    expect(world.gold).toBe(20 * size);
  });

  it.each([
    [1, 0b101],
    [2, 0b110],
  ])("needs only one earlier step, such as that of floor %i", (level, all) => {
    const world = start(2, level);
    doStep(world);
    goTo(world, 3);
    doStep(world);
    expect(done(world)).toBe(all);
    expect(summarise(world).quests).toEqual([[Quest.Afternoons, 1, 1]]);
  });

  it("does not get to the last step with none before it", () => {
    const world = start(3, 3);
    doStep(world);
    expect([done(world), work(world), world.gold]).toEqual([0, 0, 0]);
    expect(summarise(world).quests).toEqual([[Quest.Afternoons, 0, 1]]);
  });

  it("goes three times as fast with three, and no faster, and drains with nobody there", () => {
    const world = start(5);
    const [roster] = things(world);
    for (const [size, each] of [
      [1, 1],
      [3, 3],
      [5, 3],
    ] as const) {
      gather(world, [0, 1, 2, 3, 4].slice(0, size), roster!);
      run(world, 10);
      expect(work(world)).toBe(10 * each);
      calm(world);
      run(world, 10 * each);
      expect(work(world)).toBe(0);
    }
    gather(world, [0, 1], roster!);
    world.heroes[0]!.away = true;
    world.heroes[1]!.health = 0;
    run(world, 10);
    expect(work(world)).toBe(0);
  });

  it("counts a pair only while somebody holds the other half", () => {
    const world = start(3, 2);
    const [bells, rope] = things(world) as [QuestSpot, QuestSpot];
    gather(world, [0, 1], bells);
    run(world, 20);
    expect(work(world)).toBe(0);
    put(world.heroes[2], rope);
    run(world, 20);
    expect(work(world)).toBe(40);
    put(world.heroes[2], world.room.spawn);
    run(world, 20);
    expect(work(world)).toBe(20);
  });

  it("holds it for ten seconds for a hero who is alone", () => {
    const world = start(1, 2);
    const [bells, rope] = things(world) as [QuestSpot, QuestSpot];
    const turned = (): number => questState(world).turned.length;
    put(world.heroes[0], rope);
    run(world, 1);
    put(world.heroes[0], world.room.spawn);
    run(world, LATCH_TICKS - 1);
    expect(turned()).toBe(1);
    run(world, 1);
    expect(turned()).toBe(0);
    put(world.heroes[0], bells);
    run(world, 20);
    expect(work(world)).toBe(0);
  });

  it("closes when the boss has fallen", () => {
    const world = start(2, 2);
    const [bells, rope] = things(world) as [QuestSpot, QuestSpot];
    put(world.heroes[0], bells);
    put(world.heroes[1], rope);
    run(world, 60);
    world.bossesBeaten = 1;
    run(world, 120);
    expect([done(world), work(world), world.gold]).toEqual([0, 0, 0]);
    expect(questState(world)).toMatchObject({ work: [], turned: [] });
  });

  it("shows a late joiner how far it is", () => {
    const world = start(2);
    doStep(world);
    const told = questState(world);
    expect(told.done).toEqual([0, 0, 1]);
    catchUp(world, world.heroes[addHero(world, 5)]!);
    expect(questState(world)).toEqual(told);
  });

  it("comes back as it was with a restart below the boss, any number of times", () => {
    for (const kept of [0b111, 0b001]) {
      const world = start(2, 3);
      world.questDone[Quest.Afternoons] = kept;
      world.bossesBeaten = 1;
      const saved = saveRun(world);
      world.questDone[Quest.Afternoons] = 0;
      for (let time = 0; time < 2; time++) {
        const again = resumeRun(saved, world, [
          { slot: 0, heroClass: HeroClass.Warrior, kept: saved.heroes[0] },
        ]);
        expect([again.quests, done(again)]).toEqual([STAFF, kept]);
        again.questDone[Quest.Afternoons] = 0;
      }
    }
    expect(done(start(2))).toBe(0);
  });
});

describe("the favour", () => {
  /** Radii of his first attacks: the toll, two little bells, the toll. */
  function attacks(quests: number, steps: number): number[] {
    const world = bossWorld(3, 1);
    world.quests = quests;
    world.questDone[Quest.Afternoons] = steps;
    const radii = new Map<number, number>();
    for (let t = 0; t < 600; t++) {
      world.heroes[0]!.health = 100;
      run(world, 1);
      for (const shot of world.shots) radii.set(shot.id, shot.radius ?? 0);
    }
    expect(world.enemies.some((e) => e.state === EnemyState.Asleep)).toBe(false);
    return [...radii.values()].slice(0, 4);
  }

  it("makes the toll of Old Clapper smaller, and only that", () => {
    expect(attacks(STAFF, 0b101)).toEqual([110, 40, 40, 110]);
  });

  it("changes nothing while it is not done, or not on", () => {
    expect(attacks(STAFF, 0b011)).toEqual([140, 40, 40, 140]);
    expect(attacks(3, 0b111)).toEqual([140, 40, 40, 140]);
  });

  it("is for no other boss", () => {
    const world = start(1);
    world.questDone[Quest.Afternoons] = 0b111;
    expect([1, 2, 3, 4].map((boss) => favour(world, boss))).toEqual([true, false, false, false]);
    expect(nodeOf(things(world)[0]!).kind).toBe("task");
  });
});
