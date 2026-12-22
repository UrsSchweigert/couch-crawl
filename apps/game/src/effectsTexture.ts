/** The pieces the particles are made of, painted once into one small texture so that they batch. */
import type Phaser from "phaser";
import { SPRITES, type SpriteName } from "./effectsParticles";

export const TEXTURE = "fx";
export const CELL = 32;

type Context = CanvasRenderingContext2D;
type Corners = ReadonlyArray<readonly [number, number]>;

function polygon(c: Context, points: Corners): void {
  c.beginPath();
  points.forEach(([x, y], i) => (i === 0 ? c.moveTo(x, y) : c.lineTo(x, y)));
  c.closePath();
}

/** Light that fades from the middle outwards: alphas at the given shares of the radius. */
function soft(c: Context, x: number, y: number, r: number, stops: Corners): void {
  const light = c.createRadialGradient(x, y, 0, x, y, r);
  for (const [share, alpha] of stops) light.addColorStop(share, `rgba(255,255,255,${alpha})`);
  c.fillStyle = light;
  c.fillRect(x - r, y - r, r * 2, r * 2);
}

/** Lit from above, dark below, to be tinted. */
function shaded(c: Context): void {
  const fill = c.createLinearGradient(0, 3, 0, 30);
  fill.addColorStop(0, "#ffffff");
  fill.addColorStop(0.45, "#c4c0c4");
  fill.addColorStop(1, "#5e5a62");
  c.fillStyle = fill;
}

const PAINT: Record<SpriteName, (c: Context) => void> = {
  puff: (c) => {
    // A few soft lumps: smoke, not a cartoon cloud.
    for (const [x, y, r, a] of [
      [16, 16, 14, 0.55],
      [10, 19, 9, 0.5],
      [22, 18, 9, 0.45],
      [15, 9, 8, 0.5],
    ] as const) {
      soft(c, x, y, r, [
        [0, a],
        [0.5, a * 0.6],
        [1, 0],
      ]);
    }
  },
  bead: (c) => {
    shaded(c);
    c.beginPath();
    c.arc(16, 16, 13, 0, Math.PI * 2);
    c.fill();
  },
  chip: (c) => {
    shaded(c);
    polygon(c, [
      [5, 10],
      [20, 4],
      [28, 19],
      [17, 28],
      [9, 23],
    ]);
    c.fill();
  },
  shard: (c) => {
    shaded(c);
    polygon(c, [
      [16, 0],
      [22, 14],
      [16, 32],
      [10, 14],
    ]);
    c.fill();
  },
  hook: (c) => {
    shaded(c);
    c.strokeStyle = c.fillStyle;
    c.lineWidth = 4;
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(20, 3);
    c.lineTo(20, 18);
    c.arc(13, 18, 7, 0, Math.PI);
    c.lineTo(9, 13);
    c.stroke();
  },
  glow: (c) =>
    soft(c, 16, 16, 16, [
      [0, 1],
      [0.25, 0.55],
      [0.6, 0.14],
      [1, 0],
    ]),
  // A candle flame's worth of light: a hard little core in a halo.
  mote: (c) =>
    soft(c, 16, 16, 16, [
      [0, 1],
      [0.2, 1],
      [0.32, 0.4],
      [1, 0],
    ]),
  // A spark: bright at its head, thin behind it.
  streak: (c) => {
    const line = c.createLinearGradient(0, 0, CELL, 0);
    line.addColorStop(0, "rgba(255,255,255,0)");
    line.addColorStop(0.8, "rgba(255,255,255,1)");
    c.fillStyle = line;
    polygon(c, [
      [0, 16],
      [27, 14.5],
      [32, 16],
      [27, 17.5],
    ]);
    c.fill();
  },
  // A shaft of light that stands on the floor.
  beam: (c) => {
    for (let x = 11; x < 21; x++) {
      const across = 1 - Math.abs(x + 0.5 - 16) / 5;
      const up = c.createLinearGradient(0, 0, 0, CELL);
      up.addColorStop(0, "rgba(255,255,255,0)");
      up.addColorStop(0.85, `rgba(255,255,255,${across * 0.8})`);
      up.addColorStop(1, "rgba(255,255,255,0)");
      c.fillStyle = up;
      c.fillRect(x, 0, 1, CELL);
    }
  },
  feather: (c) => {
    shaded(c);
    polygon(c, [
      [0, 16],
      [8, 12],
      [22, 12.5],
      [32, 16],
      [20, 19],
      [15, 17.5],
      [11, 20],
    ]);
    c.fill();
  },
  // Torn, waving strips of a cloak that trail behind it.
  cloth: (c) => {
    for (const [y, bow, wide, alpha] of [
      [10, -7, 5, 0.75],
      [16, 6, 7, 1],
      [22, -4, 4, 0.6],
    ] as const) {
      const strip = c.createLinearGradient(0, 0, CELL, 0);
      strip.addColorStop(0, "rgba(120,114,124,0)");
      strip.addColorStop(0.5, `rgba(190,184,194,${alpha * 0.8})`);
      strip.addColorStop(0.85, `rgba(255,255,255,${alpha})`);
      strip.addColorStop(1, "rgba(255,255,255,0)");
      c.fillStyle = strip;
      c.beginPath();
      c.moveTo(0, y - bow * 0.3);
      c.bezierCurveTo(10, y + bow, 20, y - bow, 32, y - wide / 2);
      c.lineTo(32, y + wide / 2);
      c.bezierCurveTo(20, y - bow + wide, 10, y + bow + wide * 0.4, 0, y - bow * 0.3);
      c.fill();
    }
  },
};

export function makeTexture(scene: Phaser.Scene): void {
  if (scene.textures.exists(TEXTURE)) return;
  const texture = scene.textures.createCanvas(TEXTURE, CELL * SPRITES.length, CELL);
  if (!texture) return;
  const c = texture.context;
  SPRITES.forEach((name, i) => {
    c.save();
    c.translate(i * CELL, 0);
    c.beginPath();
    c.rect(0, 0, CELL, CELL);
    c.clip();
    PAINT[name](c);
    c.restore();
    texture.add(name, 0, i * CELL, 0, CELL, CELL);
  });
  texture.refresh();
}
