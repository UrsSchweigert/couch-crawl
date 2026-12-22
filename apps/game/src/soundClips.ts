/**
 * Which recorded clips stand in for which sound: the files in `public/assets/sfx/` (source and
 * licence in the README there). A sound without a family is always synthesised, and so is one
 * whose clip is not loaded; a fiend's calls (`CALLS`) are silent then. No DOM or Phaser imports, so it is tested in Node.
 */
import { EnemyType } from "@couch-crawl/sim";
import type { SoundName } from "./soundSynth";

/** `gain` sets the families against each other; the files are equally loud but for the taunt. */
export const CLIP_FAMILIES = {
  "sword-slash": { variants: 3, gain: 0.45 },
  "hero-hurt": { variants: 3, gain: 1 },
  "heal-bloom": { variants: 3, gain: 0.7 },
  /** Louder files than the others. */
  taunt: { variants: 3, gain: 0.5 },
  "win-pop": { variants: 1, gain: 0.8 },
  "game-over": { variants: 1, gain: 0.9 },
  "mudling-notice": { variants: 3, gain: 0.4 },
  "mudling-windup": { variants: 3, gain: 0.45 },
  "mudling-attack": { variants: 3, gain: 0.55 },
  "mudling-hit": { variants: 3, gain: 0.6 },
  "mudling-death": { variants: 3, gain: 0.7 },
  "puffcap-notice": { variants: 3, gain: 0.4 },
  "puffcap-windup": { variants: 3, gain: 0.45 },
  "puffcap-attack": { variants: 3, gain: 0.55 },
  "puffcap-hit": { variants: 3, gain: 0.6 },
  "puffcap-death": { variants: 3, gain: 0.7 },
  "boulderback-notice": { variants: 3, gain: 0.4 },
  "boulderback-windup": { variants: 3, gain: 0.45 },
  "boulderback-attack": { variants: 3, gain: 0.55 },
  "boulderback-hit": { variants: 3, gain: 0.6 },
  "boulderback-death": { variants: 3, gain: 0.7 },
  "boulderback-charge": { variants: 3, gain: 0.55 },
} as const;
export type ClipFamily = keyof typeof CLIP_FAMILIES;

/** What a fiend does that is only heard from a clip: nothing is synthesised for these. */
export const CALLS = ["notice", "windup", "attack"] as const;
export type CallName = (typeof CALLS)[number];
export type CueName = SoundName | CallName;
export const isCall = (name: CueName): name is CallName =>
  (CALLS as readonly string[]).includes(name);

const SOUNDS: Partial<Record<SoundName, ClipFamily>> = {
  swing: "sword-slash",
  hurt: "hero-hurt",
  heal: "heal-bloom",
  roar: "boulderback-charge",
  taunt: "taunt",
  cleared: "win-pop",
  over: "game-over",
};

/** The voice of each fiend, by `EnemyType`. */
const FIENDS: Record<number, "mudling" | "puffcap" | "boulderback"> = {
  [EnemyType.Mudling]: "mudling",
  [EnemyType.Puffcap]: "puffcap",
  [EnemyType.Boulderback]: "boulderback",
};

/** `fiend` is the `EnemyType` of the enemy that makes the sound. */
export function clipFamily(name: CueName, fiend?: number): ClipFamily | undefined {
  if (name !== "hit" && name !== "kill" && !isCall(name)) return SOUNDS[name];
  const voice = fiend === undefined ? undefined : FIENDS[fiend];
  return voice && `${voice}-${name === "kill" ? "death" : name}`;
}

/** Relative, like the atlas, so it works under any base path. `variant` counts from 0. */
export const clipPath = (family: ClipFamily, variant: number): string =>
  `assets/sfx/${family}-${variant + 1}.mp3`;
