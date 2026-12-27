/** What a shrine is called, what it says, and how long its boon still runs. */
import { HeroClass, type HeroClassValue } from "@couch-crawl/protocol";
import { EBB_STEPS, Shrine, TICK_RATE, ebbOf } from "@couch-crawl/sim";
import { keyMap } from "./keymap";

export interface ShrineLook {
  name: string;
  color: number;
  /** What it does, read before taking it. */
  offer: string;
}

export const SHRINES: Readonly<Record<number, ShrineLook>> = {
  [Shrine.Hare]: { name: "Hare", color: 0x9fd8ff, offer: "run faster" },
  [Shrine.Lantern]: { name: "Lantern", color: 0xffd36b, offer: "a wider light and map" },
  [Shrine.Ember]: { name: "Ember", color: 0xff8a3d, offer: "hit and heal harder" },
  [Shrine.Tortoise]: { name: "Tortoise", color: 0xb9b4aa, offer: "take less damage" },
  [Shrine.Knack]: { name: "Knack", color: 0xb98cff, offer: "a new trick for your class" },
};

const TRICKS: Partial<Record<HeroClassValue, string>> = {
  [HeroClass.Warrior]: "your swing hits all round",
  [HeroClass.Cleric]: "your circle is larger",
  [HeroClass.Ranger]: "your volley has 4 more arrows",
};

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
  const shrine = SHRINES[type];
  if (!shrine) return "";
  const offer = (type === Shrine.Knack && TRICKS[heroClass]) || shrine.offer;
  const line = `${shrine.name} shrine: ${offer} for 3 minutes. Press ${keyMap.name("use")} or click`;
  const old = SHRINES[running.type];
  return old ? `${line}\nReplaces ${old.name} (${clock(running.ticks)} left)` : line;
}

/** In its last 15 seconds the line blinks and the aura thins. */
export const isEbbing = (type: number, ticks: number): boolean =>
  !!SHRINES[type] && ticks > 0 && ebbOf(ticks) < EBB_STEPS;

/** The line in the corner while a boon runs. */
export function boonLine(type: number, heroClass: HeroClassValue, ticks: number): string {
  const shrine = SHRINES[type];
  if (!shrine || ticks <= 0) return "";
  const offer = (type === Shrine.Knack && TRICKS[heroClass]) || shrine.offer;
  return `${shrine.name}: ${offer} · ${clock(ticks)}`;
}
