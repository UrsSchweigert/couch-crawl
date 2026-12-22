/** Relaxed difficulty: health comes back between fights and the potion drinks itself. */
import { AUTO_POTION_AT, HERO_MAX_HEALTH, REST_RANGE, REST_TICKS } from "./constants";
import { EnemyState } from "./enemies";
import { drinkPotion } from "./warrior";
import type { Hero, World } from "./world";

export const Difficulty = { Relaxed: "relaxed", Normal: "normal" } as const;
export type DifficultyValue = (typeof Difficulty)[keyof typeof Difficulty];

/** No living enemy within `REST_RANGE`. */
export function outOfCombat(world: World, hero: Hero): boolean {
  return !world.enemies.some(
    (e) =>
      e.health > 0 &&
      e.state !== EnemyState.Dying &&
      Math.hypot(e.x - hero.x, e.y - hero.y) <= REST_RANGE,
  );
}

/** After all damage of the tick. A downed hero gets nothing: only a revive helps. */
export function stepRecovery(world: World): void {
  if (world.difficulty !== Difficulty.Relaxed) return;
  const rest = world.tick % REST_TICKS === 0;
  for (const hero of world.heroes) {
    if (!hero || hero.health <= 0) continue;
    if (hero.health <= AUTO_POTION_AT) drinkPotion(hero);
    if (rest && hero.health < HERO_MAX_HEALTH && outOfCombat(world, hero)) hero.health++;
  }
}
