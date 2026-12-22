/**
 * What needs no rendering of the living details (living.ts), painted in code into one small
 * texture: moths, motes of light, the shadow under a critter, and fog.
 */
import type Phaser from "phaser";

export const AIR = "air";
export const AIR_CELL = 64;
export const FOG_WIDTH = 256;
const FRAMES = ["moth0", "moth1", "mote", "shadow"] as const;
export type AirFrame = (typeof FRAMES)[number];

type Context = CanvasRenderingContext2D;
type Stops = ReadonlyArray<readonly [share: number, alpha: number]>;

/** Colour that fades from the middle outwards. */
function soft(
  c: Context,
  color: string,
  [x, y, rx, ry]: readonly [number, number, number, number],
  stops: Stops,
): void {
  c.save();
  c.translate(x, y);
  c.scale(rx, ry);
  const fill = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  for (const [share, alpha] of stops) fill.addColorStop(share, `rgba(${color},${alpha})`);
  c.fillStyle = fill;
  c.fillRect(-1, -1, 2, 2);
  c.restore();
}

/** Two pairs of wings seen from behind and above, pale, to be tinted. */
function moth(c: Context, spread: number): void {
  const oval = (x: number, y: number, rx: number, ry: number, tone: string, turn = 0): void => {
    c.fillStyle = tone;
    c.beginPath();
    c.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);
    c.fill();
  };
  for (const side of [-1, 1]) {
    oval(32 + side * 7 * spread, 38, 7 * spread, 7, "#c4bcb4");
    oval(32 + side * 9 * spread, 27, 10 * spread, 9, "#f4f0ec", side);
  }
  oval(32, 32, 2.4, 9, "#6c5c50");
}

const PAINT: Record<AirFrame, (c: Context) => void> = {
  moth0: (c) => moth(c, 1),
  moth1: (c) => moth(c, 0.45),
  mote: (c) =>
    soft(
      c,
      "255,255,255",
      [32, 32, 30, 30],
      [
        [0, 1],
        [0.18, 0.8],
        [0.4, 0.2],
        [1, 0],
      ],
    ),
  shadow: (c) =>
    soft(
      c,
      "6,6,12",
      [32, 32, 30, 15],
      [
        [0, 0.6],
        [0.4, 0.4],
        [1, 0],
      ],
    ),
};

/** A few soft swathes that thin out well before the edge. */
function fog(c: Context): void {
  for (const [x, y, rx, ry, alpha] of [
    [128, 64, 122, 58, 0.34],
    [84, 72, 70, 34, 0.3],
    [170, 56, 74, 36, 0.3],
    [128, 84, 88, 26, 0.24],
    [118, 42, 60, 24, 0.22],
  ] as const) {
    soft(
      c,
      "255,255,255",
      [x, y, rx, ry],
      [
        [0, alpha],
        [0.45, alpha * 0.6],
        [0.8, alpha * 0.12],
        [1, 0],
      ],
    );
  }
}

export function makeAirTexture(scene: Phaser.Scene): void {
  if (scene.textures.exists(AIR)) return;
  const texture = scene.textures.createCanvas(AIR, FOG_WIDTH, AIR_CELL + FOG_WIDTH / 2);
  if (!texture) return;
  const c = texture.context;
  FRAMES.forEach((name, i) => {
    c.save();
    c.translate(i * AIR_CELL, 0);
    PAINT[name](c);
    c.restore();
    texture.add(name, 0, i * AIR_CELL, 0, AIR_CELL, AIR_CELL);
  });
  c.save();
  c.translate(0, AIR_CELL);
  fog(c);
  c.restore();
  texture.add("fog", 0, 0, AIR_CELL, FOG_WIDTH, FOG_WIDTH / 2);
  texture.refresh();
}
