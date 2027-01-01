/**
 * The floorkeeper by the stairs down (docs/specs/floorkeeper.md): where they stand, what they know
 * is still on the floor, the map that marks all of it, and the one of the floor below. Both are
 * bought like a ware of the camp merchant (merchant.ts). Pure, and shared by server and client: a
 * client knows as much of its floor.
 */
import type { QuestState } from "@couch-crawl/protocol";
import { DOOR_REACH, HERO_RADIUS, STAIR_ARRIVAL } from "./constants";
import { generateFloor } from "./floor";
import { DropKind, type Drop } from "./loot";
import {
  FIRST_KEY,
  KEYS_PER_PLACE,
  KEY_LIES,
  Quest,
  elitesWithKeys,
  favourLate,
  nodeOf,
  questSpots,
  questState,
  type QuestSpot,
} from "./quests";
import { collide, lineOfSight, type Point, type Room } from "./room";
import { FINAL_FLOOR, LAST_FLOOR } from "./run";
import { shrinesFor } from "./shrines";
import { heroCount, type World } from "./world";

/** So close to them one hears what they know, and can put the map up for the vote. */
export const KEEPER_RADIUS = 70;
/** From the middle of the stairs: Use never means both, and nobody stands in the way. */
const NEAREST = 120;
const FURTHEST = 170;
/** No thing of the floor closer to them than this; doors and shrines, which Use is for too, further. */
const ELBOW_ROOM = 34;
const FROM_USE = KEEPER_RADIUS + DOOR_REACH;
const WIDE = HERO_RADIUS + 10;
const DIRECTIONS = 16;
/** Behind the stairs as one looks at them, so that they hide nothing. */
const BEHIND = -Math.PI * 0.75;

/** A floor's place for them never changes, and it is asked for in every frame. */
const known = new WeakMap<Room, Point | null>();

/**
 * Where they stand, or undefined on a floor without them: the village and the halls. It is worked
 * out from the floor and is no part of it, so a floor is what it was before there was a keeper.
 */
export function keeperSpot(room: Room): Point | undefined {
  let at = known.get(room);
  if (at === undefined) known.set(room, (at = place(room) ?? null));
  return at ?? undefined;
}

function place(room: Room): Point | undefined {
  const { exit, level = 0, seed, containers, traps, shrines = [], secret } = room;
  if (!exit || seed === undefined || level < 1 || level >= FINAL_FLOOR) return undefined;
  // Doors and what a secret opens do not move them.
  const walls: Room = { ...room, solid: room.walls as boolean[] };
  const things: Point[] = [
    ...[...containers, ...traps, ...shrines, ...questSpots(room), ...(secret?.spots ?? [])],
    { x: exit.x, y: exit.y + STAIR_ARRIVAL },
  ];
  const used: Point[] = [...room.doors, ...shrines];
  const near = (all: readonly Point[], at: Point, reach: number): boolean =>
    all.some((o) => Math.hypot(o.x - at.x, o.y - at.y) < reach);

  for (let away = NEAREST; away <= FURTHEST; away += 10) {
    // Straight behind first, then ever further round to either side.
    for (let i = 0; i <= DIRECTIONS; i++) {
      const turn = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * ((2 * Math.PI) / DIRECTIONS);
      const at = {
        x: Math.round(exit.x + Math.cos(BEHIND + turn) * away),
        y: Math.round(exit.y + Math.sin(BEHIND + turn) * away),
      };
      const free = collide(walls, at.x, at.y, WIDE);
      if (Math.hypot(free.x - at.x, free.y - at.y) > 0.01) continue;
      if (near(things, at, ELBOW_ROOM) || near(used, at, FROM_USE)) continue;
      if (lineOfSight(walls, exit, at)) return at;
    }
  }
  return undefined;
}

/** What is still of use of the quests: closed cages with their winches, shut doors, lying keys. */
export const openSpots = (
  room: Room,
  { active, done, keyHolder }: QuestState,
  beaten: number,
): QuestSpot[] =>
  questSpots(room).filter((spot) => {
    const { quest, node } = spot;
    if (favourLate(quest, beaten)) return false;
    if ((active & (1 << quest)) === 0 || (done[quest]! & (1 << node)) !== 0) return false;
    return nodeOf(spot).kind !== "key" || keyHolder[node - FIRST_KEY] === KEY_LIES;
  });

/**
 * The places where the party has done what there was to do: cages, doors and steps, one spot for each.
 * Not keys: a key is a thing, it comes and goes, and its door says when it is done.
 */
export const doneSpots = (room: Room, { active, done }: QuestState): QuestSpot[] =>
  questSpots(room).filter(
    (spot) =>
      spot.part === 0 &&
      nodeOf(spot).kind !== "key" &&
      (active & (1 << spot.quest)) !== 0 &&
      (done[spot.quest]! & (1 << spot.node)) !== 0,
  );

/** Those still of use that the map shows: after the merchant's rubbing only the keys that fit. */
export function markedSpots(room: Room, quest: QuestState, beaten: number): QuestSpot[] {
  const place = Math.floor(((room.level ?? 1) - 1) / 3);
  const told = (quest.rubbed & (1 << place)) !== 0;
  const fits = (key: number): boolean =>
    Math.floor(key / KEYS_PER_PLACE) === place && key % KEYS_PER_PLACE < 2;
  return openSpots(room, quest, beaten).filter(
    (s) => !told || s.quest !== Quest.Doors || s.node < FIRST_KEY || fits(s.node - FIRST_KEY),
  );
}

/** Its secret has been found, in this visit or an earlier one. */
export const secretDone = ({ secret, level = 0 }: Room, found: number): boolean =>
  !!secret && (found & (1 << (level - 1))) !== 0;

/** What is known of a floor, by whoever runs it and by every client. */
export interface FloorSight {
  room: Room;
  /** One bit for every floor whose secret was found. */
  found: number;
  quest: QuestState;
  beaten: number;
  shrines: { count: number; used: number };
  drops: readonly Pick<Drop, "kind">[];
}

/**
 * How many of each are still on the floor. Barrels are not counted: there may be nothing in them. Nor
 * is gear: it flies to its owner by itself, at the latest when the party leaves (gear.ts).
 */
export interface Left {
  secrets: number;
  /** Things of the quests; two that are used together are one. With the elites that have keys. */
  quests: number;
  shrines: number;
  /** Gold and potions on the ground. */
  loot: number;
}

/** What stays on the ground until somebody takes it. */
export const staysLying = ({ kind }: Pick<Drop, "kind">): boolean => kind !== DropKind.Gear;

export function whatIsLeft({ room, found, quest, beaten, shrines, drops }: FloorSight): Left {
  const things = markedSpots(room, quest, beaten).map((s) => `${s.quest}.${s.node}`);
  let waiting = 0;
  for (let i = 0; i < shrines.count; i++) if ((shrines.used & (1 << i)) === 0) waiting++;
  return {
    secrets: room.secret && !secretDone(room, found) ? 1 : 0,
    quests: new Set(things).size + quest.elitesAhead.length,
    shrines: waiting,
    loot: drops.filter(staysLying).length,
  };
}

export const anyLeft = (left: Left): boolean => Object.values(left).some((n) => n > 0);

const leftIn = (world: World): Left =>
  whatIsLeft({
    ...{ room: world.room, found: world.found, quest: questState(world), drops: world.drops },
    beaten: world.bossesBeaten,
    shrines: { count: world.shrineCount, used: world.shrineUsed[world.room.level ?? 0] ?? 0 },
  });

/** The floor below never changes, and making it takes some milliseconds. */
const beneath = new WeakMap<Room, Room>();

/** The dungeon floor below this one: under the last there is only the hall, with nothing to look for. */
function floorBelow(room: Room): Room | undefined {
  const { seed, level = 0 } = room;
  if (seed === undefined || level < 1 || level >= LAST_FLOOR) return undefined;
  let below = beneath.get(room);
  if (!below) beneath.set(room, (below = generateFloor((seed + 1) >>> 0, level + 1)));
  return below;
}

/**
 * What the party would find on the floor below if it went down now. Nothing lies there: loot comes
 * with fights and barrels, and what was left there is gone. The shrines are as many as stand for a
 * party of this size, and elites come back only on the lowest floor there has been.
 */
function leftBelow(world: World): Left | undefined {
  const room = floorBelow(world.room);
  if (!room) return undefined;
  const level = room.level!;
  const beaten = level < world.deepest;
  return whatIsLeft({
    ...{ room, found: world.found, beaten: world.bossesBeaten, drops: [] },
    quest: {
      ...questState(world),
      elitesAhead: beaten ? [] : elitesWithKeys(world, room, []),
    },
    shrines: {
      count: Math.max(world.shrineStood[level] ?? 0, shrinesFor(heroCount(world))),
      used: world.shrineUsed[level] ?? 0,
    },
  });
}

/** A tenth of the party's gold, and never nothing. */
export const mapPrice = (gold: number): number => Math.max(Math.ceil(gold / 10), 1);

const levelOf = (world: World): number => world.room.level ?? 0;
/** The party has the map of this floor, or of that level, from this visit, an earlier one or above. */
export const hasFloorMap = (world: World, level = levelOf(world)): boolean =>
  (world.floorMaps & (1 << level)) !== 0;
export const takeFloorMap = (world: World): void => void (world.floorMaps |= 1 << levelOf(world));
export const takeNextMap = (world: World): void =>
  void (world.floorMaps |= 1 << (levelOf(world) + 1));

/** Whether this hero, or anybody, is at the floorkeeper's, who waits until a boss is beaten. */
export function atKeeper(world: World, slot?: number): boolean {
  const at = world.exitOpen ? keeperSpot(world.room) : undefined;
  return (
    !!at &&
    world.heroes.some(
      (h) =>
        !!h &&
        (slot === undefined || h.slot === slot) &&
        h.health > 0 &&
        Math.hypot(h.x - at.x, h.y - at.y) <= KEEPER_RADIUS,
    )
  );
}

/** Once for each floor, to a party that is there, and only if there is something to mark. */
export const canSellMap = (world: World): boolean =>
  !hasFloorMap(world) && atKeeper(world) && anyLeft(leftIn(world));

/** The same for the map of the floor below. Who buys it here is not sold it again down there. */
export function canSellNextMap(world: World): boolean {
  if (hasFloorMap(world, levelOf(world) + 1) || !atKeeper(world)) return false;
  const left = leftBelow(world);
  return !!left && anyLeft(left);
}
