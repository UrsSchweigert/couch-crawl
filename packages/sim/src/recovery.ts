/**
 * A Cleric's health comes back by itself, slower with enemies near and not with burrs; nobody
 * else's does. On relaxed
 * difficulty the potion also drinks itself.
 */
import { AUTO_POTION_PERCENT, REST_RANGE } from "./constants";
import { drains } from "./ailments";
import { EnemyState } from "./enemies";
import { drinkPotion, stepMend } from "./abilities";
import { kitOf } from "./classes";
import { maxHealth } from "./strength";
import type { Hero, World } from "./world";

export const Difficulty = { Relaxed: "relaxed", Normal: "normal" } as const;
export type DifficultyValue = (typeof Difficulty)[keyof typeof Difficulty];

/** No living enemy within `REST_RANGE`. */
export function outOfCombat(world: World, hero: Hero): boolean {
  return !world.enemies.some(
    (e) =>
      e.health > 0 &&
      e.state !== EnemyState.Dying &&
      e.state !== EnemyState.Asleep &&
      Math.hypot(e.x - hero.x, e.y - hero.y) <= REST_RANGE,
  );
}

/** After all damage of the tick. A downed hero gets nothing: only a revive helps. */
export function stepRecovery(world: World): void {
  const relaxed = world.difficulty === Difficulty.Relaxed;
  for (const hero of world.heroes) {
    if (!hero) continue;
    stepMend(world, hero);
    if (hero.health <= 0) continue;
    const most = maxHealth(hero);
    if (relaxed && hero.health * 100 <= most * AUTO_POTION_PERCENT) drinkPotion(world, hero);
    if (hero.health >= most || drains(hero)) continue;
    const { restTicks, fightTicks } = kitOf(hero);
    const due = (ticks: number): boolean => ticks > 0 && (world.tick + 1) % ticks === 0;
    const [rests, fights] = [due(restTicks), due(fightTicks)];
    if ((rests || fights) && (outOfCombat(world, hero) ? rests : fights)) hero.health++;
  }
}
