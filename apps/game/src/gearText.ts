/** What is said about gear. No DOM or Phaser, so it is tested in Node. */
import { GEAR_PERCENT } from "@couch-crawl/sim";

const SLOTS = ["weapon", "armour", "charm"] as const;
export const RARITIES = ["", "common", "fine", "rare", "epic", "legendary"] as const;
/** White, green, blue, violet and gold; the pips say the same to the colour-blind. */
export const RARITY_COLORS = [0x888888, 0xf2f2f2, 0x5fd068, 0x5aa9ff, 0xb884ff, 0xffc83d] as const;

const pips = (rarity: number): string => "●".repeat(rarity);

const gives = (slot: number, rarity: number): string => {
  const percent = GEAR_PERCENT[slot]![rarity]!;
  if (slot === 0) return `+${percent}% damage and healing`;
  return slot === 1 ? `+${percent}% health` : `skills ready ${percent}% sooner`;
};

export interface GearCard {
  text: string;
  rarity: number;
}

/** "Better armour (rare): +9% health (was +3%)", when something better was put on. */
export function gearCard(before: readonly number[], now: readonly number[]): GearCard | undefined {
  const slot = now.findIndex((rarity, i) => rarity > (before[i] ?? 0));
  if (slot < 0) return undefined;
  const rarity = now[slot]!;
  const old = before[slot] ?? 0;
  const was = old > 0 ? ` (was ${slot < 2 ? "+" : ""}${GEAR_PERCENT[slot]![old]}%)` : "";
  const text = `${old > 0 ? "Better" : "New"} ${SLOTS[slot]} ${pips(rarity)} ${RARITIES[rarity]}`;
  return { text: `${text}\n${gives(slot, rarity)}${was}`, rarity };
}

/** For the info line: "weapon ●● fine, no armour, no charm". */
export const gearLine = (gear: readonly number[]): string =>
  SLOTS.map((slot, i) => {
    const rarity = gear[i] ?? 0;
    return rarity > 0 ? `${slot} ${pips(rarity)} ${RARITIES[rarity]}` : `no ${slot}`;
  }).join(", ");
