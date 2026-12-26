/**
 * What the rings that fill and the column of light are made of (ringLooks.ts), painted in code into
 * one texture of 1 MiB, so that all light of one depth is drawn at once. White, to be tinted.
 */
import type Phaser from "phaser";

export const RING_LIGHT = "ringLight";
/** Half the width of the ring in the picture `line`. */
export const LINE_RADIUS = 216;
/** x, y, width, height in the texture. */
export const RING_FRAMES = {
  /** A whole ring, thin and faint: where to stand. */
  line: [0, 0, 512, 256],
  column: [0, 256, 128, 256],
  /** The same ring, broad and soft, to lie dark under the light. */
  shade: [128, 256, 256, 128],
  /** A pool of light on the floor. */
  pool: [128, 384, 256, 128],
  dab: [384, 256, 64, 64],
  mote: [384, 320, 64, 64],
} as const;
export type RingFrame = keyof typeof RING_FRAMES;

const bell = (x: number, wide: number): number => Math.exp(-((x / wide) ** 2));
const smooth = (x: number): number => {
  const s = Math.min(Math.max(x, 0), 1);
  return s * s * (3 - 2 * s);
};
const RIM = LINE_RADIUS / 256;

/** How bright each picture is at `x`, `y`, both from -1 to 1. All are 0 at their edges. */
const BRIGHT: Record<RingFrame, (x: number, y: number) => number> = {
  line: (x, y) => {
    const off = Math.hypot(x, y) - RIM;
    return 0.8 * bell(off, 0.016) + 0.22 * bell(off, 0.055);
  },
  shade: (x, y) => bell(Math.hypot(x, y) - RIM, 0.07),
  pool: (x, y) => (1 - smooth(Math.hypot(x, y))) ** 1.5,
  dab: (x, y) => {
    const r = Math.hypot(x, y);
    return 0.5 * bell(r, 0.21) + 0.07 * (1 - smooth(r));
  },
  mote: (x, y) => {
    const r = Math.hypot(x, y);
    return Math.min(bell(r, 0.2) + 0.35 * (1 - smooth(r)) ** 2, 1);
  },
  column: (x, y) => {
    // A little wider at its foot, which is round like the pool it stands in.
    const across = x / (0.62 + 0.3 * smooth((y + 1) / 2));
    const foot = 0.8 + 0.14 * Math.sqrt(Math.max(1 - across * across, 0));
    const rays = 0.86 + 0.14 * Math.sin(across * 17 + 1) * Math.sin(across * 7.3);
    const body = 0.5 * bell(across, 0.24) + 0.5 * bell(across, 0.52) * rays;
    return body * smooth((1 - Math.abs(x)) * 5) * smooth((y + 1) / 1.1) * smooth((foot - y) / 0.2);
  },
};

export function makeRingTexture(scene: Phaser.Scene, key = RING_LIGHT, color = 0xffffff): void {
  if (scene.textures.exists(key)) return;
  const texture = scene.textures.createCanvas(key, 512, 512);
  if (!texture) return;
  const c = texture.context;
  for (const [name, [left, top, width, height]] of Object.entries(RING_FRAMES)) {
    const picture = c.createImageData(width, height);
    const bright = BRIGHT[name as RingFrame];
    for (let i = 0; i < width * height; i++) {
      const x = (((i % width) + 0.5) / width) * 2 - 1;
      const y = ((Math.floor(i / width) + 0.5) / height) * 2 - 1;
      picture.data[i * 4] = color >> 16;
      picture.data[i * 4 + 1] = (color >> 8) & 255;
      picture.data[i * 4 + 2] = color & 255;
      picture.data[i * 4 + 3] = 255 * bright(x, y);
    }
    c.putImageData(picture, left, top);
    texture.add(name, 0, left, top, width, height);
  }
  texture.refresh();
}
