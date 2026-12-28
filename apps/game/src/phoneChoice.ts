/**
 * What is chosen before a game on a phone begins. It goes into the address, where start.ts finds it
 * as in every other local game, and a reload brings the same choice back. No DOM.
 */
import { FINAL_FLOOR } from "@couch-crawl/sim";

export const PHONE_CLASSES = ["warrior", "cleric", "ranger"] as const;
export type PhoneClass = (typeof PHONE_CLASSES)[number];
export const MOST_HEALERS = 4;
export const FLOORS = FINAL_FLOOR;

export interface PhoneChoice {
  heroClass: PhoneClass;
  healers: number;
  floor: number;
}

export const USUAL: PhoneChoice = { heroClass: "warrior", healers: 2, floor: 1 };

function whole(text: string | null, least: number, most: number, usual: number): number {
  const value = text ? Number(text) : NaN;
  return Number.isInteger(value) && value >= least && value <= most ? value : usual;
}

export function choiceIn(address: string): PhoneChoice {
  const { searchParams } = new URL(address);
  const named = searchParams.get("class")?.toLowerCase();
  return {
    heroClass: PHONE_CLASSES.find((name) => name === named) ?? USUAL.heroClass,
    healers: whole(searchParams.get("healers"), 0, MOST_HEALERS, USUAL.healers),
    floor: whole(searchParams.get("floor"), 1, FLOORS, USUAL.floor),
  };
}

/** What would join or make a session, or show something else than a game to play. */
const NOT_HERE = ["code", "online", "watch", "measure", "stress", "figures"];

/** The address without anything of a session: this page is for one player alone. */
export function soloAddress(address: string): string {
  const url = new URL(address);
  for (const name of NOT_HERE) url.searchParams.delete(name);
  url.hash = "";
  return url.href;
}

export function addressWith(address: string, { heroClass, healers, floor }: PhoneChoice): string {
  const url = new URL(soloAddress(address));
  url.searchParams.set("class", heroClass);
  url.searchParams.set("healers", String(healers));
  url.searchParams.set("floor", String(floor));
  return url.href;
}
