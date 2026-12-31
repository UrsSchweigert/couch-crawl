/** The King's Staff (docs/specs/story.md): a favour for each boss, by steps on the way to it. */
import { HeroClass } from "@couch-crawl/protocol";
import { describe, expect, it } from "vitest";
import {
  EnemyState,
  EnemyType,
  FIRST_STAFF,
  LATCH_TICKS,
  PARTNER_AWAY,
  PARTY_RANGE,
  QUESTS,
  QUEST_RANGE,
  Puzzle,
  Quest,
  STAFF,
  WINDOW_TICKS,
  addHero,
  catchUp,
  createWorld,
  favour,
  distanceMap,
  generateFloor,
  inArena,
  hashWorld,
  isPair,
  lineOfSight,
  nodeOf,
  questSpots,
  questState,
  rangeOf,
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
const things = (world: World, quest: number = Quest.Afternoons): QuestSpot[] =>
  questSpots(world.room).filter((s) => s.quest === quest);
const work = (world: World, quest?: number): number =>
  world.questWork[questSpots(world.room).indexOf(things(world, quest)[0]!)] ?? 0;
const done = (world: World, quest: number = Quest.Afternoons): number => world.questDone[quest]!;
const floorsOf = (quest: number): number[] => QUESTS[quest]!.nodes.map(({ floor }) => floor!);
const FAVOURS = [Quest.Afternoons, Quest.Table, Quest.Race, Quest.Card];

/** The step of this floor by everybody there, as the table in the spec says for each size. */
function doStep(world: World, quest?: number): void {
  const [at, hold] = things(world, quest) as [QuestSpot, QuestSpot | undefined];
  const slots = heroes(world).map((h) => h.slot);
  if (hold) put(world.heroes[slots[0]!], hold);
  if (hold && slots.length === 1) run(world, 1);
  gather(world, hold && slots.length > 1 ? slots.slice(1) : slots, at);
  run(world, nodeOf(at).work + 1);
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
        const spots = questSpots(room);
        const steps = spots.filter((s) => s.quest >= FIRST_STAFF);
        const wanted = FAVOURS.flatMap((quest) =>
          QUESTS[quest]!.nodes.flatMap((n, node) =>
            n.floor === level ? (isPair(n) ? [0, 1] : [0]).map((part) => [quest, node, part]) : [],
          ),
        );
        expect(steps.map((s) => [s.quest, s.node, s.part])).toEqual(wanted);
        expect(new Set(spots.map(({ x, y }) => `${x} ${y}`)).size).toBe(spots.length);
        steps.forEach((spot, i) => {
          const where = `seed ${seed} floor ${level} step ${spot.quest}.${spot.node}`;
          for (const thing of [...room.traps, ...room.containers]) {
            const away = Math.hypot(thing.x - spot.x, thing.y - spot.y);
            expect(away, where).toBeGreaterThan(QUEST_RANGE);
          }
          if (spot.part === 1) expect(lineOfSight(plain, steps[i - 1]!, spot), where).toBe(true);
        });
        // There is always a way: the packs stand where they are dealt, each reached from the stairs.
        const reached = steps.every((s) =>
          room.packs.some((p) => p.y === s.y && (p.x === s.x || p.x + PARTNER_AWAY === s.x)),
        );
        expect(reached).toBe(true);
      }
    }
    // As worked out by the code before there were steps.
    expect(hash).toBe(229490874);
  });

  it("can all be walked to, and not only through a boss's arena", { timeout: 60_000 }, () => {
    // On floor 3 of seed 2 it would.
    for (let seed = 1; seed <= 200; seed++) {
      for (let level = 1; level <= 9; level++) {
        const room = generateFloor(seed + level, level);
        const { columns, tile, walls, arena, spawn } = room;
        const solid = (walls as boolean[]).map((wall, i) => {
          const at = { x: ((i % columns) + 0.5) * tile, y: (Math.floor(i / columns) + 0.5) * tile };
          return wall || (!!arena && inArena(arena, at));
        });
        const way = distanceMap({ ...room, solid }, spawn);
        const favours = questSpots(room).filter(({ quest }) => quest >= FIRST_STAFF);
        expect(favours.length).toBeGreaterThan(0);
        for (const { quest, x, y } of favours) {
          const steps = way[Math.floor(y / tile) * columns + Math.floor(x / tile)];
          expect(steps, `seed ${seed} floor ${level} step ${quest}`).toBeGreaterThanOrEqual(0);
        }
      }
    }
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
    // As before there were steps. Anew with #167, where the hash takes in more: without the new fields it
    // was still 1563859838, 2234042166, 2854804574, 4233074994.
    // And once more as a boss no longer kept for how long it counts as fighting a party.
    // And with the numbers of the balance pass of 2026-12-31.
    expect(hashes).toEqual([2092848298, 1163046634, 3204712096, 2064555790]);
  });

  it("has a hash that knows them when they are on", () => {
    const world = start(1);
    const hash = hashWorld(world);
    for (const quest of FAVOURS) {
      world.questDone[quest] = 1;
      expect(hashWorld(world)).not.toBe(hash);
      world.questDone[quest] = 0;
    }
  });
});

describe("the four favours", () => {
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
    for (let level = 1; level <= 9; level++) {
      if (level > 1) goTo(world, level);
      // The bosses on the way have fallen, each after its favour.
      world.bossesBeaten = Math.floor((level - 1) / 3);
      FAVOURS.forEach((quest, i) => {
        if (!floorsOf(quest).includes(level)) return;
        expect(favour(world, i + 1)).toBe(false);
        doStep(world, quest);
        const all = floorsOf(quest).reduce((m, f, node) => (f <= level ? m | (1 << node) : m), 0);
        expect(done(world, quest), `floor ${level}`).toBe(all);
      });
    }
    expect([1, 2, 3, 4].map((boss) => favour(world, boss))).toEqual([true, true, true, true]);
    expect(world.gold).toBe(4 * 20 * size);
    expect(summarise(world).quests).toEqual(FAVOURS.map((quest) => [quest, 1, 1]));
    // Paid once, however long they stay.
    doStep(world, Quest.Card);
    expect(world.gold).toBe(4 * 20 * size);
  });

  const early = FAVOURS.flatMap((quest) =>
    floorsOf(quest)
      .slice(0, -1)
      .map((level, node): [string, number, number, number] => [
        QUESTS[quest]!.id,
        level,
        quest,
        node,
      ]),
  );
  it.each(early)("%s needs only one earlier step, that of floor %i", (_, level, quest, node) => {
    const world = start(2, level);
    doStep(world, quest);
    goTo(world, floorsOf(quest).at(-1)!);
    doStep(world, quest);
    expect(done(world, quest)).toBe((1 << node) | (1 << (floorsOf(quest).length - 1)));
    expect(summarise(world).quests).toContainEqual([quest, 1, 1]);
  });

  it.each(FAVOURS)("does not get to the last step of quest %i with none before it", (quest) => {
    const world = start(3, floorsOf(quest).at(-1)!);
    doStep(world, quest);
    expect([done(world, quest), work(world, quest), world.gold]).toEqual([0, 0, 0]);
    expect(summarise(world).quests).toContainEqual([quest, 0, 1]);
  });

  it.each([
    [1, 1],
    [2, 2],
    [3, 2],
    [6, 4],
    [10, 6],
  ])("wants of %i heroes %i at the card", (size, needed) => {
    const world = start(size, 9);
    world.questDone[Quest.Card] = 0b0010;
    const [card, more] = things(world, Quest.Card) as [QuestSpot, QuestSpot | undefined];
    expect([more, rangeOf(nodeOf(card))]).toEqual([undefined, PARTY_RANGE]);
    const slots = heroes(world).map((h) => h.slot);
    gather(world, slots.slice(1, needed), { x: card.x + PARTY_RANGE - 1, y: card.y });
    run(world, 10);
    expect(work(world, Quest.Card)).toBe(0);
    put(world.heroes[0], card);
    run(world, 10);
    // No faster with more of them.
    expect(work(world, Quest.Card)).toBe(10);
    gather(world, slots, card);
    run(world, 10);
    expect(work(world, Quest.Card)).toBe(20);
    calm(world);
    run(world, 5);
    expect(work(world, Quest.Card)).toBe(15);
  });

  it("counts nobody for the card who is down, away or still settling", () => {
    const world = start(6, 9);
    world.questDone[Quest.Card] = 1;
    const [card] = things(world, Quest.Card);
    gather(world, [0, 1, 2], card!);
    run(world, 10);
    expect(work(world, Quest.Card)).toBe(0);
    // Who settles is away as well (services/game). Three of the four who are left are enough.
    world.heroes[3]!.away = true;
    world.heroes[4]!.health = 0;
    run(world, 10);
    expect(work(world, Quest.Card)).toBe(10);
    world.heroes[2]!.health = 0;
    world.heroes[1]!.away = true;
    run(world, 5);
    expect(work(world, Quest.Card)).toBe(5);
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

  it.each([
    [2, Quest.Afternoons, 1],
    [5, Quest.Table, 2],
    [8, Quest.Race, 3],
  ])("closes the step of floor %i when its boss has fallen", (level, quest, boss) => {
    const world = start(2, level);
    world.bossesBeaten = boss - 1;
    const [at, hold] = things(world, quest) as [QuestSpot, QuestSpot];
    put(world.heroes[0], at);
    put(world.heroes[1], hold);
    run(world, 60);
    expect(work(world, quest)).toBe(60);
    world.bossesBeaten = boss;
    run(world, 200);
    expect([done(world, quest), work(world, quest), world.gold]).toEqual([0, 0, 0]);
    expect(questState(world)).toMatchObject({ work: [], turned: [] });
  });

  it("shows a late joiner how far it is", () => {
    const world = start(2);
    doStep(world);
    const told = questState(world);
    expect(told.done).toEqual([0, 0, 1, 0, 0, 0]);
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

  it.each([
    [3, 1],
    [6, 2],
    [9, 3],
  ])("keeps all of it with a restart from below floor %i", (level, beaten) => {
    const world = start(2, level);
    world.questDone = [0, 0, 0b101, 0b110, 0b111, beaten === 3 ? 0b1001 : 0b0001];
    world.bossesBeaten = beaten;
    const kept = [...world.questDone];
    const saved = saveRun(world);
    world.questDone[Quest.Card] = 0;
    for (let time = 0; time < 2; time++) {
      const again = resumeRun(saved, world, [
        { slot: 0, heroClass: HeroClass.Warrior, kept: saved.heroes[0] },
      ]);
      expect(again.questDone).toEqual(kept);
      expect(favour(again, 4)).toBe(beaten === 3);
      again.questDone[Quest.Card] = 0;
    }
  });
});

describe("the favour", () => {
  /** What a boss does in his first attacks: `at` is the tick each begins with. */
  function attacks(level: number, quests: number, done: World["questDone"], ticks = 1500) {
    const world = bossWorld(level, 3);
    world.quests = quests;
    world.questDone = done;
    const shots = new Map<number, { radius: number; patch: boolean }>();
    const steps: number[] = [];
    let patches = 0;
    for (let t = 0; t < ticks; t++) {
      for (const hero of heroes(world)) hero.health = 100;
      const before = world.bosses[0]?.step ?? 0;
      run(world, 1);
      if ((world.bosses[0]?.step ?? 0) > before) steps.push(t);
      patches += world.zones.length;
      for (const { id, radius = 0, patch = false } of world.shots) shots.set(id, { radius, patch });
    }
    expect(world.enemies.some((e) => e.state === EnemyState.Asleep)).toBe(false);
    const waits = steps.slice(1).map((t, i) => t - steps[i]!);
    return { shots: [...shots.values()], waits, patches };
  }
  const NONE: World["questDone"] = [0, 0, 0, 0, 0, 0];
  const with_ = (quest: number, mask: number): World["questDone"] =>
    NONE.map((n, i) => (i === quest ? mask : n)) as World["questDone"];

  it("makes the toll of Old Clapper smaller, and only that", () => {
    const radii = (quests: number, done: World["questDone"]): number[] =>
      attacks(3, quests, done, 600)
        .shots.map((s) => s.radius)
        .filter((r) => r > 80);
    const [toll, same] = [radii(STAFF, with_(Quest.Afternoons, 0b101)), radii(STAFF, NONE)];
    expect(new Set(toll)).toEqual(new Set([110]));
    expect(new Set(same)).toEqual(new Set([140]));
    expect(toll).toHaveLength(same.length);
    // Not done, or not on.
    expect(new Set(radii(STAFF, with_(Quest.Afternoons, 0b011)))).toEqual(new Set([140]));
    expect(new Set(radii(3, with_(Quest.Afternoons, 0b111)))).toEqual(new Set([140]));
    // His little bells are as they were.
    const little = attacks(3, STAFF, with_(Quest.Afternoons, 0b101), 600).shots;
    expect(little.some((s) => s.radius === 40)).toBe(true);
  });

  it("keeps the floor clean of Mother Morel's spores, and her circles as they are", () => {
    const clean = attacks(6, STAFF, with_(Quest.Table, 0b110), 600);
    const messy = attacks(6, STAFF, with_(Quest.Table, 0b011), 600);
    const rain = ({ shots }: typeof clean): typeof shots => shots.filter((s) => s.radius === 50);
    expect(rain(clean).length).toBeGreaterThan(0);
    expect(rain(clean).some((s) => s.patch)).toBe(false);
    expect(clean.patches).toBe(0);
    expect(rain(messy).every((s) => s.patch)).toBe(true);
    expect(messy.patches).toBeGreaterThan(0);
  });

  it("makes the Hog rest after his third rush, and only then", () => {
    const rested = attacks(9, STAFF, with_(Quest.Race, 0b110)).waits.slice(0, 5);
    const restless = attacks(9, STAFF, with_(Quest.Race, 0b011)).waits.slice(0, 5);
    expect(rested[2]).toBe(300);
    // From a rush to the next attack it takes as long as the rush, from any other two seconds.
    for (const wait of [...restless.slice(0, 3), ...rested.slice(0, 2)]) {
      expect(wait).toBeGreaterThanOrEqual(150);
      expect(wait).toBeLessThan(210);
    }
    for (const wait of [...restless.slice(3), ...rested.slice(3)]) {
      expect(wait).toBeLessThan(130);
    }
  });

  it("leaves the King without his shield for longer, and a third is still a third", () => {
    const opened = (done: World["questDone"]) => {
      const world = bossWorld(10, 2, 1, Puzzle.Hammer);
      world.quests = STAFF;
      world.questDone = done;
      run(world, 1);
      const king = world.enemies.find((e) => e.type === EnemyType.King)!;
      const { hall } = world.bosses[0]!;
      for (let t = 0; t < 2000 && hall!.window === 0; t++) {
        for (const hero of heroes(world)) hero.health = 100;
        hall!.done = 99;
        run(world, 1);
      }
      return { world, king, hall: hall! };
    };
    expect(opened(with_(Quest.Card, 0b0111)).hall.window).toBe(WINDOW_TICKS);
    const { world, king, hall } = opened(with_(Quest.Card, 0b1001));
    expect(hall.window).toBe(WINDOW_TICKS + 180);
    expect(king.least).toBe(Math.round((king.maxHealth * 2) / 3));
    king.health = king.least;
    run(world, 1);
    expect([hall.thirds, hall.window]).toEqual([2, 0]);
  });

  it("is for its own boss alone", () => {
    const world = start(1);
    FAVOURS.forEach((quest, i) => {
      world.questDone = with_(quest, 0b1111);
      expect([1, 2, 3, 4].map((boss) => favour(world, boss))).toEqual(
        [0, 1, 2, 3].map((boss) => boss === i),
      );
    });
  });
});
