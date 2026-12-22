/** Downed heroes come back when a teammate stands by them; more helpers are quicker. */
import { REVIVE_HEALTH, REVIVE_INVULNERABLE_TICKS, REVIVE_RANGE, REVIVE_TICKS } from "./constants";
import { lineOfSight } from "./room";
import type { Hero, World } from "./world";

export function stepRevive(world: World): void {
  const heroes = world.heroes.filter((h): h is Hero => h !== undefined);
  for (const downed of heroes) {
    if (downed.health > 0) continue;
    const helpers = heroes.filter(
      (h) =>
        h.health > 0 &&
        Math.hypot(h.x - downed.x, h.y - downed.y) <= REVIVE_RANGE &&
        lineOfSight(world.room, h, downed),
    ).length;
    // Stepping away loses the progress slowly, not all at once.
    downed.reviveTicks =
      helpers > 0 ? downed.reviveTicks + Math.min(helpers, 3) : Math.max(downed.reviveTicks - 1, 0);
    if (downed.reviveTicks < REVIVE_TICKS) continue;
    downed.reviveTicks = 0;
    downed.health = REVIVE_HEALTH;
    downed.invulnTicks = REVIVE_INVULNERABLE_TICKS;
    downed.queuedSkill = 0;
  }
}
