/**
 * The run as it was when a boss fell, or when the party left the last floor for good, and the way
 * back to it: the party arrives on the floor below as if it had taken the stairs right then. Whoever
 * runs the world keeps it. The design is in docs/specs/run.md, "Down, win, lose, again".
 */
import type { HeroClassValue } from "@couch-crawl/protocol";
import { catchUp } from "./boons";
import { stepGear } from "./gear";
import { DropKind } from "./loot";
import { heroSpeed } from "./strength";
import { addHero, createWorld, resetRoom, type Hero, type World } from "./world";

/** What a hero keeps: everything else is as fresh as after any staircase. */
export type KeptHero = Pick<
  Hero,
  "heroClass" | "boons" | "gear" | "stats" | "shrine" | "shrineTicks"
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
  | "puzzle"
  | "hazards"
  | "quests"
  | "questDone"
  | "cageKeys"
  | "keyHolder"
  | "gifts"
  | "rubbed"
  | "runTicks"
  | "floorTicks"
  | "shrineUsed"
  | "shrineStood"
  | "deepest"
  | "exploredBefore"
  | "explored"
>;

export interface SavedRun {
  /** The floor a restart leads to: the one below the boss. */
  floor: number;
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
  puzzle: world.puzzle,
  hazards: world.hazards,
  quests: world.quests,
  questDone: [...world.questDone],
  cageKeys: world.cageKeys,
  keyHolder: [...world.keyHolder],
  gifts: world.gifts,
  rubbed: world.rubbed,
  runTicks: world.runTicks,
  floorTicks: world.floorTicks.slice(),
  shrineUsed: world.shrineUsed.slice(),
  shrineStood: world.shrineStood.slice(),
  deepest: world.deepest,
  explored: new Set(world.explored),
  exploredBefore: new Map([...world.exploredBefore].map(([level, seen]) => [level, new Set(seen)])),
});

/**
 * To be called in the tick a boss has fallen, with floors still below it, and again just before the
 * party goes down to the last hall. Gear that lies there, the boss's own above all, is counted as
 * taken, as on leaving a floor.
 */
export function saveRun(world: World): SavedRun {
  const copy: World = {
    ...world,
    heroes: world.heroes.map((hero) => hero && { ...hero, ...keepHero(hero) }),
  };
  for (const drop of world.drops) {
    if (drop.kind === DropKind.Gear) stepGear(copy, { ...drop }, true);
  }
  return {
    floor: (world.room.level ?? 0) + 1,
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
  world.travel = 1;
  resetRoom(world);
  return world;
}
