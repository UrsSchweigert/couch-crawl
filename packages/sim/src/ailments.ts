/**
 * What elites and bosses leave on a hero for a while, and how it comes off again: burrs, a lamp
 * blown out, and the Supper bell, which is a mark and answered by gathering. The design is in
 * docs/specs/ailments.md. Nothing here ever stops a hero from walking or acting.
 */
import { Marked, Missile } from "./bolts";
import {
  Ailment,
  type AilmentValue,
  BELL_RADIUS,
  BELL_STILL_TICKS,
  RELAXED_DAMAGE_PERCENT,
  REVIVE_RANGE,
  TICK_RATE,
} from "./constants";
import { inArena } from "./bosses";
import { lineOfSight, type Arena, type Point } from "./room";
import { Difficulty } from "./recovery";
import { maxHealth } from "./strength";
import { damageHero } from "./abilities";
import type { Shot } from "./enemies";
import type { Hero, World } from "./world";

export { Ailment, type AilmentValue } from "./constants";

/** Bits of `World.hazards`: each can be left out, so that its share can be measured. */
export const Hazard = { Burrs: 1, Snuffed: 2, Bell: 4 } as const;
export const ALL_HAZARDS = Hazard.Burrs | Hazard.Snuffed | Hazard.Bell;

/** How long each lasts if nobody helps, by `Ailment`. */
export const AILMENT_TICKS: readonly number[] = [0, 8 * TICK_RATE, 10 * TICK_RATE];
/** A friend this near, for so long, takes it off: the gesture of a revive. */
export const HELP_RANGE = REVIVE_RANGE;
export const HELP_TICKS = 1.5 * TICK_RATE;
/** After one is gone no other sticks for so long. */
export const AILMENT_PAUSE_TICKS = 3 * TICK_RATE;
/** Percent of the most health that burrs take a second. */
export const BURRS_PERCENT = 3;
/** Percent of the own damage that is left without a lamp. */
export const SNUFFED_PERCENT = 70;

/** Percent of the most health the bell takes: from one alone, and from each of enough. */
export const BELL_ALONE_PERCENT = 80;
export const BELL_SHARED_PERCENT = 15;

/** How many have to stand under the bell, the marked hero included, by those on their feet. */
export const bellNeeds = (heroes: number): number =>
  heroes < 2 ? 1 : heroes <= 4 ? 2 : Math.ceil(heroes / 2);

/** What it then takes from each: with fewer than enough the more, the more are missing. */
export function bellPercent(inside: number, needed: number): number {
  if (inside >= needed) return BELL_SHARED_PERCENT;
  const missing = (needed - Math.max(inside, 1)) / (needed - 1);
  return BELL_SHARED_PERCENT + (BELL_ALONE_PERCENT - BELL_SHARED_PERCENT) * missing;
}

/** One at a time, not right after another, and not on somebody whom a hit would not touch. */
export function inflict(hero: Hero, ailment: AilmentValue): void {
  if (ailment === Ailment.None || hero.ailment !== Ailment.None) return;
  if (hero.health <= 0 || hero.invulnTicks > 0 || hero.ailmentPause > 0) return;
  hero.ailment = ailment;
  hero.ailmentTicks = AILMENT_TICKS[ailment]!;
  hero.helpTicks = 0;
  hero.helped = false;
}

/** As for a hero who has none and has had none. */
export const noAilment = (): Pick<
  Hero,
  "ailment" | "ailmentTicks" | "ailmentPause" | "helpTicks" | "helped"
> => ({
  ailment: Ailment.None,
  ailmentTicks: 0,
  ailmentPause: 0,
  helpTicks: 0,
  helped: false,
});

export function cure(hero: Hero): void {
  if (hero.ailment === Ailment.None) return;
  Object.assign(hero, noAilment(), { ailmentPause: AILMENT_PAUSE_TICKS });
}

/** What of its damage a hero's blow keeps. Healing is not touched. */
export const dealt = (hero: Pick<Hero, "ailment">, damage: number): number =>
  hero.ailment === Ailment.Snuffed ? Math.round((damage * SNUFFED_PERCENT) / 100) : damage;

const relaxedShare = (world: World): number =>
  world.difficulty === Difficulty.Relaxed ? RELAXED_DAMAGE_PERCENT / 100 : 1;

/** Burrs bite once a second, whole points only, and never take the last one. */
function bite(world: World, hero: Hero): void {
  const elapsed = AILMENT_TICKS[Ailment.Burrs]! - hero.ailmentTicks;
  if (elapsed % TICK_RATE !== 0) return;
  const each = (maxHealth(hero) * BURRS_PERCENT * relaxedShare(world)) / 100;
  const second = elapsed / TICK_RATE;
  // What is left over is carried on to the next second.
  const loss = Math.floor(each * second + 1e-9) - Math.floor(each * (second - 1) + 1e-9);
  const health = Math.max(hero.health - loss, 1);
  hero.stats.damageTaken += hero.health - health;
  hero.health = health;
}

/** One tick of every hero's ailment: time, bites, and whoever stands by to help. */
export function stepAilments(world: World): void {
  const up = world.heroes.filter((h): h is Hero => h !== undefined && h.health > 0);
  // Decided before anybody is rid of theirs: two who have one cannot help each other.
  const well = up.filter((h) => h.ailment === Ailment.None);
  const circles = world.zones.filter((z) => z.kind === Missile.Circle);
  for (const hero of world.heroes) {
    if (!hero) continue;
    if (hero.health <= 0) {
      Object.assign(hero, noAilment());
      continue;
    }
    if (hero.ailment === Ailment.None) {
      if (hero.ailmentPause > 0) hero.ailmentPause--;
      continue;
    }
    hero.ailmentTicks--;
    if (hero.ailment === Ailment.Burrs) bite(world, hero);
    const near = (at: Point, reach: number): boolean =>
      Math.hypot(at.x - hero.x, at.y - hero.y) <= reach;
    hero.helped =
      circles.some((zone) => near(zone, zone.radius)) ||
      well.some((h) => near(h, HELP_RANGE) && lineOfSight(world.room, h, hero));
    // As with a revive, stepping away loses it slowly.
    hero.helpTicks = Math.max(hero.helpTicks + (hero.helped ? 1 : -1), 0);
    if (hero.ailmentTicks <= 0 || hero.helpTicks >= HELP_TICKS) cure(hero);
  }
}

/** What a shot is in the snapshot and for whoever draws it. */
export function shotKind(shot: Pick<Shot, "ailment" | "bell">): number {
  if (shot.bell) return Marked.Bell;
  if (shot.ailment === Ailment.Burrs) return Marked.Burrs;
  return shot.ailment === Ailment.Snuffed ? Marked.Smoke : Missile.Spore;
}

/** The bell goes with its hero, then hangs still. False: they are down or gone, and so is it. */
export function followBell(world: World, bell: Shot): boolean {
  const hero = world.heroes[bell.targetSlot];
  if (!hero || hero.health <= 0) return false;
  if (bell.fuse > BELL_STILL_TICKS) [bell.x, bell.y] = [hero.x, hero.y];
  return true;
}

/**
 * Who shares the bell, and how many it takes: the hero it hangs over always counts, also outside of
 * its ring, so that nobody who came is left alone by them. Needed are so many of those in the arena;
 * who is elsewhere on the floor cannot come.
 */
export function underBell<T extends Point & { slot: number; health: number }>(
  bell: Point & { slot: number },
  heroes: readonly (T | undefined)[],
  arena: Arena | undefined,
): { inside: T[]; needed: number } {
  const up = heroes.filter((h): h is T => h !== undefined && h.health > 0);
  const marked = (h: T): boolean => h.slot === bell.slot;
  const inside = up.filter(
    (h) => marked(h) || Math.hypot(h.x - bell.x, h.y - bell.y) <= BELL_RADIUS,
  );
  const there = up.filter((h) => marked(h) || !arena || inArena(arena, h));
  return { inside, needed: bellNeeds(there.length) };
}

/**
 * It comes down on everybody inside its ring, and on the hero it was meant for wherever they are:
 * running away from it is being alone.
 */
export function bellFalls(world: World, bell: Shot): void {
  const { x, y, targetSlot: slot } = bell;
  const { inside, needed } = underBell({ x, y, slot }, world.heroes, world.room.arena);
  const percent = bellPercent(inside.length, needed);
  const share = (percent * relaxedShare(world) * bell.power) / 10000;
  for (const hero of inside) damageHero(hero, Math.round(maxHealth(hero) * share));
}
