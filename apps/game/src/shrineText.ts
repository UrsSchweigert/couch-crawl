/**
 * What a shrine is called, what it says, and how long its boon still runs; in German:
 * german/shrines.ts.
 */
import { HeroClass, type HeroClassValue } from "@couch-crawl/protocol";
import { EBB_STEPS, Shrine, TICK_RATE, ebbOf } from "@couch-crawl/sim";
import { SHRINES_DE } from "./german/shrines";
import { say } from "./keymap";
import { fill, inLanguage } from "./language";

export const SHRINE_COLORS: Readonly<Record<number, number>> = {
  [Shrine.Hare]: 0x9fd8ff,
  [Shrine.Lantern]: 0xffd36b,
  [Shrine.Ember]: 0xff8a3d,
  [Shrine.Tortoise]: 0xb9b4aa,
  [Shrine.Knack]: 0xb98cff,
};

export const SHRINE_WORDS = {
  /** `offer`: what it does, read before taking it. */
  kinds: {
    [Shrine.Hare]: { name: "Hare", offer: "run faster" },
    [Shrine.Lantern]: { name: "Lantern", offer: "a wider light and map" },
    [Shrine.Ember]: { name: "Ember", offer: "hit and heal harder" },
    [Shrine.Tortoise]: { name: "Tortoise", offer: "take less damage" },
    [Shrine.Knack]: { name: "Knack", offer: "a new trick for your class" },
  },
  tricks: {
    [HeroClass.Warrior]: "your swing hits all round",
    [HeroClass.Cleric]: "your circle is larger",
    [HeroClass.Ranger]: "your volley has 4 more arrows",
    [HeroClass.Battlemage]: "your orb bursts twice as wide",
    [HeroClass.Rogue]: "your cuts hit up to 5 fiends",
  },
  near: "{name} shrine: {offer} for 3 minutes. Press {use} or click",
  replaces: "Replaces {name} ({left} left)",
} as const;
const words = inLanguage(SHRINE_WORDS, SHRINES_DE);

type Kind = keyof typeof SHRINE_WORDS.kinds;
/** Its name and what it gives this class; undefined for no shrine. */
function shrineOf(
  type: number,
  heroClass: HeroClassValue,
): { name: string; offer: string } | undefined {
  const { kinds, tricks } = words();
  const kind = (kinds as Partial<typeof kinds>)[type as Kind];
  return kind && type === Shrine.Knack ? { ...kind, offer: tricks[heroClass] } : kind;
}

export function clock(ticks: number): string {
  const seconds = Math.ceil(Math.max(ticks, 0) / TICK_RATE);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/** Beside a shrine; `running`: the boon it would replace. */
export function nearLine(
  type: number,
  heroClass: HeroClassValue,
  running: { type: number; ticks: number },
): string {
  const shrine = shrineOf(type, heroClass);
  if (!shrine) return "";
  const { near, replaces } = words();
  const line = say(fill(near, shrine));
  const old = shrineOf(running.type, heroClass);
  if (!old) return line;
  return `${line}\n${fill(replaces, { name: old.name, left: clock(running.ticks) })}`;
}

/** In its last 15 seconds the line blinks and the aura thins. */
export const isEbbing = (type: number, ticks: number): boolean =>
  type in SHRINE_COLORS && ticks > 0 && ebbOf(ticks) < EBB_STEPS;

/** The line in the corner while a boon runs. */
export function boonLine(type: number, heroClass: HeroClassValue, ticks: number): string {
  const shrine = shrineOf(type, heroClass);
  if (!shrine || ticks <= 0) return "";
  return `${shrine.name}: ${shrine.offer} · ${clock(ticks)}`;
}
