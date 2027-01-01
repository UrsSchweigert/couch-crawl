/** The colours of the effects. None may be the red of the warnings (enemyView.ts). */
import { EnemyType } from "@couch-crawl/sim";

export const COLORS = {
  white: 0xffffff,
  /** Soot and smoke behind whatever is bright. */
  smoke: 0x14100e,
  ink: 0x0e0916,
  steelDark: 0x515b69,
  silver: 0xeef0ee,
  iron: 0x868c96,
  candle: 0xffe2a6,
  ember: 0xff9a3c,
  /** What a warm spark cools to: brown, well away from the red of the warnings. */
  rust: 0xa8551c,
  feather: 0x9c7cc8,
  spark: 0xffdc96,
  dust: 0x75695a,
  heal: 0xa8d050,
  gold: 0xf0c766,
  /** Neither the green of healing nor the red of the warnings. */
  shout: 0xf3b84c,
  mudling: 0x3fd6c0,
  puffcap: 0xb06cf0,
  spore: 0xd9a8ff,
  boulderback: 0x5a62c8,
  crystal: 0x7ff0ff,
  bone: 0xe8dfc4,
  light: 0x8fd0ff,
  shade: 0x8a68b8,
  wood: 0x7c5430,
  rope: 0xc4a470,
  stone: 0x8c8794,
  /** The Battlemage's moonlight, and the violet round it. */
  moon: 0xe2e9ff,
  violet: 0xa487f5,
  /** A Rogue's blow on somebody who looks at another: more orange than the red of the warnings. */
  copper: 0xd98f52,
  soot: 0x5f5c66,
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
  // The Foundry: slag and scorched iron.
  { small: 0xffa23c, lobber: 0x8a5a3c, spore: 0xffb04a, big: 0x7c6a98, shard: 0xffc060 },
] as const;

/** Of a boss's attacks: what flies about, and the glow behind it. */
export const BOSS_COLORS: Record<number, { bits: number; glow: number }> = {
  [EnemyType.Clapper]: { bits: 0xd8a24a, glow: 0xffd890 },
  [EnemyType.Morel]: { bits: 0x9a6c3c, glow: 0xd8b070 },
  [EnemyType.Hog]: { bits: 0xa8e8ff, glow: 0xd8f4ff },
  [EnemyType.King]: { bits: COLORS.lantern, glow: 0xffd070 },
};
