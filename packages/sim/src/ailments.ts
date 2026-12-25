/**
 * What fiends and bosses leave on a hero for a while, and how it comes off again: burrs, a lamp
 * blown out, poison, confusion, and the Supper bell, which is a mark and answered by gathering. The
 * design is in docs/specs/ailments.md. Nothing here ever stops a hero from walking or acting.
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
import { bossFight } from "./bosses";
import { inArena, lineOfSight, type Arena, type Point } from "./room";
import { Difficulty } from "./recovery";
import { maxHealth } from "./strength";
import { damageHero } from "./abilities";
import type { Shot } from "./enemies";
import type { Hero, World } from "./world";

export { Ailment, type AilmentValue } from "./constants";

/** Bits of `World.hazards`: each can be left out, so that its share can be measured. */
export const Hazard = { Burrs: 1, Snuffed: 2, Bell: 4, Poison: 8, Confuse: 16 } as const;
export const ALL_HAZARDS = 31;

/** So long a confused hero walks the wrong way. */
export const TURNED_TICKS = 4 * TICK_RATE;
/**
 * So long before that begins, and before a friend's help ends it, everybody is told: a client that
 * knows the tick turns its own hero in the same one as the server, and nothing jumps.
 */
export const TURN_NOTICE_TICKS = 0.4 * TICK_RATE;
/** How long each lasts if nobody helps, by `Ailment`. */
export const AILMENT_TICKS: readonly number[] = [
  0,
  8 * TICK_RATE,
  10 * TICK_RATE,
  TURN_NOTICE_TICKS + TURNED_TICKS,
  6 * TICK_RATE,
];
/** A friend this near, for so long, takes it off: the gesture of a revive. */
export const HELP_RANGE = REVIVE_RANGE;
export const HELP_TICKS = 1.5 * TICK_RATE;
/** After one is gone no other sticks for so long. */
export const AILMENT_PAUSE_TICKS = 3 * TICK_RATE;
/** After a confusion no other one for so long, whatever ended it: it is there to be a rare surprise. */
export const CONFUSE_PAUSE_TICKS = 75 * TICK_RATE;
/** Percent of the most health that burrs take a second. */
export const BURRS_PERCENT = 3;
/** The same for poison. */
export const POISON_PERCENT = 5;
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
  if (ailment === Ailment.Confused && hero.confusePause > 0) return;
  if (ailment === Ailment.Confused) hero.confusePause = CONFUSE_PAUSE_TICKS;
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

type Ailing = { ailment: number };

/** Whether a potion or a Cleric takes it off. */
export const treatable = ({ ailment }: Ailing): boolean =>
  ailment !== Ailment.None && ailment !== Ailment.Confused;
/** Whether a friend who stands by takes it off. */
export const needsFriend = ({ ailment }: Ailing): boolean =>
  ailment !== Ailment.None && ailment !== Ailment.Poisoned;
/** Whether it drains health: then there is no recovery of one's own. */
export const drains = ({ ailment }: Ailing): boolean =>
  ailment === Ailment.Burrs || ailment === Ailment.Poisoned;

/** What a potion and a Mend do. */
export function cure(hero: Hero): void {
  if (treatable(hero)) end(hero);
}

/** As a boss is introduced: nobody is moved then, so this end needs no notice. */
export function comeRound(hero: Hero): void {
  if (hero.ailment === Ailment.Confused) end(hero);
}

function end(hero: Hero): void {
  Object.assign(hero, noAilment(), { ailmentPause: AILMENT_PAUSE_TICKS });
}

/** Whether keys and clicks walk the opposite way in the next tick. */
export const turned = (hero: Partial<Pick<Hero, "ailment" | "ailmentTicks">>): boolean => {
  const left = hero.ailmentTicks ?? 0;
  return hero.ailment === Ailment.Confused && left > 0 && left <= TURNED_TICKS;
};

/** The stick turned round for a confused hero: where they go, and for a bot what gets it there. */
export function counter<T extends { stickX: number; stickY: number }>(hero: Hero, input: T): T {
  if (!turned(hero)) return input;
  return { ...input, stickX: -input.stickX, stickY: -input.stickY };
}

/** What of its damage a hero's blow keeps. Healing is not touched. */
export const dealt = (hero: Pick<Hero, "ailment">, damage: number): number =>
  hero.ailment === Ailment.Snuffed ? Math.round((damage * SNUFFED_PERCENT) / 100) : damage;

const relaxedShare = (world: World): number =>
  world.difficulty === Difficulty.Relaxed ? RELAXED_DAMAGE_PERCENT / 100 : 1;

/** Once a second, whole points only, and never the last one. */
function drain(world: World, hero: Hero, percent: number): void {
  const elapsed = AILMENT_TICKS[hero.ailment]! - hero.ailmentTicks;
  if (elapsed % TICK_RATE !== 0) return;
  const each = (maxHealth(hero) * percent * relaxedShare(world)) / 100;
  const second = elapsed / TICK_RATE;
  // What is left over is carried on to the next second.
  const loss = Math.floor(each * second + 1e-9) - Math.floor(each * (second - 1) + 1e-9);
  const health = Math.max(hero.health - loss, 1);
  hero.stats.damageTaken += hero.health - health;
  hero.health = health;
}

function bite(world: World, hero: Hero): void {
  drain(world, hero, BURRS_PERCENT);
}
function poison(world: World, hero: Hero): void {
  drain(world, hero, POISON_PERCENT);
}

/** One tick of every hero's ailment: time, bites, and whoever stands by to help. */
export function stepAilments(world: World): void {
  const up = world.heroes.filter((h): h is Hero => h !== undefined && h.health > 0);
  // Decided before anybody is rid of theirs: two who have one cannot help each other.
  const well = up.filter((h) => h.ailment === Ailment.None);
  const circles = world.zones.filter((z) => z.kind === Missile.Circle);
  const fighting = bossFight(world);
  for (const hero of world.heroes) {
    if (!hero) continue;
    // Counted from its last tick, so neither falling nor the stairs shorten it.
    if (hero.ailment === Ailment.Confused) hero.confusePause = CONFUSE_PAUSE_TICKS;
    else if (hero.confusePause > 0) hero.confusePause--;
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
    if (hero.ailment === Ailment.Poisoned) poison(world, hero);
    const near = (at: Point, reach: number): boolean =>
      Math.hypot(at.x - hero.x, at.y - hero.y) <= reach;
    hero.helped =
      (treatable(hero) && circles.some((zone) => near(zone, zone.radius))) ||
      (needsFriend(hero) &&
        well.some((h) => near(h, HELP_RANGE) && lineOfSight(world.room, h, hero)));
    // As with a revive, stepping away loses it slowly.
    hero.helpTicks = Math.max(hero.helpTicks + (hero.helped ? 1 : -1), 0);
    const helped = hero.helpTicks >= HELP_TICKS;
    const confused = hero.ailment === Ailment.Confused;
    // Without an introduction a boss wakes among heroes who walk: they get the same notice. A turn
    // that is announced already still comes, or it would be missing without notice.
    if ((helped || fighting) && turned(hero)) {
      hero.ailmentTicks = Math.min(hero.ailmentTicks, TURN_NOTICE_TICKS);
    }
    if (hero.ailmentTicks <= 0 || (helped && !confused)) end(hero);
  }
}

const MARKS: Record<AilmentValue, number> = {
  [Ailment.None]: Missile.Spore,
  [Ailment.Burrs]: Marked.Burrs,
  [Ailment.Snuffed]: Marked.Smoke,
  [Ailment.Confused]: Marked.Swirl,
  [Ailment.Poisoned]: Marked.Poison,
};

/** What a shot is in the snapshot and for whoever draws it. */
export function shotKind(shot: Pick<Shot, "ailment" | "bell">): number {
  if (shot.bell) return Marked.Bell;
  return MARKS[shot.ailment ?? Ailment.None];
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
