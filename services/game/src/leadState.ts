/** What the team lead's controls are told of the party: one look at the world, nothing kept. */
import type { LeadHero, LeadState } from "@couch-crawl/protocol";
import {
  ALL_BOSSES,
  TICK_RATE,
  bossAwake,
  canShop,
  maxHealth,
  standing,
  stillChoosing,
  together,
  type Hero,
  type World,
} from "@couch-crawl/sim";

/** Percent, rounded up: whoever stands is never shown as down. */
const percent = (part: number, whole: number): number =>
  Math.min(Math.max(Math.ceil((100 * part) / whole), 0), 100);

/** The boss that is awake and what is left of it; of several all as one, the fallen with nothing. */
function bossLeft(world: World): Pick<LeadState, "boss" | "bossHealth"> {
  const boss = bossAwake(world);
  if (!boss) return { boss: 0, bossHealth: 0 };
  if (!together(world))
    return { boss: boss.type, bossHealth: percent(boss.health, boss.maxHealth) };
  const left = standing(world).reduce((sum, e) => sum + e.health / e.maxHealth, 0);
  return { boss: ALL_BOSSES, bossHealth: percent(left, world.bosses.length) };
}

/** To 5 milliseconds, so that a connection that is steady is no news. */
export const roundDelay = (delay: number | undefined): number =>
  delay === undefined ? -1 : Math.ceil(delay / 5) * 5;

/** `delayOf`: milliseconds to the computer of the player in a slot and back, if there is one. */
export function leadState(
  world: World,
  delayOf: (slot: number) => number | undefined = () => undefined,
): LeadState {
  const camp = world.campTicks > 0;
  return {
    level: world.room.level ?? 0,
    seconds: Math.floor(world.runTicks / TICK_RATE),
    beaten: world.fallen,
    gold: world.gold,
    camp: Math.ceil(world.campTicks / TICK_RATE),
    shop: camp && (canShop(world) || world.bought.length > 0),
    bought: world.bought.map(({ ware, target, price }) => [ware, target, price]),
    ...bossLeft(world),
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
