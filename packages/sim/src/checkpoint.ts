/**
 * The run as it was when a boss fell, or when the party took the stairs, and the way back to it: the
 * party arrives on the next floor as if it had taken the stairs right then. Whoever runs the world
 * keeps it, also in a file (`packRun`). The design is in docs/specs/run.md, "Down, win, lose, again".
 */
import { fromRuns, isHeroClass, toRuns, type HeroClassValue } from "@couch-crawl/protocol";
import { POTIONS_AT_START, POTIONS_MOST } from "./abilities";
import { BOONS_BEFORE, catchUp, noBoons, withNewBoons } from "./boons";
import { takeChests } from "./chests";
import { generateFloor } from "./floor";
import { noGear, stepGear } from "./gear";
import { DropKind } from "./loot";
import { Difficulty } from "./recovery";
import { beyond, newStats } from "./run";
import { Shrine } from "./shrines";
import { heroSpeed } from "./strength";
import { addHero, createWorld, resetRoom, type Hero, type World } from "./world";

/** What a hero keeps: everything else is as fresh as after any staircase. */
export type KeptHero = Pick<
  Hero,
  "heroClass" | "boons" | "gear" | "stats" | "potions" | "shrine" | "shrineTicks"
>;

/** What the party keeps. Plain values, or lists and maps that are copied both ways. */
type KeptWorld = Pick<
  World,
  | "seed"
  | "difficulty"
  | "room"
  | "spawnPacks"
  | "intros"
  | "gold"
  | "found"
  | "fallen"
  | "revives"
  | "bossesBeaten"
  | "interventions"
  | "interventionsTogether"
  | "puzzle"
  | "hazards"
  | "quests"
  | "questDone"
  | "cageKeys"
  | "keyHolder"
  | "gifts"
  | "rubbed"
  | "floorMaps"
  | "runTicks"
  | "floorTicks"
  | "shrineUsed"
  | "shrineStood"
  | "deepest"
  | "exploredBefore"
  | "explored"
  | "broken"
  | "deepBroken"
>;

export interface SavedRun {
  /** The floor it leads to, and which way the party takes the stairs: 1 down, -1 up. */
  floor: number;
  travel: World["travel"];
  world: KeptWorld;
  /** By slot at that moment. */
  heroes: (KeptHero | undefined)[];
}

/** A copy that shares no list with the hero. */
export const keepHero = (hero: KeptHero): KeptHero => ({
  heroClass: hero.heroClass,
  boons: [...hero.boons],
  gear: [...hero.gear],
  stats: { ...hero.stats },
  potions: hero.potions,
  shrine: hero.shrine,
  shrineTicks: hero.shrineTicks,
});

const keepWorld = (world: KeptWorld): KeptWorld => ({
  seed: world.seed,
  difficulty: world.difficulty,
  // Only its seed and level matter: the party leaves it at once.
  room: world.room,
  spawnPacks: world.spawnPacks,
  intros: world.intros,
  gold: world.gold,
  found: world.found,
  fallen: world.fallen,
  revives: world.revives,
  bossesBeaten: world.bossesBeaten,
  interventions: [...world.interventions],
  interventionsTogether: world.interventionsTogether,
  puzzle: world.puzzle,
  hazards: world.hazards,
  quests: world.quests,
  questDone: [...world.questDone],
  cageKeys: world.cageKeys,
  keyHolder: [...world.keyHolder],
  gifts: world.gifts,
  rubbed: world.rubbed,
  floorMaps: world.floorMaps,
  runTicks: world.runTicks,
  floorTicks: world.floorTicks.slice(),
  shrineUsed: world.shrineUsed.slice(),
  shrineStood: world.shrineStood.slice(),
  deepest: world.deepest,
  broken: [...world.broken],
  deepBroken: [...world.deepBroken],
  explored: new Set(world.explored),
  exploredBefore: new Map([...world.exploredBefore].map(([level, seen]) => [level, new Set(seen)])),
});

/**
 * To be called in the tick a boss has fallen, with floors still below it, and just before the party
 * arrives on another floor, with the way it goes. Gear that lies there, the boss's own above all, and what is in the chests is counted as
 * taken, as on leaving a floor.
 */
export function saveRun(world: World, travel: World["travel"] = 1): SavedRun {
  const copy: World = {
    ...world,
    heroes: world.heroes.map((hero) => hero && { ...hero, ...keepHero(hero) }),
    chests: world.chests.map((chest) => ({ ...chest })),
  };
  for (const drop of world.drops) {
    if (drop.kind === DropKind.Gear) stepGear(copy, { ...drop }, true);
  }
  takeChests(copy);
  return {
    floor: beyond(world.room.level ?? 0, travel),
    travel,
    world: keepWorld(copy),
    heroes: copy.heroes.map((hero) => hero && keepHero(hero)),
  };
}

/** Who plays on: with what they had, or, for those who came later, as a late joiner. */
export interface Returning {
  slot: number;
  heroClass: HeroClassValue;
  kept: KeptHero | undefined;
}

/**
 * A new world from a saved run, which stays as it is and can be used again. The tick and the
 * generator go on from `now`: the floors are the same, the luck on them is not. Nor is a boss
 * introduced again.
 */
export function resumeRun(
  saved: SavedRun,
  now: Pick<World, "tick" | "rng" | "introsSeen">,
  party: readonly Returning[],
): World {
  const { seed, room, difficulty } = saved.world;
  const world = Object.assign(createWorld(seed, room, difficulty), keepWorld(saved.world), {
    tick: now.tick,
    rng: now.rng,
    introsSeen: now.introsSeen,
  });
  for (const { slot, heroClass, kept } of party) {
    if (addHero(world, slot, kept?.heroClass ?? heroClass) === -1) continue;
    const hero = world.heroes[slot]!;
    if (kept) {
      Object.assign(hero, keepHero(kept));
      hero.speed = heroSpeed(hero);
    }
    // Who came later, or was away for a while, gets what the others have had.
    catchUp(world, hero);
  }
  world.travel = saved.travel;
  resetRoom(world);
  return world;
}

/**
 * Goes up with every change after which an older file would be read wrongly without looking so. A run
 * in format 1, from before several bosses could be weakened together, is still read, and one in
 * format 2, from before the floorkeeper sold maps.
 */
export const RUN_FORMAT = 3;

/** A run as plain JSON. Not its heroes: whoever keeps it knows whose they are. */
export function packRun({ floor, travel, world }: SavedRun) {
  const { room, explored, exploredBefore, floorTicks, shrineUsed, shrineStood, ...plain } = world;
  const levels = Math.max(-1, ...exploredBefore.keys()) + 1;
  // By level, and nothing is known of some: JSON has no gaps.
  const whole = (list: number[]): number[] => Array.from(list, (n) => n ?? 0);
  return {
    format: RUN_FORMAT,
    floor,
    travel,
    from: [room.seed ?? 0, room.level ?? 0],
    world: {
      ...plain,
      floorTicks: whole(floorTicks),
      shrineUsed: whole(shrineUsed),
      shrineStood: whole(shrineStood),
    },
    explored: toRuns(explored),
    before: Array.from({ length: levels }, (_, level) => toRuns(exploredBefore.get(level) ?? [])),
  };
}

const isPlain = (value: unknown): boolean =>
  Array.isArray(value)
    ? value.every(isPlain)
    : typeof value === "boolean" || Number.isFinite(value);

/** Same fields with the same kinds of values; lists that are not empty in `like` also as long. */
function sameShape(value: unknown, like: unknown): boolean {
  if (Array.isArray(like)) {
    const long = Array.isArray(value) && (like.length === 0 || value.length === like.length);
    return long && isPlain(value);
  }
  if (typeof like !== "object" || like === null) {
    return typeof value === typeof like && (typeof value === "string" || isPlain(value));
  }
  if (typeof value !== "object" || value === null) return false;
  const [mine, known] = [value as Record<string, unknown>, like as Record<string, unknown>];
  return (
    Object.keys(mine).length === Object.keys(known).length &&
    Object.keys(known).every((key) => key in mine && sameShape(mine[key], known[key]))
  );
}

/** A run of format 1 or 2 by the names of this one; anything else as it is. */
function inWordsOfNow(value: unknown): unknown {
  if (typeof value !== "object" || value === null) return value;
  const { format, world } = value as Record<string, unknown>;
  if ((format !== 1 && format !== 2) || typeof world !== "object" || world === null) return value;
  const added = format === 1 ? { interventionsTogether: 0, floorMaps: 0 } : { floorMaps: 0 };
  if (Object.keys(added).some((name) => Object.hasOwn(world, name))) return undefined;
  return { ...value, format: RUN_FORMAT, world: { ...world, ...added } };
}

/** What `packRun` has made; undefined for anything that does not fit this version of the game. */
export function unpackRun(file: unknown): SavedRun | undefined {
  const value = inWordsOfNow(file);
  // `from` has a length to compare; the other lists that grow are empty in a new world.
  const fresh = createWorld(0);
  const like = packRun({ floor: 1, travel: 1, world: keepWorld(fresh), heroes: [] });
  if (!sameShape(value, like)) return undefined;
  const { format, travel, from, world, explored, before } = value as typeof like;
  if (format !== RUN_FORMAT || (travel !== 1 && travel !== -1)) return undefined;
  if (!Object.values(Difficulty).includes(world.difficulty)) return undefined;
  return {
    // Not what the file says: the Casting Hall followed the last one before there was a Foundry.
    floor: beyond(from[1]!, travel),
    travel,
    world: {
      ...world,
      room: generateFloor(from[0]!, from[1]!),
      explored: new Set(fromRuns(explored)),
      exploredBefore: new Map(
        before.flatMap((runs, level) =>
          runs.length > 0 ? [[level, new Set(fromRuns(runs))] as const] : [],
        ),
      ),
    },
    heroes: [],
  };
}

/**
 * A hero's belongings from a file, or undefined if it cannot be that. From before potions were counted
 * they have as many as at the start, and from before the Battlemage and the Rogue none of their boons.
 */
export function readKeptHero(value: unknown): KeptHero | undefined {
  const like: KeptHero = {
    ...{ heroClass: 0, boons: noBoons(), gear: noGear(), stats: newStats() },
    ...{ potions: 0, shrine: Shrine.None, shrineTicks: 0 },
  };
  let now = value;
  if (typeof value === "object" && value !== null) {
    const { boons } = value as { boons?: unknown };
    const old = Array.isArray(boons) && boons.length === BOONS_BEFORE;
    now = {
      ...(Object.hasOwn(value, "potions") ? {} : { potions: POTIONS_AT_START }),
      ...value,
      ...(old ? { boons: withNewBoons(boons as number[]) } : {}),
    };
  }
  if (!sameShape(now, like)) return undefined;
  const { heroClass, potions } = now as KeptHero;
  const carries = Number.isInteger(potions) && potions >= 0 && potions <= POTIONS_MOST;
  return isHeroClass(heroClass) && carries ? (now as KeptHero) : undefined;
}
