import { describe, expect, it } from "vitest";
import { HeroClass, type HeroClassValue, isHeroClass, neededClass } from "../src/index";

const { Warrior, Cleric, Ranger, Battlemage, Rogue } = HeroClass;
/** A party of those who choose nothing. */
const party = (size: number, turn: number): HeroClassValue[] => {
  const all: HeroClassValue[] = [];
  while (all.length < size) all.push(neededClass(all, turn));
  return all;
};

describe("the class of whoever chooses none", () => {
  it("is a Warrior, a Cleric, then one of the three for the damage", () => {
    for (let turn = 0; turn < 9; turn++) {
      const all = party(10, turn);
      const roles = all.map((c) => (c > Cleric ? Ranger : c));
      expect(roles).toEqual([0, 1, 2, 0, 1, 2, 0, 1, 2, 0]);
      // Each of the three once before one of them comes twice.
      expect([all[2], all[5], all[8]].sort()).toEqual([Ranger, Battlemage, Rogue]);
    }
  });

  it("begins with another of the three in another run", () => {
    expect([0, 1, 2, 3].map((turn) => party(3, turn)[2])).toEqual([
      ...[Ranger, Battlemage, Rogue, Ranger],
    ]);
    // Any number will do.
    for (const seed of [-1, 2.7, 123456789]) expect(isHeroClass(party(3, seed)[2])).toBe(true);
  });

  it("is what the party lacks, and a Rogue is no less a fighter than a Ranger", () => {
    expect(neededClass([Warrior, Warrior, Rogue])).toBe(Cleric);
    expect(neededClass([Warrior, Cleric, Rogue])).toBe(Warrior);
    expect(neededClass([Warrior, Cleric, Battlemage, Warrior])).toBe(Cleric);
    expect(neededClass([Warrior, Cleric, Warrior, Cleric, Ranger], 0)).toBe(Battlemage);
  });

  it("is one of five", () => {
    expect([-1, 0, 3, 4, 5, 1.5, "1"].map(isHeroClass)).toEqual([
      ...[false, true, true, true, false, false, false],
    ]);
  });
});
