/** The figures of the bosses. No Phaser. */
import { DYING_TICKS, EnemyState, SHOT_FUSE } from "@couch-crawl/sim";
import type { Pose } from "./anim";

export interface BossLook {
  figure: string;
  /** Frames of its clips. */
  clips: Readonly<Record<string, number>>;
}

export const BOSS_LOOKS: Readonly<Record<number, BossLook>> = {
  10: {
    figure: "clapper",
    clips: { walk: 6, attack: 6, die: 4 },
  },
  11: {
    figure: "morel",
    clips: { walk: 6, attack: 6, charge: 4, die: 4 },
  },
  12: {
    figure: "hog",
    clips: { walk: 6, attack: 6, charge: 4, die: 4 },
  },
  13: {
    figure: "finalboss",
    clips: { idle: 4, walk: 6, attack: 6, shielded: 4, down: 4 },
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
