/** The colours of the effects. None may be the red of the warnings (enemyView.ts). */
import { EnemyType } from "@couch-crawl/sim";

export const COLORS = {
  white: 0xffffff,
  spark: 0xffe9a8,
  dust: 0xb9a890,
  heal: 0x9bff3d,
  gold: 0xffd45a,
  /** Neither the green of healing nor the red of the warnings. */
  shout: 0xffbf38,
  mudling: 0x3fd6c0,
  puffcap: 0xb06cf0,
  spore: 0xd9a8ff,
  boulderback: 0x5a62c8,
  crystal: 0x7ff0ff,
  bone: 0xe8dfc4,
  light: 0x8fd0ff,
  shade: 0x8a6ad0,
  wood: 0x9a6a3c,
  rope: 0xe0c08a,
  stone: 0x8c8794,
  /** The Lantern King's fire: gold, not red. */
  lantern: 0xffb54a,
} as const;

/** Of the small fiend, the one that throws, what it throws, the big one and its splinters, by place. */
export const FIEND_COLORS = [
  {
    small: COLORS.mudling,
    lobber: COLORS.puffcap,
    spore: COLORS.spore,
    big: COLORS.boulderback,
    shard: COLORS.crystal,
  },
  { small: 0xa83c74, lobber: 0x2f9c98, spore: 0x9a6c3c, big: 0x7a5478, shard: 0xe8dfc4 },
  { small: 0x8fd0f0, lobber: 0x4a5a98, spore: 0xe0f4ff, big: 0xd4ecfa, shard: 0xa8e8ff },
] as const;

/** Of a boss's attacks: what flies about, and the glow behind it. */
export const BOSS_COLORS: Record<number, { bits: number; glow: number }> = {
  [EnemyType.Clapper]: { bits: 0xd8a24a, glow: 0xffd890 },
  [EnemyType.Morel]: { bits: 0x9a6c3c, glow: 0xd8b070 },
  [EnemyType.Hog]: { bits: 0xa8e8ff, glow: 0xd8f4ff },
  [EnemyType.King]: { bits: COLORS.lantern, glow: 0xffd070 },
};
