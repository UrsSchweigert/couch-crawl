/** `--set '{"ELITE_POWER":[...]}'`: other numbers in memory, to try them; never in the game. */
import {
  BOSSES,
  BOSS_ALONE,
  ELITE_HEALTH,
  ELITE_PACK_POWER,
  ELITE_PARTY_POWER,
  ELITE_POWER,
  FLOOR_DAMAGE,
  FLOOR_HEALTH,
  HALL_DAMAGE,
  HALL_HEALTH,
  MORE_CLERICS,
  MORE_CLERICS_BELOW,
  NO_CLERIC_BOSS,
  NO_CLERIC_POWER,
  PACK_POWER,
  PACK_SIGHT,
} from "@couch-crawl/sim";

const TABLES: Record<string, readonly (number | number[])[]> = {
  BOSS_ALONE,
  ELITE_HEALTH,
  ELITE_PACK_POWER,
  ELITE_PARTY_POWER,
  ELITE_POWER,
  FLOOR_DAMAGE,
  FLOOR_HEALTH,
  HALL_DAMAGE,
  HALL_HEALTH,
  MORE_CLERICS,
  MORE_CLERICS_BELOW,
  NO_CLERIC_BOSS,
  NO_CLERIC_POWER,
  PACK_POWER,
  PACK_SIGHT,
};

/**
 * A list replaces the numbers of that name from the first on, in BOSS_ALONE and
 * MORE_CLERICS_BELOW whole rows. BOSS_DAMAGE and BOSS_HEALTH are percent
 * of what the four bosses have, and BOSS_HEALS what they get back a second. Every worker does it for
 * itself.
 */
export function setNumbers(json: string): void {
  for (const [name, values] of Object.entries(JSON.parse(json) as Record<string, number[]>)) {
    if (name === "BOSS_DAMAGE" || name === "BOSS_HEALTH" || name === "BOSS_HEALS") {
      values.forEach((value, i) => {
        const kind = BOSSES[10 + i]!;
        if (name === "BOSS_HEALS") kind.heals = value;
        else if (name === "BOSS_HEALTH") kind.health = Math.round((kind.health * value) / 100);
        else for (const move of kind.cycle) move.damage = (move.damage * value) / 100;
      });
    } else if (TABLES[name]) Object.assign(TABLES[name], values);
    else throw new Error(`--set does not know ${name}`);
  }
}
