/**
 * Shrines (docs/specs/shrines.md): one is taken with Use, gives the one who took it a boon for
 * three minutes and then stands dark. There are about half as many on a floor as heroes.
 */
import { Button, HeroClass } from "@couch-crawl/protocol";
import { TICK_RATE } from "./constants";
import { heroSpeed } from "./strength";
import { heroCount, type Hero, type World } from "./world";

export const Shrine = { None: 0, Hare: 1, Lantern: 2, Ember: 3, Tortoise: 4, Knack: 5 } as const;
export type ShrineValue = (typeof Shrine)[keyof typeof Shrine];

export const SHRINE_TICKS = 180 * TICK_RATE;
/** So close one must stand to take it. */
export const SHRINE_RADIUS = 40;
/** As many places as a floor has for them; the party's size says how many are there. */
export const SHRINE_SPOTS = 5;

export const shrinesFor = (heroes: number): number => Math.min(Math.ceil(heroes / 2), SHRINE_SPOTS);

export const shrineUsed = (world: World, index: number): boolean =>
  ((world.shrineUsed[world.room.level ?? 0] ?? 0) & (1 << index)) !== 0;

/** The shrines that stand on this floor now. */
export const standingShrines = (world: World) =>
  (world.room.shrines ?? []).slice(0, world.shrineCount);

/** Once a tick: a party that grows gets more of them; one that shrinks keeps what is there. */
export function countShrines(world: World): void {
  if (!world.room.shrines) return;
  const level = world.room.level ?? 0;
  world.shrineCount = Math.max(world.shrineStood[level] ?? 0, shrinesFor(heroCount(world)));
  world.shrineStood[level] = world.shrineCount;
}

/** Runs the boon down, and takes a shrine with a new press of Use beside one. */
export function stepShrine(world: World, hero: Hero, buttons: number): void {
  if (hero.shrineTicks > 0 && --hero.shrineTicks === 0) {
    hero.shrine = Shrine.None;
    hero.speed = heroSpeed(hero);
  }
  if (hero.health === 0 || !(buttons & ~hero.prevButtons & Button.Use)) return;
  const index = standingShrines(world).findIndex(
    (s, i) => !shrineUsed(world, i) && Math.hypot(hero.x - s.x, hero.y - s.y) <= SHRINE_RADIUS,
  );
  if (index === -1) return;
  const level = world.room.level ?? 0;
  world.shrineUsed[level] = (world.shrineUsed[level] ?? 0) | (1 << index);
  hero.shrine = world.room.shrines![index]!.type as ShrineValue;
  hero.shrineTicks = SHRINE_TICKS;
  hero.speed = heroSpeed(hero);
}

/** Steps of the last seconds of a boon: 4 as long as there is plenty, then 3, 2 and 1. */
export const EBB_STEP_TICKS = 5 * TICK_RATE;
export const EBB_STEPS = 4;
/** What others are told of how long a boon still runs, for its aura; 0 without one. */
export const ebbOf = (ticks: number): number =>
  Math.min(Math.ceil(Math.max(ticks, 0) / EBB_STEP_TICKS), EBB_STEPS);

/** What the Knack shrine changes, by class. */
export const KNACK_REACH = 12;
export const KNACK_CIRCLE = 40;
export const KNACK_CIRCLE_TICKS = 2 * TICK_RATE;
export const KNACK_ARROWS = 4;
/** The orb bursts as many times as wide, and the daggers reach so many fiends at once. */
export const KNACK_BURST = 2;
export const KNACK_CUTS = 5;

export const hasKnack = (
  hero: { shrine?: number; heroClass: number },
  of: Lowercase<keyof typeof HeroClass>,
) =>
  hero.shrine === Shrine.Knack &&
  hero.heroClass ===
    {
      ...{ warrior: HeroClass.Warrior, cleric: HeroClass.Cleric, ranger: HeroClass.Ranger },
      ...{ battlemage: HeroClass.Battlemage, rogue: HeroClass.Rogue },
    }[of];
