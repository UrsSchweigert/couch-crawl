/** Downed heroes come back when a teammate stands by them; more helpers are quicker. */
import {
  REVIVE_INVULNERABLE_TICKS,
  REVIVE_RANGE,
  REVIVE_TICKS,
  SECOND_WIND_HEROES,
  SECOND_WIND_PERCENT,
  SECOND_WIND_TICKS,
} from "./constants";
import { noAid } from "./clear";
import { helpingSpeed, maxHealth, revivedHealth } from "./strength";
import { lineOfSight } from "./room";
import type { Hero, World } from "./world";

/** So few heroes can hardly help each other: once a floor each of them gets up alone. */
function hasOwnWind(world: World, hero: Hero): boolean {
  const heroes = world.heroes.filter((h) => h !== undefined).length;
  return heroes <= SECOND_WIND_HEROES && !hero.secondWindUsed;
}

/** Gets up alone: by themselves, or with the merchant's wick, which is there for the first. */
export const hasSecondWind = (world: World, hero: Hero): boolean =>
  world.spawnPacks && (hasOwnWind(world, hero) || world.wick);

/**
 * Ticks until this downed hero gets up alone, or 0 if they do not. The wick is only for the one
 * who has waited longest: the others should not be told to wait for it.
 */
export function windLeft(world: World, hero: Hero): number {
  if (hero.health > 0 || !hasSecondWind(world, hero)) return 0;
  const sooner = (h: Hero | undefined): boolean =>
    h !== undefined &&
    h.health === 0 &&
    !hasOwnWind(world, h) &&
    (h.windTicks > hero.windTicks || (h.windTicks === hero.windTicks && h.slot < hero.slot));
  if (!hasOwnWind(world, hero) && world.heroes.some(sooner)) return 0;
  return SECOND_WIND_TICKS - hero.windTicks;
}

/** The three quickest helpers count. */
function helpingTogether(helpers: Hero[]): number {
  const speeds = helpers.map(helpingSpeed).sort((a, b) => b - a);
  return speeds.slice(0, 3).reduce((sum, speed) => sum + speed, 0);
}

export function stand(hero: Hero, health: number): void {
  hero.reviveTicks = 0;
  hero.windTicks = 0;
  hero.health = health;
  hero.invulnTicks = REVIVE_INVULNERABLE_TICKS;
  hero.queuedSkill = 0;
  // What helped them before the fall is over, also if they were down for a moment only.
  Object.assign(hero, noAid());
}

export function stepRevive(world: World): void {
  const heroes = world.heroes.filter((h): h is Hero => h !== undefined);
  for (const downed of heroes) {
    if (downed.health > 0) continue;
    // Another one has used the wick: the time waited for it does not count for the next.
    if (!hasSecondWind(world, downed)) downed.windTicks = 0;
    else if (++downed.windTicks >= SECOND_WIND_TICKS) {
      if (hasOwnWind(world, downed)) downed.secondWindUsed = true;
      else world.wick = false;
      stand(downed, Math.round((maxHealth(downed) * SECOND_WIND_PERCENT) / 100));
      continue;
    }
    const helpers = heroes.filter(
      (h) =>
        h.health > 0 &&
        Math.hypot(h.x - downed.x, h.y - downed.y) <= REVIVE_RANGE &&
        lineOfSight(world.room, h, downed),
    );
    // Stepping away loses the progress slowly, not all at once.
    downed.reviveTicks =
      helpers.length > 0
        ? downed.reviveTicks + helpingTogether(helpers)
        : Math.max(downed.reviveTicks - 1, 0);
    if (downed.reviveTicks < REVIVE_TICKS) continue;
    const health = Math.max(...helpers.map(revivedHealth));
    stand(downed, Math.min(health, maxHealth(downed)));
    world.revives++;
    for (const helper of helpers) helper.stats.revives++;
  }
}
