/**
 * Which recorded clips stand in for which sound: the files in `public/assets/sfx/` (source and
 * licence in the README there). A sound without a family is always synthesised, and so is one
 * whose clip is not loaded. No DOM or Phaser imports, so it is tested in Node.
 */
import { EnemyType } from "@couch-crawl/sim";
import type { SoundName } from "./soundSynth";

/** `gain` sets the families against each other; the files are all equally loud. */
export const CLIP_FAMILIES = {
  "sword-slash": { variants: 3, gain: 0.45 },
  "hero-hurt": { variants: 3, gain: 1 },
  "heal-bloom": { variants: 3, gain: 0.7 },
  "dragon-roar": { variants: 3, gain: 0.3 },
  "win-pop": { variants: 1, gain: 0.8 },
  "game-over": { variants: 1, gain: 0.9 },
  "fiend-slimeling-hit": { variants: 3, gain: 0.6 },
  "fiend-slimeling-death": { variants: 3, gain: 0.7 },
  "fiend-toadlord-hit": { variants: 3, gain: 0.6 },
  "fiend-toadlord-death": { variants: 3, gain: 0.7 },
  "fiend-bonehead-hit": { variants: 3, gain: 0.7 },
  "fiend-bonehead-death": { variants: 3, gain: 0.8 },
} as const;
export type ClipFamily = keyof typeof CLIP_FAMILIES;

const SOUNDS: Partial<Record<SoundName, ClipFamily>> = {
  swing: "sword-slash",
  hurt: "hero-hurt",
  heal: "heal-bloom",
  roar: "dragon-roar",
  cleared: "win-pop",
  over: "game-over",
};

/** The voice of each fiend, by `EnemyType`. */
const FIENDS: Record<number, "slimeling" | "toadlord" | "bonehead"> = {
  [EnemyType.Mudling]: "slimeling",
  [EnemyType.Puffcap]: "toadlord",
  [EnemyType.Boulderback]: "bonehead",
};

/** `fiend` is the `EnemyType` of the enemy that was hit or died. */
export function clipFamily(name: SoundName, fiend?: number): ClipFamily | undefined {
  if (name !== "hit" && name !== "kill") return SOUNDS[name];
  const voice = fiend === undefined ? undefined : FIENDS[fiend];
  return voice && `fiend-${voice}-${name === "hit" ? "hit" : "death"}`;
}

/** Relative, like the atlas, so it works under any base path. `variant` counts from 0. */
export const clipPath = (family: ClipFamily, variant: number): string =>
  `assets/sfx/${family}-${variant + 1}.mp3`;
