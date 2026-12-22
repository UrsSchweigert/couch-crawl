/** The classes a player can choose from; their numbers are in packages/sim/src/classes.ts. */
export const HeroClass = { Warrior: 0, Cleric: 1, Ranger: 2 } as const;
export type HeroClassValue = (typeof HeroClass)[keyof typeof HeroClass];

const COUNT = Object.keys(HeroClass).length;

export function isHeroClass(value: unknown): value is HeroClassValue {
  return Number.isInteger(value) && (value as number) >= 0 && (value as number) < COUNT;
}

/** What a party has the fewest of; on a tie Warrior, then Cleric, then Ranger. */
export function neededClass(party: readonly HeroClassValue[]): HeroClassValue {
  const counts = new Array<number>(COUNT).fill(0);
  for (const heroClass of party) counts[heroClass]!++;
  return counts.indexOf(Math.min(...counts)) as HeroClassValue;
}
