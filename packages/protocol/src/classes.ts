/** The classes a player can choose from; their numbers are in packages/sim/src/classes.ts. */
export const HeroClass = { Warrior: 0, Cleric: 1, Ranger: 2, Battlemage: 3, Rogue: 4 } as const;
export type HeroClassValue = (typeof HeroClass)[keyof typeof HeroClass];

const COUNT = Object.keys(HeroClass).length;

export function isHeroClass(value: unknown): value is HeroClassValue {
  return Number.isInteger(value) && (value as number) >= 0 && (value as number) < COUNT;
}

/** Those who are in a party for the damage: together they are one role. */
const DAMAGE = [HeroClass.Ranger, HeroClass.Battlemage, HeroClass.Rogue] as const;

/** The class the party has the fewest of; on a tie the first. */
function rarest(party: readonly HeroClassValue[], of: readonly HeroClassValue[]): HeroClassValue {
  const count = (heroClass: HeroClassValue): number => party.filter((c) => c === heroClass).length;
  return of.reduce((least, next) => (count(next) < count(least) ? next : least));
}

/**
 * For whoever chooses no class: the role the party has the fewest of, on a tie a Warrior, then a
 * Cleric, then damage. For damage it is the rarest of its classes; `turn`, a number of the run such as
 * its seed, says which of several, so that every class comes up in small parties too (owner,
 * 2027-01-01).
 */
export function neededClass(party: readonly HeroClassValue[], turn = 0): HeroClassValue {
  const { Warrior, Cleric } = HeroClass;
  const roles = party.map((c) => (c === Warrior || c === Cleric ? c : DAMAGE[0]));
  const role = rarest(roles, [Warrior, Cleric, DAMAGE[0]]);
  if (role !== DAMAGE[0]) return role;
  const first = Math.abs(Math.trunc(turn)) % DAMAGE.length;
  return rarest(party, [...DAMAGE.slice(first), ...DAMAGE.slice(0, first)]);
}
