/**
 * The light of a round church window on the floor: two rings of pointed panes. The healing circle,
 * the Cleric's Flash and a New Dawn cast it. No Phaser, so it is tested in Node.
 */

/** Of a pane's edge: the angle, and the share of the window's radius. */
export type Corner = readonly [angle: number, far: number];

export interface Pane {
  middle: Corner;
  /** Around it, in order. */
  edge: readonly Corner[];
  /** Which of the window's three colours. */
  tone: 0 | 1 | 2;
}

function ringOf(count: number, near: number, far: number, tones: Pane["tone"][], off = 0): Pane[] {
  return Array.from({ length: count }, (_, i) => {
    const angle = ((i + off) / count) * Math.PI * 2;
    const half = (Math.PI / count) * 0.84;
    const corner = (side: number, share: number): Corner => [angle + side * half, share];
    return {
      middle: corner(0, (near + far) / 2),
      edge: [
        corner(-0.55, near),
        corner(-1, far * 0.86),
        corner(-0.6, far * 0.97),
        corner(0, far * 1.06),
        corner(0.6, far * 0.97),
        corner(1, far * 0.86),
        corner(0.55, near),
      ],
      tone: tones[i % tones.length]!,
    };
  });
}

export const ROSE: readonly Pane[] = [
  ...ringOf(12, 0.56, 0.86, [0, 1, 2]),
  ...ringOf(6, 0.23, 0.5, [1, 2], 0.5),
];

export interface Glass {
  tones: readonly [number, number, number];
  /** The stone tracery between the panes, lit. */
  lead: number;
}

/** Green and gold. */
export const HEALING_GLASS: Glass = { tones: [0x7fae42, 0xd6a63e, 0x4f9a50], lead: 0xd2e67e };
/** The first sun of a New Dawn. */
export const DAWN_GLASS: Glass = { tones: [0xc8862e, 0xe8c060, 0xb86a3c], lead: 0xffe8b0 };
export const FLASH_GLASS: Glass = { tones: [0x5a86a8, 0x8fb8d4, 0x4a6c94], lead: 0xdff1ff };
