/** What the team lead's controls are told of the party: one look at the world, nothing kept. */
import type { LeadHero, LeadState } from "@couch-crawl/protocol";
import {
  TICK_RATE,
  bossAwake,
  canShop,
  maxHealth,
  stillChoosing,
  type Hero,
  type World,
} from "@couch-crawl/sim";

/** Percent, rounded up: whoever stands is never shown as down. */
const percent = (part: number, whole: number): number =>
  Math.min(Math.max(Math.ceil((100 * part) / whole), 0), 100);

/** To 5 milliseconds, so that a connection that is steady is no news. */
export const roundDelay = (delay: number | undefined): number =>
  delay === undefined ? -1 : Math.ceil(delay / 5) * 5;

/** `delayOf`: milliseconds to the computer of the player in a slot and back, if there is one. */
export function leadState(
  world: World,
  delayOf: (slot: number) => number | undefined = () => undefined,
): LeadState {
  const camp = world.campTicks > 0;
  const boss = bossAwake(world);
  return {
    level: world.room.level ?? 0,
    seconds: Math.floor(world.runTicks / TICK_RATE),
    beaten: world.fallen,
    gold: world.gold,
    camp: Math.ceil(world.campTicks / TICK_RATE),
    shop: camp && (canShop(world) || world.bought.length > 0),
    bought: world.bought.map(({ ware, target, price }) => [ware, target, price]),
    boss: boss?.type ?? 0,
    bossHealth: boss ? percent(boss.health, boss.maxHealth) : 0,
    delay: -1,
    heroes: world.heroes
      .filter((hero): hero is Hero => hero !== undefined)
      .map((hero): LeadHero => {
        const { kills, healing, revives, damageTaken, barrels, explored } = hero.stats;
        return [
          hero.slot,
          hero.heroClass,
          percent(hero.health, maxHealth(hero)),
          roundDelay(delayOf(hero.slot)),
          camp && !stillChoosing(hero) ? 1 : 0,
          kills,
          Math.round(healing),
          revives,
          Math.round(damageTaken),
          barrels,
          explored,
        ];
      }),
    names: [],
  };
}
