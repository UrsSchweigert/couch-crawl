import { describe, expect, it } from "vitest";
import { decodeServerMessage, encodeMessage } from "@couch-crawl/protocol";
import {
  CAGES,
  DropKind,
  EVERYBODY,
  EnemyState,
  FIRST_KEY,
  KEYS_PER_PLACE,
  KEY_LIES,
  KEY_USED,
  LATCH_TICKS,
  PRISONERS,
  QUESTS,
  QUEST_RANGE,
  Quest,
  STAIR_TICKS,
  WARES,
  Ware,
  addEnemy,
  addHero,
  catchUp,
  createWorld,
  distanceMap,
  dummyEnemy,
  doneShopping,
  freed,
  generateFloor,
  hashWorld,
  markOf,
  nodeOf,
  pickBoon,
  placeKeys,
  propose,
  questElite,
  questSpots,
  questState,
  removeHero,
  shopState,
  step,
  summarise,
  type Hero,
  type HeroInput,
  type Point,
  type QuestSpot,
  type World,
} from "../src/index";

const BOTH = 3;
const NOTHING = {
  open: [],
  broken: [],
  traps: [],
  drops: [],
  chests: [],
  gold: 0,
  camp: 0,
  intro: 0,
  depart: 0,
  load: 0,
  stairs: false,
  questMarks: false,
  floorMap: false,
  secret: { found: 0, beaten: 0, step: 0, lit: [0, 0, 0], hint: false, ring: null },
  shrines: { count: 0, used: 0 },
};
const SHOP = { offers: [], proposals: [], bought: [], shopped: 0, needed: 1 };
const run = (world: World, ticks: number): void => {
  for (let t = 0; t < ticks; t++) step(world, new Map());
  // Whatever happens, the clients take the message about it.
  const quest = questState(world);
  const floor = { type: "floor", seed: 1, level: 1, ...NOTHING, shop: SHOP, quest } as const;
  expect(decodeServerMessage(encodeMessage({ ...floor, holiday: "" }))).toMatchObject({ quest });
};
const heroes = (world: World): Hero[] => world.heroes.filter((h): h is Hero => !!h);
const put = (hero: Hero | undefined, at: Point): void =>
  void Object.assign(hero!, { x: at.x, y: at.y });
/** No fiends, and nobody near anything. */
function calm(world: World): void {
  world.packsSpawned = world.packsSpawned.map(() => true);
  for (const hero of heroes(world)) put(hero, world.room.spawn);
}

/** A party on this floor with its quests on. */
function start(size: number, level = 1, quests = BOTH, seed = 40): World {
  const world = createWorld(seed, generateFloor(seed + level, level));
  world.spawnPacks = true;
  world.quests = quests;
  for (let i = 0; i < size; i++) addHero(world, i, (i % 3) as 0 | 1 | 2);
  calm(world);
  return world;
}

/** By the stairs, and through the camp if there is one. */
function travel(world: World, way: "exit" | "up"): void {
  // Bosses are for other tests.
  world.room = { ...world.room };
  delete world.room.arena;
  for (const hero of heroes(world)) {
    put(hero, world.room[way]!);
    hero.ready = true;
  }
  run(world, STAIR_TICKS + 1);
  for (const { slot } of heroes(world)) {
    pickBoon(world, slot, 0);
    doneShopping(world, slot);
  }
  if (world.campTicks > 0) run(world, 1);
  expect(world.campTicks).toBe(0);
  calm(world);
}

const spotsOf = (world: World, quest: number, kind: string): QuestSpot[] =>
  questSpots(world.room).filter((s) => s.quest === quest && nodeOf(s).kind === kind);
/** The plain cage, the one with a winch, and the winch. */
const cages = (world: World) => spotsOf(world, Quest.Fifty, "cage") as QuestSpot[] & { length: 3 };
const locks = (world: World) => spotsOf(world, Quest.Doors, "door") as QuestSpot[] & { length: 2 };
const keySpots = (world: World) => spotsOf(world, Quest.Doors, "key");
/** Who got a piece of gear this good, whether they have it on or it still lies there. */
function presents(world: World, least: number): number[] {
  const lying = world.drops
    .filter((d) => d.kind === DropKind.Gear)
    .map((d) => [d.owner!, d.rarity!]);
  const worn = heroes(world).flatMap((h) =>
    h.gear.filter(Boolean).map((rarity) => [h.slot, rarity]),
  );
  const all = [...lying, ...worn];
  for (const [, rarity] of all) expect(rarity).toBeGreaterThanOrEqual(least);
  return all.map(([slot]) => slot!).sort();
}
const work = (world: World): number => world.questWork.reduce((a, b) => a + (b ?? 0), 0);

describe("where the things of the quests are", () => {
  it(
    "is reachable, apart from one another, and the same with any quests",
    { timeout: 60_000 },
    () => {
      for (let seed = 1; seed <= 200; seed++) {
        const found = [0, 0, 0, 0];
        const prisoners: number[] = [];
        for (let level = 1; level <= 9; level++) {
          const room = generateFloor(seed + level, level);
          const spots = questSpots(room);
          const ways = distanceMap({ ...room, solid: room.walls.slice() }, room.spawn);
          const cell = (p: Point): number =>
            Math.floor(p.y / room.tile) * room.columns + Math.floor(p.x / room.tile);
          for (const spot of spots) {
            expect(ways[cell(spot)]).toBeGreaterThan(0);
            const { kind } = nodeOf(spot);
            if (spot.part === 0) found[["cage", "door", "key", "task"].indexOf(kind)]!++;
            if (kind === "cage" && spot.part === 0) prisoners.push(nodeOf(spot).prisoners);
            for (const other of spots) {
              if (other === spot) continue;
              const away = Math.hypot(other.x - spot.x, other.y - spot.y);
              // Not even with both arms out can one hero be at two.
              expect(away).toBeGreaterThan(2 * QUEST_RANGE);
            }
          }
          expect(questSpots(generateFloor(seed + level, level))).toEqual(spots);
        }
        expect(found).toEqual([18, 3, 12, 13]);
        expect(prisoners.reduce((a, b) => a + b)).toBe(PRISONERS);
      }
    },
  );

  it("gives each place four different marks, two of them on its door, on two floors or more", () => {
    const fits = new Set<string>();
    for (let seed = 1; seed <= 200; seed++) {
      for (const place of [0, 1, 2]) {
        const { marks, floors } = placeKeys(seed, place);
        expect(new Set(marks).size).toBe(KEYS_PER_PLACE);
        const door = place * 3 + 2;
        expect(floors).toContain(door);
        expect(floors.some((f) => f !== door)).toBe(true);
        for (const f of floors) expect(Math.abs(f - door)).toBeLessThanOrEqual(1);
        // Only these are looked at below; all 200 are generated in the test before.
        if (seed > 5) continue;
        const room = generateFloor(seed + door, door);
        const spots = questSpots(room).filter((s) => nodeOf(s).kind === "door");
        expect(spots.map((s) => markOf(room, s))).toEqual(marks.slice(0, 2));
        fits.add(marks.join());
      }
    }
    expect(fits.size).toBeGreaterThan(10);
  });

  it("is nowhere on the surface, in the last hall and on hand-made maps", () => {
    for (const level of [0, 10]) expect(questSpots(generateFloor(5, level))).toEqual([]);
    expect(questSpots(createWorld(1).room)).toEqual([]);
  });
});

describe("Free the Fifty", () => {
  it("has a key from every elite, until there is one for every cage", () => {
    const world = start(1);
    const [cage] = cages(world);
    const elite = addEnemy(world, 1, cage!.x, cage!.y, 100, true)!;
    const plain = addEnemy(world, 1, cage!.x, cage!.y)!;
    run(world, 60);
    elite.health = plain.health = 0;
    run(world, 2);
    expect(elite.state).toBe(EnemyState.Dying);
    expect(world.cageKeys).toBe(1);
    world.questDone[0] = 0b111;
    for (let i = 0; i < 40; i++) questElite(world);
    expect(world.cageKeys).toBe(CAGES - 3);
    const without = start(1, 1, 2);
    questElite(without);
    expect(without.cageKeys).toBe(0);
  });

  it("opens a plain cage with a key only, faster with up to three", () => {
    for (const [size, ticks] of [
      [1, 180],
      [2, 90],
      [3, 60],
      [10, 60],
    ] as const) {
      const world = start(size);
      const [cage] = cages(world);
      for (const hero of heroes(world)) put(hero, cage!);
      run(world, 200);
      expect([work(world), world.questDone[0]]).toEqual([0, 0]);
      world.cageKeys = 2;
      run(world, ticks - 1);
      expect(world.questDone[0]).toBe(0);
      expect(questState(world).work).toEqual([[Quest.Fifty, cage!.node, 10]]);
      run(world, 1);
      expect([world.questDone[0], world.cageKeys, world.gifts]).toEqual([1, 1, 2]);
      // It is open: nothing more happens.
      run(world, 400);
      expect([world.cageKeys, world.gifts, work(world)]).toEqual([1, 2, 0]);
    }
  });

  it("drains with nobody there, and does not count the downed and those who are away", () => {
    const world = start(3);
    const [cage] = cages(world);
    world.cageKeys = 1;
    const [a, b, c] = heroes(world) as [Hero, Hero, Hero];
    put(a, cage!);
    run(world, 50);
    expect(work(world)).toBe(50);
    put(b, cage!);
    b.away = true;
    run(world, 10);
    expect(work(world)).toBe(60);
    a.health = 0;
    run(world, 20);
    expect(work(world)).toBe(40);
    put(c, cage!);
    run(world, 5);
    expect(work(world)).toBe(45);
    put(c, world.room.spawn);
    run(world, 60);
    expect(work(world)).toBe(0);
  });

  it("opens a winch cage only while somebody else holds the winch", () => {
    const world = start(2);
    const [, cage, winch] = cages(world);
    expect([cage!.part, winch!.part]).toEqual([0, 1]);
    world.cageKeys = 1;
    const [a, b] = heroes(world) as [Hero, Hero];
    put(a, cage!);
    run(world, 200);
    expect(work(world)).toBe(0);
    put(b, winch!);
    run(world, 100);
    expect(work(world)).toBe(100);
    expect(questState(world).turned).toEqual([[Quest.Fifty, cage!.node, 1, 10]]);
    // With two about, it falls as soon as it is let go.
    put(b, world.room.spawn);
    run(world, 10);
    expect(work(world)).toBe(90);
    put(b, winch!);
    run(world, 90);
    expect(world.questDone[0]).toBe(0b10);
    expect(world.gifts).toBe(3);
  });

  it("leaves a hero who is alone ten seconds after the winch", () => {
    const world = start(2);
    const [, cage, winch] = cages(world);
    world.cageKeys = 1;
    const [a, b] = heroes(world) as [Hero, Hero];
    Object.assign(b, { health: 0, secondWindUsed: true });
    put(a, winch!);
    run(world, 1);
    // Not by the fallen friend: that would help them up.
    put(a, world.room.exit!);
    run(world, LATCH_TICKS - 100);
    put(a, cage!);
    run(world, 99);
    expect(work(world)).toBe(99);
    run(world, 1);
    expect(work(world)).toBe(98);
    put(a, winch!);
    run(world, 1);
    put(a, cage!);
    run(world, 180);
    expect(world.questDone[0]).toBe(0b10);
  });

  it("pays for the freed once, at the next camp, and with the last one everybody gets gear", () => {
    const world = start(3);
    const [cage] = cages(world);
    world.cageKeys = 1;
    put(world.heroes[0], cage!);
    run(world, 180);
    const { gold } = world;
    travel(world, "exit");
    expect([world.gold - gold, world.gifts, questState(world).gift]).toEqual([12, 0, 12]);
    travel(world, "up");
    travel(world, "exit");
    expect(world.gold - gold).toBe(12);

    const last = start(3, 9, 1);
    const [plain] = cages(last);
    last.questDone[0] = (2 ** CAGES - 1) & ~(1 << plain!.node);
    last.cageKeys = 1;
    put(last.heroes[1], plain!);
    run(last, 180);
    expect(presents(last, 4)).toEqual([0, 1, 2]);
    expect(freed(last.questDone[0])).toBe(PRISONERS);
    run(last, 200);
    expect(presents(last, 4)).toEqual([0, 1, 2]);
  });

  it("marks the elites not yet met, while keys are wanted", () => {
    const world = start(1);
    world.packsSpawned = world.packsSpawned.map(() => false);
    const elites = world.room.packs.flatMap((p, i) => (p.elite ? [i] : []));
    expect(questState(world).elitesAhead).toEqual(elites);
    world.packsSpawned[elites[0]!] = true;
    expect(questState(world).elitesAhead).toEqual(elites.slice(1));
    world.cageKeys = CAGES;
    expect(questState(world).elitesAhead).toEqual([]);
  });
});

/** The first floor of the seed on which keys lie, with at least this many. */
function withKeys(size: number, least: number): World {
  for (let seed = 1; seed < 200; seed++) {
    const world = start(size, 2, BOTH, seed);
    if (keySpots(world).length >= least) return world;
  }
  throw new Error("no such floor");
}
const keyAt = (spot: QuestSpot): number => spot.node - FIRST_KEY;

describe("The Sealed Doors", () => {
  it("has a key for whoever walks over it, one each, and swaps", () => {
    const world = withKeys(2, 2);
    const [first, second] = keySpots(world) as [QuestSpot, QuestSpot];
    const [a, b] = heroes(world) as [Hero, Hero];
    put(a, first);
    run(world, 1);
    expect(world.keyHolder[keyAt(first)]).toBe(0);
    put(b, first);
    run(world, 1);
    expect(world.keyHolder[keyAt(first)]).toBe(0);
    put(b, world.room.spawn);
    put(a, second);
    // Not in a fight, however long it takes.
    world.enemies = [dummyEnemy(900, second.x + 200, second.y, 1e6)];
    a.health = 1e6;
    run(world, 90);
    expect(world.keyHolder[keyAt(first)]).toBe(0);
    expect(questState(world).work).toEqual([]);
    world.enemies = [];
    put(a, second);
    // Not in passing, with one in hand.
    run(world, 59);
    expect(world.keyHolder[keyAt(second)]).toBe(KEY_LIES);
    expect(questState(world).work).toEqual([[Quest.Doors, second.node, 10]]);
    run(world, 1);
    expect(world.keyHolder[keyAt(second)]).toBe(0);
    expect(world.keyHolder[keyAt(first)]).toBe(KEY_LIES);
    // Somebody with free hands goes first.
    put(a, world.room.spawn);
    run(world, 1);
    put(a, first);
    put(b, first);
    run(world, 1);
    expect(world.keyHolder[keyAt(first)]).toBe(1);
    expect(world.keyHolder[keyAt(second)]).toBe(0);
  });

  it("never loses a key: it goes to somebody with free hands, or back to where it lay", () => {
    const world = withKeys(3, 2);
    const [first, second] = keySpots(world) as [QuestSpot, QuestSpot];
    const [a, b, c] = heroes(world) as [Hero, Hero, Hero];
    put(a, first);
    put(b, second);
    run(world, 1);
    removeHero(world, 0);
    run(world, 1);
    expect(world.keyHolder[keyAt(first)]).toBe(2);
    c.away = true;
    run(world, 1);
    // The one who is left is alone and can have both.
    expect(world.keyHolder[keyAt(first)]).toBe(1);
    expect(world.keyHolder[keyAt(second)]).toBe(1);
    // Two again: they share.
    c.away = false;
    run(world, 1);
    expect([first, second].map((s) => world.keyHolder[keyAt(s)]).sort()).toEqual([1, 2]);
    addHero(world, 0);
    b.away = true;
    c.away = true;
    world.heroes[0]!.health = 0;
    run(world, 1);
    const holders = [first, second].map((s) => world.keyHolder[keyAt(s)]);
    // Nobody stands: one goes to the free hands, the other back.
    expect(holders.sort()).toEqual([KEY_LIES, 0]);
  });

  it("hands the key that fits to a helper with a useless one", () => {
    const world = start(2, 2, BOTH);
    world.keyHolder = world.keyHolder.map((_, i) => (i < 2 ? 0 : i === 2 ? 1 : KEY_LIES));
    run(world, 1);
    expect(world.keyHolder.slice(0, 3).sort()).toEqual([KEY_LIES, 0, 1]);
    expect(world.keyHolder[2]).toBe(KEY_LIES);
  });

  it("opens only with both keys that fit, on both locks at once", () => {
    const world = start(3, 2);
    const [left, right] = locks(world);
    const [a, b, c] = heroes(world) as [Hero, Hero, Hero];
    world.keyHolder[0] = 0;
    world.keyHolder[2] = 1;
    put(a, left!);
    put(b, right!);
    run(world, 300);
    expect([work(world), world.questDone[1]]).toEqual([0, 0]);
    world.keyHolder[1] = 2;
    put(c, right!);
    run(world, 60);
    expect(work(world)).toBe(60);
    // The right keys on the wrong locks.
    put(a, right!);
    put(c, left!);
    run(world, 60);
    expect(work(world)).toBe(0);
    put(a, left!);
    put(c, right!);
    const { gold } = world;
    run(world, 120);
    expect(world.questDone[1]).toBe(1);
    expect(world.gold - gold).toBe(60);
    expect(world.keyHolder.slice(0, 4)).toEqual([KEY_USED, KEY_USED, KEY_USED, KEY_USED]);
    expect(presents(world, 3)).toEqual([0, 1, 2]);
    run(world, 300);
    expect(world.gold - gold).toBe(60);
    expect(presents(world, 3)).toEqual([0, 1, 2]);
    expect(world.questDone[1]).toBe(1);
  });

  it("lets a hero who is alone turn one lock after the other", () => {
    const world = start(1, 5);
    const [left, right] = locks(world);
    const [a] = heroes(world) as [Hero];
    world.keyHolder[4] = world.keyHolder[5] = 0;
    put(a, left!);
    run(world, 1);
    put(a, right!);
    run(world, 119);
    expect(world.questDone[1]).toBe(0);
    run(world, 1);
    expect(world.questDone[1]).toBe(0b10);
  });
});

/** Everything on this floor that can be done now, by putting the heroes where they are needed. */
function doFloor(world: World): void {
  const party = heroes(world);
  const [a] = party as [Hero];
  const b = party[1] ?? a;
  /** Alone it is one after the other. */
  const together = (first: Point, second: Point, ticks: number): void => {
    put(b, second);
    if (a === b) run(world, 1);
    put(a, first);
    run(world, ticks);
    calm(world);
  };
  for (let i = 0; i < 5; i++) questElite(world);
  const [plain, winched, winch] = cages(world);
  together(plain!, plain!, 180);
  together(winched!, winch!, 180);
  for (const spot of keySpots(world)) {
    if (keyAt(spot) % KEYS_PER_PLACE > 1 || world.keyHolder[keyAt(spot)] !== KEY_LIES) continue;
    put(party.find((h) => !world.keyHolder.includes(h.slot)) ?? a, spot);
    run(world, 1);
    calm(world);
  }
  const [left, right] = locks(world);
  if (!left || !right) return;
  const first = left.node * KEYS_PER_PLACE;
  const [one, two] = [world.keyHolder[first]!, world.keyHolder[first + 1]!];
  if (one < 0 || two < 0) return;
  put(world.heroes[two], right);
  if (one === two) run(world, 1);
  put(world.heroes[one], left);
  run(world, 121);
  calm(world);
}

describe("both quests from start to reward", () => {
  it.each([1, 3, 10])("with %i heroes, over all floors and back up again", (size) => {
    let wentUp = 0;
    for (const seed of [40, 41, 42, 43]) {
      const world = start(size, 1, BOTH, seed);
      for (;;) {
        doFloor(world);
        const { level } = world.room;
        if (level! % 3 === 0 && (world.questDone[1] & (1 << (level! / 3 - 1))) === 0) {
          wentUp++;
          const before = [...world.questDone, world.cageKeys, ...world.keyHolder];
          travel(world, "up");
          expect([...world.questDone, world.cageKeys, ...world.keyHolder]).toEqual(before);
          doFloor(world);
          travel(world, "exit");
        }
        if (level === 9) break;
        travel(world, "exit");
      }
      expect(summarise(world).quests).toEqual([
        [Quest.Fifty, 50, 50],
        [Quest.Doors, 3, 3],
      ]);
      expect(world.cageKeys).toBe(0);
    }
    expect(wentUp).toBeGreaterThan(0);
  });

  it("starts afresh with another world, and a late joiner sees how far it is", () => {
    const world = start(2);
    doFloor(world);
    const told = questState(world);
    catchUp(world, world.heroes[addHero(world, 5)]!);
    expect(questState(world)).toEqual(told);
    const { questDone, cageKeys, keyHolder, gifts } = start(2);
    expect([questDone, cageKeys, gifts]).toEqual([[0, 0, 0, 0, 0, 0], 0, 0]);
    expect(new Set(keyHolder)).toEqual(new Set([KEY_LIES]));
  });

  it("loses half-done work on the stairs, but nothing else", () => {
    const world = start(2);
    world.cageKeys = 3;
    put(world.heroes[0], cages(world)[0]!);
    run(world, 100);
    expect(work(world)).toBe(100);
    travel(world, "exit");
    travel(world, "up");
    expect([work(world), world.cageKeys]).toEqual([0, 3]);
  });
});

describe("quests and the merchant", () => {
  function camp(quests: number): World {
    const world = start(1, 1, quests);
    world.gold = 1000;
    put(world.heroes[0], world.room.exit!);
    world.heroes[0]!.ready = true;
    run(world, STAIR_TICKS + 1);
    expect(world.campTicks).toBeGreaterThan(0);
    return world;
  }
  const wares = (world: World): number[] =>
    shopState(world)
      .offers.map(([ware]) => ware)
      .filter((ware) => ware >= Ware.ChalkNote);

  it("offers her key and her rubbing only for a quest that is on and can use them", () => {
    expect(wares(camp(0))).toEqual([]);
    expect(wares(camp(1))).toEqual([Ware.CageKey]);
    expect(wares(camp(2))).toEqual([Ware.DoorRubbing]);
    const world = camp(BOTH);
    expect(wares(world)).toEqual([Ware.CageKey, Ware.DoorRubbing]);
    world.cageKeys = CAGES;
    world.questDone[1] = 1;
    expect(wares(world)).toEqual([]);
  });

  it("sells one key a camp, and one rubbing a place", () => {
    const world = camp(BOTH);
    expect(propose(world, 0, Ware.CageKey, EVERYBODY)).toBe(true);
    expect(propose(world, 0, Ware.CageKey, EVERYBODY)).toBe(false);
    expect(propose(world, 0, Ware.DoorRubbing, EVERYBODY)).toBe(true);
    const spent = [Ware.CageKey, Ware.DoorRubbing].map((w) => WARES[w].price(world, EVERYBODY));
    expect(world.gold).toBe(1000 - spent[0]! - spent[1]!);
    expect([world.cageKeys, world.rubbed]).toEqual([1, 1]);
    doneShopping(world, 0);
    pickBoon(world, 0, 0);
    run(world, 1);
    calm(world);
    put(world.heroes[0], world.room.exit!);
    world.heroes[0]!.ready = true;
    run(world, STAIR_TICKS + 1);
    expect([world.room.level, wares(world)]).toEqual([3, [Ware.CageKey]]);
  });
});

describe("a run with quests", () => {
  /** Two heroes who run about among fiends, and what became of everything but the quests. */
  function play(quests: number, ticks: number, level: number): { world: World; rest: number } {
    const world = createWorld(7, generateFloor(7, level));
    world.spawnPacks = true;
    world.quests = quests;
    for (let i = 0; i < 2; i++) addHero(world, i);
    for (let t = 0; t < ticks; t++) {
      const inputs = new Map<number, HeroInput>();
      for (const i of [0, 1]) {
        const angle = Math.floor(t / 90) * 2.4 + i;
        inputs.set(i, {
          stickX: Math.cos(angle),
          stickY: Math.sin(angle),
          buttons: t % 40 ? 0 : 1,
        });
      }
      step(world, inputs);
    }
    return { world, rest: hashWorld({ ...world, quests: 0 }) };
  }

  it("in which nobody does anything for them goes exactly like one without", () => {
    for (const level of [1, 3]) {
      const without = play(0, 2400, level);
      const withThem = play(BOTH, 2400, level);
      expect(withThem.world.questDone).toEqual([0, 0, 0, 0, 0, 0]);
      expect(withThem.rest).toBe(without.rest);
      expect(withThem.world.exitOpen).toBe(without.world.exitOpen);
      expect(withThem.world.room).toEqual(without.world.room);
    }
  });

  it("has none of it with no quest chosen: no keys, no gold, no message, no result", () => {
    const world = start(3, 2, 0);
    const [left, right] = locks(world);
    world.cageKeys = 5;
    world.keyHolder[0] = 0;
    world.keyHolder[1] = 1;
    put(world.heroes[0], left!);
    put(world.heroes[1], right!);
    put(world.heroes[2], cages(world)[0]!);
    const before = { ...world, questDone: [...world.questDone] };
    run(world, 300);
    for (let i = 0; i < 5; i++) questElite(world);
    expect(world.questDone).toEqual(before.questDone);
    expect([world.cageKeys, world.gold, world.drops]).toEqual([5, 0, []]);
    expect(questState(world)).toMatchObject({ active: 0, work: [], keyHolder: [] });
    expect(summarise(world).quests).toEqual([]);
    travel(world, "exit");
    expect(world.gold).toBe(0);
  });

  it("never bars the stairs, and is deterministic with a hash that knows all of it", () => {
    const world = start(2);
    travel(world, "exit");
    expect(world.room.level).toBe(2);
    expect(play(BOTH, 600, 1).rest).toBe(play(BOTH, 600, 1).rest);
    const base = hashWorld(world);
    const changes: ((w: World) => void)[] = [
      (w) => (w.quests = 1),
      (w) => (w.questDone = [1, 0, 0, 0, 0, 0]),
      (w) => (w.questDone = [0, 1, 0, 0, 0, 0]),
      (w) => (w.questWork = [0, 5]),
      (w) => (w.questLatch = [7]),
      (w) => (w.cageKeys = 4),
      (w) => (w.keyHolder = w.keyHolder.map((k, i) => (i ? k : 1))),
      (w) => (w.gifts = 3),
      (w) => (w.giftGold = 3),
      (w) => (w.rubbed = 1),
    ];
    const hashes = changes.map((change) => {
      const copy = { ...world };
      change(copy);
      return hashWorld(copy);
    });
    expect(new Set([base, ...hashes]).size).toBe(changes.length + 1);
  });

  it("has six quests of which every node is known", () => {
    const staff = ["afternoons", "table", "race", "card"];
    expect(QUESTS.map((q) => q.id)).toEqual(["fifty", "doors", ...staff]);
    expect(QUESTS.map((q) => q.nodes.length)).toEqual([18, 15, 3, 3, 3, 4]);
  });
});
