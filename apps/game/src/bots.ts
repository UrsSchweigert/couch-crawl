/**
 * The bots of local play: the same brain that stands in for a player in a session
 * (packages/sim/src/standIn.ts). `?healers=2` starts with two Clerics, B adds a bot and N removes
 * the newest. They follow the one who plays, fight, heal and help up; stairs, shrines and the
 * merchant stay the player's business.
 */
import { HeroClass, MAX_PLAYERS } from "@couch-crawl/protocol";
import {
  addHero,
  catchUp,
  standIn,
  type HeroInput,
  type HeroWays,
  type World,
} from "@couch-crawl/sim";

/** Their slots, fewer if the party is full. */
export function addHealers(world: World, count: number): number[] {
  const slots: number[] = [];
  for (let i = 0; i < Math.min(count, MAX_PLAYERS - 1); i++) {
    const slot = addHero(world, undefined, HeroClass.Cleric);
    if (slot === -1) break;
    catchUp(world, world.heroes[slot]!);
    slots.push(slot);
  }
  return slots;
}

/** Marks them as the computer's own, so that nothing waits for them, and says what each does next. */
export function botInputs(
  world: World,
  slots: readonly number[],
  ways: HeroWays,
): Map<number, HeroInput> {
  const inputs = new Map<number, HeroInput>();
  for (const slot of slots) {
    const hero = world.heroes[slot];
    if (!hero) continue;
    hero.away = hero.bot = hero.helper = true;
    inputs.set(slot, standIn(world, hero, ways));
  }
  return inputs;
}
