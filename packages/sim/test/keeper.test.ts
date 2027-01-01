/** The floorkeeper by the stairs down: where they stand, what they know, and the map they sell. */
import { describe, expect, it } from "vitest";
import {
  DOOR_REACH,
  DropKind,
  EVERYBODY,
  FINAL_FLOOR,
  HERO_RADIUS,
  KEEPER_RADIUS,
  KEY_USED,
  Quest,
  SHOP_TICKS,
  STAIR_ARRIVAL,
  STAIR_RADIUS,
  STAIR_TICKS,
  Ware,
  addHero,
  anyLeft,
  collide,
  createWorld,
  distanceMap,
  doneSpots,
  generateFloor,
  hasFloorMap,
  hashWorld,
  keeperSpot,
  mapPrice,
  packRun,
  packWorld,
  propose,
  questSpots,
  questState,
  questsHinted,
  removeHero,
  resumeRun,
  saveRun,
  secretDone,
  secretHinted,
  secretProgress,
  shopState,
  step,
  unpackRun,
  unpackWorld,
  vote,
  whatIsLeft,
  type Room,
  type World,
} from "../src/index";

const { FloorMap, NextMap } = Ware;
const run = (world: World, ticks: number): void => {
  for (let t = 0; t < ticks; t++) step(world, new Map());
};
const go = (world: World, slot: number, { x, y }: { x: number; y: number }): void =>
  void Object.assign(world.heroes[slot]!, { x, y });

/** Nobody fights here: all that is on the floor is what a test puts there. */
function floor(size: number, level = 1): World {
  const world = createWorld(3, generateFloor(3, level));
  world.spawnPacks = true;
  world.packsSpawned = world.packsSpawned.map(() => true);
  world.gold = 100;
  for (let i = 0; i < size; i++) addHero(world, i);
  run(world, 1);
  return world;
}
function atKeepers(size: number, level = 1): World {
  const world = floor(size, level);
  go(world, 0, keeperSpot(world.room)!);
  return world;
}
const left = (world: World) =>
  whatIsLeft({
    ...{ room: world.room, found: world.found, quest: questState(world), drops: world.drops },
    beaten: world.bossesBeaten,
    shrines: { count: world.shrineCount, used: world.shrineUsed[world.room.level!] ?? 0 },
  });
const offer = (world: World, map: number = FloorMap): number | undefined =>
  shopState(world).offers.find(([ware]) => ware === map)?.[2];
/** By the stairs, without the fights and the camp. */
const travel = (world: World, to: 1 | -1): void => {
  Object.assign(world, { travel: to, clearedTicks: 1 });
  run(world, STAIR_TICKS);
  world.campTicks = 0;
  world.packsSpawned = world.packsSpawned.map(() => true);
};

describe("the floorkeeper", () => {
  it("stands clear beside the stairs down on floors 1 to 9, and nowhere else", () => {
    for (let seed = 1; seed <= 150; seed++) {
      for (let level = 0; level <= FINAL_FLOOR; level++) {
        const room = generateFloor(seed * 100 + level, level);
        const at = keeperSpot(room);
        const where = `seed ${seed} floor ${level}`;
        if (level === 0 || level === FINAL_FLOOR) {
          expect(at, where).toBeUndefined();
          continue;
        }
        expect(at, where).toBeDefined();
        const { exit, containers, traps, shrines = [], secret } = room;
        const away = (p: { x: number; y: number }): number => Math.hypot(p.x - at!.x, p.y - at!.y);
        // Use beside one of them never means the other.
        expect(away(exit!), where).toBeGreaterThan(STAIR_RADIUS + KEEPER_RADIUS);
        expect(away(exit!), where).toBeLessThan(180);
        expect(away({ x: exit!.x, y: exit!.y + STAIR_ARRIVAL }), where).toBeGreaterThan(30);
        const things = [...containers, ...traps, ...shrines, ...questSpots(room)];
        for (const thing of [...things, ...(secret?.spots ?? [])]) {
          expect(away(thing), where).toBeGreaterThan(30);
        }
        for (const used of [...room.doors, ...shrines]) {
          expect(away(used), where).toBeGreaterThan(DOOR_REACH + KEEPER_RADIUS - 1);
        }
        const open: Room = { ...room, solid: room.walls as boolean[] };
        expect(collide(open, at!.x, at!.y, HERO_RADIUS), where).toEqual(at);
        const cell = Math.floor(at!.y / room.tile) * room.columns + Math.floor(at!.x / room.tile);
        expect(distanceMap(open, exit!)[cell], where).toBeGreaterThanOrEqual(0);
      }
    }
  }, 60_000);

  it("lists what is still on the floor", () => {
    const world = floor(3);
    expect(left(world)).toEqual({ secrets: 1, quests: 0, shrines: 2, loot: 0 });
    const at = { x: 1, y: 1 };
    world.drops.push(
      { ...at, kind: DropKind.Gold },
      { ...at, kind: DropKind.Potion },
      { ...at, kind: DropKind.Gear, owner: 0, slot: 0, rarity: 1, ticks: 0 },
    );
    world.shrineUsed[1] = 0b10;
    expect(left(world)).toEqual({ secrets: 1, quests: 0, shrines: 1, loot: 2 });
    Object.assign(world, { found: 0b1, drops: [] });
    world.shrineUsed[1] = 0b11;
    expect(anyLeft(left(world))).toBe(false);
  });

  it("does not count gear, which comes to its owner by itself, and sells no map for it", () => {
    const world = atKeepers(1);
    Object.assign(world, { found: 0b1 });
    world.shrineUsed[1] = 0b11111;
    const gear = { kind: DropKind.Gear, owner: 0, slot: 0, rarity: 1, ticks: 400 };
    world.drops = [{ ...world.room.spawn, ...gear }];
    expect(anyLeft(left(world))).toBe(false);
    expect(offer(world)).toBeUndefined();
    expect(propose(world, 0, FloorMap, EVERYBODY)).toBe(false);
    expect(world.gold).toBe(100);
    world.drops.push({ ...world.room.spawn, kind: DropKind.Gold });
    expect(offer(world)).toBe(10);
  });

  it("counts things of the quests that are used together as one, and the elites with keys", () => {
    const world = floor(2);
    world.quests = 1 << Quest.Fifty;
    // A plain cage and one with a winch.
    expect(questSpots(world.room).filter((s) => s.quest === Quest.Fifty)).toHaveLength(3);
    expect(left(world).quests).toBe(2);
    const elites = world.room.packs.flatMap((pack, i) => (pack.elite ? [i] : []));
    expect(elites.length).toBeGreaterThan(0);
    world.packsSpawned[elites[0]!] = false;
    expect(left(world).quests).toBe(3);
    world.questDone[Quest.Fifty] = 0b11;
    expect(left(world).quests).toBe(1);
    // A favour for a boss that has fallen is no longer of use.
    Object.assign(world, { quests: 1 << Quest.Afternoons });
    expect(left(world).quests).toBe(1);
    world.bossesBeaten = 1;
    expect(left(world).quests).toBe(0);
  });
});

describe("the floorkeeper's map", () => {
  it.each([
    [0, 1],
    [1, 1],
    [10, 1],
    [11, 2],
    [100, 10],
    [101, 11],
    [4999, 500],
  ])("costs with %i gold in the pot %i", (gold, price) => {
    expect(mapPrice(gold)).toBe(price);
  });

  it("is offered beside them only, and up for the vote by who is there", () => {
    const world = floor(3);
    expect(offer(world)).toBeUndefined();
    expect(propose(world, 0, FloorMap, EVERYBODY)).toBe(false);
    go(world, 0, keeperSpot(world.room)!);
    expect(offer(world)).toBe(10);
    // Nothing of the barrow is sold here.
    expect(shopState(world).offers.map(([ware]) => ware)).toEqual([FloorMap, NextMap]);
    for (const ware of [Ware.Soup, Ware.Wick]) {
      expect(propose(world, 0, ware, EVERYBODY)).toBe(false);
    }
    expect(propose(world, 1, FloorMap, EVERYBODY)).toBe(false);
    expect(propose(world, 0, FloorMap, 0)).toBe(false);
    expect(propose(world, 0, FloorMap, EVERYBODY)).toBe(true);
    expect([world.gold, hasFloorMap(world)]).toEqual([100, false]);
    // The others agree from where they are.
    expect(vote(world, 1, FloorMap, EVERYBODY, true)).toBe(true);
    expect([world.gold, hasFloorMap(world)]).toEqual([90, true]);
    expect(world.bought).toEqual([{ ware: FloorMap, target: EVERYBODY, price: 10 }]);
  });

  it("is not on the barrow in a camp", () => {
    const world = atKeepers(1);
    world.campTicks = SHOP_TICKS;
    expect(offer(world)).toBeUndefined();
    expect(propose(world, 0, FloorMap, EVERYBODY)).toBe(false);
  });

  it("marks what the map otherwise gives away late", () => {
    const world = atKeepers(1);
    expect([questsHinted(world), secretHinted(world)]).toEqual([false, false]);
    propose(world, 0, FloorMap, EVERYBODY);
    expect([questsHinted(world), secretHinted(world)]).toEqual([true, true]);
    expect(secretProgress(world).hint).toBe(true);
    // Of this floor only.
    world.room = generateFloor(4, 2);
    expect([hasFloorMap(world), questsHinted(world), secretHinted(world)]).toEqual(
      Array(3).fill(false),
    );
  });

  it("cannot be paid twice, also not after the stairs down and up again", () => {
    const world = atKeepers(2);
    propose(world, 0, FloorMap, EVERYBODY);
    vote(world, 1, FloorMap, EVERYBODY, true);
    expect(world.gold).toBe(90);
    // Late and doubled messages.
    expect(vote(world, 1, FloorMap, EVERYBODY, true)).toBe(false);
    expect(propose(world, 0, FloorMap, EVERYBODY)).toBe(false);
    run(world, 5);
    expect([world.gold, offer(world)]).toEqual([90, undefined]);

    travel(world, 1);
    expect([world.room.level, hasFloorMap(world), world.bought]).toEqual([2, false, []]);
    travel(world, -1);
    expect([world.room.level, hasFloorMap(world)]).toEqual([1, true]);
    const { gold } = world;
    go(world, 0, keeperSpot(world.room)!);
    expect(offer(world)).toBeUndefined();
    expect(propose(world, 0, FloorMap, EVERYBODY)).toBe(false);
    expect(world.gold).toBe(gold);
  });

  it("is not sold without gold, nor where nothing is left", () => {
    const world = atKeepers(1);
    world.gold = 0;
    // They name the price all the same.
    expect(offer(world)).toBe(1);
    expect(propose(world, 0, FloorMap, EVERYBODY)).toBe(false);
    Object.assign(world, { gold: 50, found: 1 });
    world.shrineUsed[1] = 0b11111;
    expect(offer(world)).toBeUndefined();
    expect(propose(world, 0, FloorMap, EVERYBODY)).toBe(false);
    expect(world.gold).toBe(50);
  });

  it("is no longer up for the vote once nobody is there, and counts without who has left", () => {
    const world = atKeepers(3);
    propose(world, 0, FloorMap, EVERYBODY);
    run(world, 1);
    expect(world.proposals).toHaveLength(1);
    go(world, 0, world.room.spawn);
    run(world, 1);
    expect(world.proposals).toEqual([]);
    expect(vote(world, 1, FloorMap, EVERYBODY, true)).toBe(false);

    go(world, 0, keeperSpot(world.room)!);
    propose(world, 0, FloorMap, EVERYBODY);
    removeHero(world, 1);
    removeHero(world, 2);
    expect(world.gold).toBe(100);
    run(world, 1);
    expect([world.gold, hasFloorMap(world)]).toEqual([90, true]);
  });

  it("is sold on a boss's floor only once the stairs are free", () => {
    const world = atKeepers(1, 3);
    world.bossesBeaten = 0;
    run(world, 1);
    go(world, 0, keeperSpot(world.room)!);
    expect(world.exitOpen).toBe(false);
    expect(offer(world)).toBeUndefined();
    world.bossesBeaten = 1;
    run(world, 1);
    expect(world.exitOpen).toBe(true);
    expect(offer(world)).toBe(10);
  });

  it("is kept in a run saved at any moment and in one saved at the stairs", () => {
    const world = atKeepers(1);
    const before = hashWorld(world);
    propose(world, 0, FloorMap, EVERYBODY);
    expect(hashWorld(world)).not.toBe(before);
    const again = unpackWorld(JSON.parse(JSON.stringify(packWorld(world))))!;
    expect([hasFloorMap(again), hashWorld(again)]).toEqual([true, hashWorld(world)]);
    const saved = unpackRun(JSON.parse(JSON.stringify(packRun(saveRun(world)))))!;
    const below = resumeRun(saved, world, []);
    expect([below.room.level, below.floorMaps]).toEqual([2, world.floorMaps]);
    expect(hasFloorMap(below)).toBe(false);
  });
});

describe("the map of the next floor", () => {
  const found = (world: World) => [questsHinted(world), secretHinted(world)];

  it("is bought beside them by the vote, and marks everything on arrival", () => {
    const world = atKeepers(3);
    expect(offer(world, NextMap)).toBe(10);
    expect(propose(world, 1, NextMap, EVERYBODY)).toBe(false);
    expect(propose(world, 0, NextMap, EVERYBODY)).toBe(true);
    expect([world.gold, world.floorMaps]).toEqual([100, 0]);
    expect(vote(world, 2, NextMap, EVERYBODY, true)).toBe(true);
    expect([world.gold, hasFloorMap(world), hasFloorMap(world, 2)]).toEqual([90, false, true]);
    // Nothing of this floor is given away, and its own map is still for sale.
    expect(found(world)).toEqual([false, false]);
    expect([offer(world), offer(world, NextMap)]).toEqual([9, undefined]);
    expect(propose(world, 0, NextMap, EVERYBODY)).toBe(false);
    travel(world, 1);
    expect([world.room.level, hasFloorMap(world), ...found(world)]).toEqual([2, true, true, true]);
    // Down there that one is not sold again, but the next is.
    go(world, 0, keeperSpot(world.room)!);
    expect([offer(world), offer(world, NextMap)]).toEqual([undefined, 9]);
  });

  it("can be up for the vote together with this floor's, each with its own yes", () => {
    const world = atKeepers(2);
    propose(world, 0, FloorMap, EVERYBODY);
    propose(world, 0, NextMap, EVERYBODY);
    expect(world.proposals).toHaveLength(2);
    vote(world, 1, NextMap, EVERYBODY, true);
    expect([world.gold, world.floorMaps]).toEqual([90, 0b100]);
    vote(world, 1, FloorMap, EVERYBODY, true);
    expect([world.gold, world.floorMaps]).toEqual([81, 0b110]);
    // Out of reach of the keeper nothing stays up for the vote.
    const other = atKeepers(2);
    propose(other, 0, NextMap, EVERYBODY);
    go(other, 0, other.room.spawn);
    run(other, 1);
    expect(other.proposals).toEqual([]);
  });

  it("is sold on floors 1 to 8: below the last there is only the hall", () => {
    for (let level = 1; level <= 9; level++) {
      const world = floor(1, level);
      world.bossesBeaten = Math.floor(level / 3);
      run(world, 1);
      go(world, 0, keeperSpot(world.room)!);
      expect(offer(world, NextMap) !== undefined, `floor ${level}`).toBe(level < 9);
    }
  });

  it("counts what is known of a floor the party has been on, and is not sold for nothing", () => {
    const world = atKeepers(1);
    world.quests = 1 << Quest.Fifty;
    travel(world, 1);
    travel(world, -1);
    go(world, 0, keeperSpot(world.room)!);
    expect(offer(world, NextMap)).toBe(10);
    // The secret is found and the shrine used, but there are cages, and elites with keys.
    Object.assign(world, { found: 0b10 });
    world.shrineUsed[2] = 0b11111;
    expect(offer(world, NextMap)).toBe(10);
    // Both cages of floor 2 are open.
    world.questDone[Quest.Fifty] = 0b1100;
    expect(offer(world, NextMap)).toBe(10);
    // Once the party has been further down, no elites come back there.
    world.deepest = 3;
    expect(offer(world, NextMap)).toBeUndefined();
    expect(propose(world, 0, NextMap, EVERYBODY)).toBe(false);
    world.shrineUsed[2] = 0;
    expect(offer(world, NextMap)).toBe(10);
  });

  it("is made of the floor that the stairs lead to, and does not change the run", () => {
    const world = atKeepers(1);
    const before = hashWorld(world);
    offer(world, NextMap);
    expect(hashWorld(world)).toBe(before);
    travel(world, 1);
    const spots = questSpots(world.room);
    expect(spots).toEqual(questSpots(generateFloor(4, 2)));
  });

  it("is not on the barrow in a camp, and is kept with the run", () => {
    const world = atKeepers(2);
    propose(world, 0, NextMap, EVERYBODY);
    const open = unpackWorld(JSON.parse(JSON.stringify(packWorld(world))))!;
    expect([open.proposals, hashWorld(open)]).toEqual([world.proposals, hashWorld(world)]);
    vote(world, 1, NextMap, EVERYBODY, true);
    const saved = unpackRun(JSON.parse(JSON.stringify(packRun(saveRun(world)))))!;
    const below = resumeRun(saved, world, []);
    expect([below.room.level, hasFloorMap(below)]).toEqual([2, true]);
    world.campTicks = SHOP_TICKS;
    world.floorMaps = 0;
    expect(offer(world, NextMap)).toBeUndefined();
    expect(propose(world, 0, NextMap, EVERYBODY)).toBe(false);
  });
});

describe("the places that are done", () => {
  it("are cages, doors and steps of the quests that are on, one for each, and no keys", () => {
    const world = floor(1, 2);
    world.quests = (1 << Quest.Fifty) | (1 << Quest.Doors);
    const done = () => doneSpots(world.room, questState(world));
    expect(done()).toEqual([]);
    world.questDone[Quest.Fifty] = 0b1100;
    world.questDone[Quest.Doors] = 0b1;
    world.keyHolder = world.keyHolder.map(() => KEY_USED);
    expect(done().map(({ quest, node, part }) => [quest, node, part])).toEqual([
      [Quest.Fifty, 2, 0],
      [Quest.Fifty, 3, 0],
      [Quest.Doors, 0, 0],
    ]);
    world.quests = 1 << Quest.Doors;
    expect(done()).toHaveLength(1);
  });

  it("have the secret from the tick it is found", () => {
    const room = generateFloor(3, 2);
    expect([secretDone(room, 0b101), secretDone(room, 0b010)]).toEqual([false, true]);
    expect(secretDone(generateFloor(3, FINAL_FLOOR), 0xffff)).toBe(false);
  });
});
