/**
 * The figures of the bosses. Their pages are large and needed on four floors only, so each is
 * loaded when the party gets there. Until then, or without it, a big tinted fiend stands in. No Phaser.
 */
import { DYING_TICKS, EnemyState, SHOT_FUSE } from "@couch-crawl/sim";
import type { Figure, Pose } from "./anim";

export interface BossLook {
  page: string;
  figure: string;
  /** Frames of its clips. */
  clips: Readonly<Record<string, number>>;
  standIn: { figure: Figure; tint: number; size: number };
  /** Screen pixels from the feet to the top. */
  height: number;
}

export const BOSS_LOOKS: Readonly<Record<number, BossLook>> = {
  10: {
    page: "crypt",
    figure: "clapper",
    clips: { walk: 6, attack: 6, die: 4 },
    standIn: { figure: "boulderback", tint: 0xe0c060, size: 1.9 },
    height: 170,
  },
  11: {
    page: "moss",
    figure: "morel",
    clips: { walk: 6, attack: 6, charge: 4, die: 4 },
    standIn: { figure: "puffcap", tint: 0xc89aff, size: 2.1 },
    height: 170,
  },
  12: {
    page: "ice",
    figure: "hog",
    clips: { walk: 6, attack: 6, charge: 4, die: 4 },
    standIn: { figure: "boulderback", tint: 0x9ad4ff, size: 2.1 },
    height: 150,
  },
  13: {
    page: "final",
    figure: "finalboss",
    clips: { idle: 4, walk: 6, attack: 6, shielded: 4, down: 4 },
    standIn: { figure: "boulderback", tint: 0xffa64d, size: 2.4 },
    height: 190,
  },
};

/** World units covered by one round of the step cycle. */
const STRIDE = 60;
const IDLE_MS = 180;

/** Which frame of a boss to show: `ticks` in this state, `walked` in world units. */
export function bossPose(
  type: number,
  state: number,
  ticks: number,
  walked: number,
  direction: number,
  now: number,
): Pose {
  const { clips } = BOSS_LOOKS[type]!;
  const pose = (clip: string, index: number): Pose => ({ clip, direction, index });
  const loop = (clip: string): Pose => pose(clip, Math.floor(now / IDLE_MS) % clips[clip]!);
  const fall = clips.die ? "die" : "down";
  switch (state) {
    case EnemyState.Dying:
      return pose(fall, Math.min(Math.floor((ticks * 4) / DYING_TICKS), 3));
    case EnemyState.Dazed:
      return pose(fall, Math.min(Math.floor(ticks / 6), 2));
    case EnemyState.Windup:
    case EnemyState.Cast:
      return pose("attack", Math.min(Math.floor((ticks / SHOT_FUSE) * 4), 2));
    case EnemyState.Charge:
      return clips.charge ? pose("charge", Math.floor(ticks / 4) % clips.charge) : loop("walk");
    case EnemyState.Recover:
      return pose("attack", 3 + Math.min(Math.floor(ticks / 8), 2));
    case EnemyState.Asleep:
      return clips.shielded ? loop("shielded") : pose("walk", 0);
    default:
      if (clips.shielded) return loop("shielded");
      return pose("walk", Math.floor((walked / STRIDE) * clips.walk!) % clips.walk!);
  }
}
