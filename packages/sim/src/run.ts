/**
 * The run: nine floors in three places, a last hall and the hall below that, how strong the enemies of each floor are, how a run ends
 * and what is told about it afterwards. The design is in docs/specs/run.md.
 */
import type { RunSummary } from "@couch-crawl/protocol";
import { questResults } from "./quests";
import type { Hero, World } from "./world";

export const LAST_FLOOR = 9;
/** The last boss waits below the last floor. */
export const FINAL_FLOOR = 10;
/**
 * All four bosses at once, for whoever has beaten the last one (docs/specs/foundry.md). Floors 11 and
 * 12 are to come between: until then there are none, and this one follows the last hall.
 */
export const CASTING_HALL = 13;
/** One arena and nothing else: everybody goes in together, it is loaded on arrival, and nobody goes back. */
export const isHall = (level: number | undefined): boolean =>
  level === FINAL_FLOOR || level === CASTING_HALL;
export const isFloor = (level: number): boolean =>
  Number.isInteger(level) && ((level >= 0 && level <= FINAL_FLOOR) || level === CASTING_HALL);
/** Where the stairs of a floor lead: 1 down, -1 up. */
export const beyond = (level: number, travel: 1 | -1): number =>
  level === FINAL_FLOOR && travel === 1 ? CASTING_HALL : level + travel;
/** The boss of a floor, or of the place it is in: 1 to 4, and 5 for all four at once. */
export const bossOf = (level: number): number => Math.ceil(level / 3);
/** How many floors a party has come through that has got this far down. */
export const floorsDown = (level: number): number =>
  level === CASTING_HALL ? FINAL_FLOOR + 1 : level;
export const isBossFloor = (level: number): boolean =>
  level > 0 && level <= LAST_FLOOR && level % FLOORS_PER_PLACE === 0;
const FLOORS_PER_PLACE = 3;

/** Percent of the enemies' health and damage, floors 1 to 10; below that as on floor 10. */
export const FLOOR_HEALTH = [100, 115, 125, 165, 165, 165, 190, 215, 215, 320] as const;
export const FLOOR_DAMAGE = [100, 100, 100, 190, 180, 140, 170, 180, 220, 370] as const;

export const floorRow = (level: number | undefined): number =>
  Math.min(Math.max((level ?? 1) - 1, 0), FINAL_FLOOR - 1);
export const floorHealth = (level: number | undefined): number => FLOOR_HEALTH[floorRow(level)]!;
export const floorDamage = (level: number | undefined): number => FLOOR_DAMAGE[floorRow(level)]!;

/** 0 Crypt, 1 Mossworks, 2 Icehouse. */
export const placeOf = (level: number | undefined): number =>
  Math.min(Math.floor(floorRow(level) / FLOORS_PER_PLACE), 2);

/**
 * How many kinds of fiend a floor has: every place starts with its small one, adds the one that
 * throws on its second floor and the big one on its third. Hand-made maps have all.
 */
export const kindsOn = (level: number | undefined): number =>
  level === undefined || level > LAST_FLOOR ? 3 : (Math.max(level - 1, 0) % FLOORS_PER_PLACE) + 1;

export const RunResult = { None: 0, Won: 1, Wiped: 2 } as const;
export type RunResultValue = (typeof RunResult)[keyof typeof RunResult];

/** What a hero has done in this run, for the friendly awards at its end. */
export interface HeroStats {
  kills: number;
  healing: number;
  revives: number;
  damageTaken: number;
  barrels: number;
  /** Squares of the minimap found first. */
  explored: number;
}

export const newStats = (): HeroStats => ({
  kills: 0,
  healing: 0,
  revives: 0,
  damageTaken: 0,
  barrels: 0,
  explored: 0,
});

/** The awards by number, as the summary carries them; the last is for whoever did none of it. */
export const AWARDS = [
  "revives",
  "healing",
  "damageTaken",
  "kills",
  "barrels",
  "explored",
] as const satisfies readonly (keyof HeroStats)[];
export const GOOD_COMPANY = AWARDS.length;

/**
 * One award for each hero: first who stands out most in anything, each award once while there
 * are some left that fit; then everybody else gets what they did best.
 */
export function giveAwards(
  heroes: readonly { slot: number; stats: HeroStats }[],
): [slot: number, award: number, value: number][] {
  const totals = AWARDS.map((name) => heroes.reduce((sum, h) => sum + h.stats[name], 0));
  const claims = heroes
    .flatMap(({ slot, stats }) =>
      AWARDS.map((name, award) => ({
        slot,
        award,
        value: stats[name],
        share: totals[award]! > 0 ? stats[name] / totals[award]! : 0,
      })),
    )
    .filter((claim) => claim.value > 0)
    .sort((a, b) => b.share - a.share || a.award - b.award || a.slot - b.slot);
  const given = new Map<number, [number, number, number]>();
  const taken = new Set<number>();
  for (const once of [true, false]) {
    for (const { slot, award, value } of claims) {
      if (given.has(slot) || (once && taken.has(award))) continue;
      given.set(slot, [slot, award, value]);
      taken.add(award);
    }
  }
  return heroes.map(({ slot }) => given.get(slot) ?? [slot, GOOD_COMPANY, 0]);
}

/** The run is won, and a party that has gone on from there keeps that. */
export const kingBeaten = ({ bossesBeaten }: Pick<World, "bossesBeaten">): boolean =>
  bossesBeaten >= bossOf(FINAL_FLOOR);
/** And all four at once after him. */
export const allHandsBeaten = ({ bossesBeaten }: Pick<World, "bossesBeaten">): boolean =>
  bossesBeaten >= bossOf(CASTING_HALL);

export function summarise(world: World): RunSummary {
  const heroes = world.heroes.filter((h): h is Hero => h !== undefined);
  return {
    // Whoever has beaten the last boss has won, whatever happens to them further down.
    won: world.result === RunResult.Won || kingBeaten(world),
    floor: world.deepest,
    bosses: world.bossesBeaten,
    seconds: Math.floor(world.runTicks / 60),
    beaten: world.fallen,
    revives: world.revives,
    awards: giveAwards(heroes),
    quests: questResults(world),
  };
}
