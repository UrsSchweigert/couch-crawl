/** What is said about gear; in German: german/shop.ts. No DOM or Phaser, so it is tested in Node. */
import { GEAR_PERCENT } from "@couch-crawl/sim";
import { GEAR_DE } from "./german/shop";
import { fill, inLanguage } from "./language";

export const GEAR_WORDS = {
  slots: ["weapon", "armour", "charm"],
  rarities: ["none", "common", "fine", "rare", "epic", "legendary"],
  fresh: ["New weapon", "New armour", "New charm"],
  better: ["Better weapon", "Better armour", "Better charm"],
  gives: ["+{percent}% damage and healing", "+{percent}% health", "skills ready {percent}% sooner"],
  was: ["(was +{percent}%)", "(was +{percent}%)", "(was {percent}%)"],
} as const;
const words = inLanguage(GEAR_WORDS, GEAR_DE);
export const slotName = (slot: number): string => words().slots[slot] ?? "";
export const rarityName = (rarity: number): string => words().rarities[rarity] ?? "";
/** White, green, blue, violet and gold; the pips say the same to the colour-blind. */
export const RARITY_COLORS = [0x888888, 0xf2f2f2, 0x5fd068, 0x5aa9ff, 0xb884ff, 0xffc83d] as const;

const pips = (rarity: number): string => "●".repeat(rarity);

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
  const { fresh, better, gives, was } = words();
  const percent = (of: number): { percent: number } => ({ percent: GEAR_PERCENT[slot]![of]! });
  const title = `${(old > 0 ? better : fresh)[slot]} ${pips(rarity)} ${rarityName(rarity)}`;
  const line = fill(gives[slot]!, percent(rarity));
  return {
    text: `${title}\n${line}${old > 0 ? ` ${fill(was[slot]!, percent(old))}` : ""}`,
    rarity,
  };
}
