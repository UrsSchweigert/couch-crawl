/** The classes a player can choose from; their numbers are in packages/sim/src/classes.ts. */
export const HeroClass = { Warrior: 0, Cleric: 1, Ranger: 2 } as const;
export type HeroClassValue = (typeof HeroClass)[keyof typeof HeroClass];

const COUNT = Object.keys(HeroClass).length;

export function isHeroClass(value: unknown): value is HeroClassValue {
  return Number.isInteger(value) && (value as number) >= 0 && (value as number) < COUNT;
}

/** Two of each for a party of six: whoever does not choose gets the class of their slot. */
export function classForSlot(slot: number): HeroClassValue {
  return (slot % COUNT) as HeroClassValue;
}
