/**
 * What the lights of shrines and auras are made of (shrineLooks.ts), painted in code into one
 * texture, so that all of it is drawn at once: the soft pool of light, one sign for each boon that
 * lies on the floor, and the particles. All white, to be tinted.
 */
import type Phaser from "phaser";
import { Shrine } from "@couch-crawl/sim";
import type { SparkFrame } from "./shrineLooks";

export const SHRINE_LIGHT = "shrineLight";
/** Signs are painted from above and lie on the floor at half the height. */
export const SIGN = { width: 256, height: 128 };
export const SPARK_CELL = 64;
const SPARKS: readonly SparkFrame[] = ["mote", "streak", "tongue", "plate", "shard", "glint"];
export const signOf = (type: number): string => `sign${type}`;

type Context = CanvasRenderingContext2D;
type Points = ReadonlyArray<readonly [number, number]>;

function glow(c: Context, r: number, stops: Points): void {
  const fill = c.createRadialGradient(0, 0, 0, 0, 0, r);
  for (const [share, alpha] of stops) fill.addColorStop(share, `rgba(255,255,255,${alpha})`);
  c.fillStyle = fill;
  c.fillRect(-r, -r, r * 2, r * 2);
}

function path(c: Context, points: Points): void {
  c.beginPath();
  points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
}

const polar = (angle: number, r: number): [number, number] => [
  Math.cos(angle) * r,
  Math.sin(angle) * r,
];

/** Around the middle, 124 to the edge, on a floor seen from straight above. */
const SIGNS: Record<number, (c: Context) => void> = {
  // Gusts that spiral out from the feet, thick where they start.
  [Shrine.Hare]: (c) => {
    for (let k = 0; k < 5; k++) {
      const from = (k * Math.PI * 2) / 5;
      for (let i = 0; i < 26; i++) {
        const s = i / 26;
        const [x, y] = polar(from + s * 1.9, 34 + 78 * s);
        c.globalAlpha = 0.85 * Math.sin(Math.PI * Math.min(1, s * 1.15 + 0.06));
        c.beginPath();
        c.arc(x, y, 11 * (1 - s) + 1.5, 0, Math.PI * 2);
        c.fill();
      }
    }
  },
  // A small sun: a bright disc and rays of light, long and short.
  [Shrine.Lantern]: (c) => {
    for (let k = 0; k < 16; k++) {
      const a = (k * Math.PI * 2) / 16;
      const long = k % 2 ? 84 : 118;
      const ray = c.createRadialGradient(0, 0, 30, 0, 0, long);
      ray.addColorStop(0, "rgba(255,255,255,0.9)");
      ray.addColorStop(1, "rgba(255,255,255,0)");
      c.fillStyle = ray;
      path(c, [
        polar(a - 0.12, 34),
        polar(a - 0.045, long),
        polar(a + 0.045, long),
        polar(a + 0.12, 34),
      ]);
      c.fill();
    }
  },
  // Cracks in the floor with fire in them.
  [Shrine.Ember]: (c) => {
    c.lineCap = "round";
    c.lineJoin = "round";
    for (let k = 0; k < 7; k++) {
      let [a, r] = [(k * Math.PI * 2) / 7 + 0.3 * Math.sin(k * 5), 26];
      for (let i = 0; i < 5; i++) {
        const [x, y] = polar(a, r);
        a += 0.24 * Math.sin(k * 7.3 + i * 2.9);
        r += 13 + 6 * Math.abs(Math.sin(k * 3.1 + i));
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(...polar(a, r));
        c.lineWidth = 11 - i * 2;
        c.globalAlpha = 1 - i * 0.13;
        c.stroke();
        if (i !== 2) continue;
        c.beginPath();
        c.moveTo(...polar(a, r));
        c.lineTo(...polar(a + 0.34, r + 16));
        c.lineWidth = 4;
        c.stroke();
      }
    }
  },
  // The plates of a shell, filled and set close together.
  [Shrine.Tortoise]: (c) => {
    const plate = (x: number, y: number, r: number, turn: number, alpha: number): void => {
      c.globalAlpha = alpha;
      path(
        c,
        Array.from({ length: 6 }, (_, i) => {
          const [dx, dy] = polar((i * Math.PI) / 3 + turn, r);
          return [x + dx, y + dy] as const;
        }),
      );
      c.fill();
    };
    plate(0, 0, 32, Math.PI / 6, 0.45);
    for (let k = 0; k < 6; k++) {
      const [x, y] = polar((k * Math.PI) / 3, 62);
      plate(x, y, 32, Math.PI / 6, 0.6);
      const [u, v] = polar((k * Math.PI) / 3 + Math.PI / 6, 102);
      plate(u, v, 17, 0, 0.8);
    }
  },
  // A star of long and short points, hollow, with a gem at each long one.
  [Shrine.Knack]: (c) => {
    const star = (long: number, short: number): Points =>
      Array.from({ length: 10 }, (_, i) =>
        polar((i * Math.PI) / 5 - Math.PI / 2, i % 2 ? short : long),
      );
    c.globalAlpha = 0.3;
    path(c, star(112, 48));
    c.fill();
    c.globalAlpha = 0.95;
    c.lineWidth = 7;
    c.lineJoin = "round";
    c.stroke();
    for (let k = 0; k < 5; k++) {
      const [x, y] = polar(((k * 2 + 1) * Math.PI) / 5 - Math.PI / 2, 88);
      path(c, [
        [x, y - 15],
        [x + 9, y],
        [x, y + 15],
        [x - 9, y],
      ]);
      c.fill();
    }
  },
};

const PAINT: Record<SparkFrame, (c: Context) => void> = {
  mote: (c) =>
    glow(c, 31, [
      [0, 1],
      [0.2, 0.95],
      [0.36, 0.34],
      [1, 0],
    ]),
  // A breath of wind: bright at its head, long and thin behind, a little bent.
  streak: (c) => {
    const line = c.createLinearGradient(-31, 0, 31, 0);
    line.addColorStop(0, "rgba(255,255,255,0)");
    line.addColorStop(0.75, "rgba(255,255,255,1)");
    line.addColorStop(1, "rgba(255,255,255,0.6)");
    c.fillStyle = line;
    c.beginPath();
    c.moveTo(-31, 6);
    c.quadraticCurveTo(4, -9, 31, 0);
    c.quadraticCurveTo(4, 1, -31, 6);
    c.fill();
  },
  tongue: (c) => {
    const up = c.createLinearGradient(0, 31, 0, -31);
    up.addColorStop(0, "rgba(255,255,255,0)");
    up.addColorStop(0.25, "rgba(255,255,255,1)");
    up.addColorStop(1, "rgba(255,255,255,0.35)");
    c.fillStyle = up;
    c.beginPath();
    c.moveTo(3, -31);
    c.bezierCurveTo(-4, -8, -19, 2, -14, 18);
    c.bezierCurveTo(-10, 31, 12, 31, 15, 16);
    c.bezierCurveTo(18, 2, 6, -8, 3, -31);
    c.fill();
  },
  // A plate of stone, seen a little from above.
  plate: (c) => {
    c.save();
    c.scale(1, 0.62);
    path(
      c,
      Array.from({ length: 6 }, (_, i) => polar((i * Math.PI) / 3, 29)),
    );
    c.globalAlpha = 0.55;
    c.fill();
    c.globalAlpha = 1;
    c.lineWidth = 5;
    c.lineJoin = "round";
    path(
      c,
      Array.from({ length: 6 }, (_, i) => polar((i * Math.PI) / 3, 26)),
    );
    c.stroke();
    c.restore();
  },
  shard: (c) => {
    c.globalAlpha = 1;
    path(c, [
      [0, -31],
      [11, -4],
      [0, 31],
    ]);
    c.fill();
    c.globalAlpha = 0.55;
    path(c, [
      [0, -31],
      [-11, -4],
      [0, 31],
    ]);
    c.fill();
  },
  glint: (c) => {
    glow(c, 14, [
      [0, 1],
      [1, 0],
    ]);
    path(
      c,
      Array.from({ length: 8 }, (_, i) => polar((i * Math.PI) / 4, i % 2 ? 4 : 30)),
    );
    c.fill();
  },
};

/** White, to be tinted, or in `color` for a browser that cannot tint. */
export function makeShrineTexture(scene: Phaser.Scene, key = SHRINE_LIGHT, color?: number): void {
  if (scene.textures.exists(key)) return;
  const { width, height } = SIGN;
  const texture = scene.textures.createCanvas(key, width * 2, height * 3 + SPARK_CELL);
  if (!texture) return;
  const c = texture.context;
  const cell = (
    name: string,
    [x, y, w, h]: readonly [number, number, number, number],
    paint: () => void,
  ): void => {
    c.save();
    c.beginPath();
    c.rect(x, y, w, h);
    c.clip();
    c.translate(x + w / 2, y + h / 2);
    c.fillStyle = c.strokeStyle = "#ffffff";
    paint();
    c.restore();
    texture.add(name, 0, x, y, w, h);
  };
  cell("pool", [0, 0, width, height], () => {
    c.scale(1, 0.5);
    glow(c, 126, [
      [0, 0.9],
      [0.35, 0.5],
      [0.7, 0.14],
      [1, 0],
    ]);
  });
  Object.entries(SIGNS).forEach(([type, paint], i) => {
    const at = [((i + 1) % 2) * width, Math.floor((i + 1) / 2) * height] as const;
    // Drawn twice, first blurred, so that the sign itself seems to give light.
    cell(signOf(Number(type)), [...at, width, height], () => {
      for (const blur of [14, 0]) {
        c.save();
        c.shadowColor = "#ffffff";
        c.shadowBlur = blur;
        c.scale(1, 0.5);
        paint(c);
        c.restore();
      }
    });
  });
  SPARKS.forEach((name, i) =>
    cell(name, [i * SPARK_CELL, height * 3, SPARK_CELL, SPARK_CELL], () => PAINT[name](c)),
  );
  if (color !== undefined) {
    c.globalCompositeOperation = "source-in";
    c.fillStyle = `#${color.toString(16).padStart(6, "0")}`;
    c.fillRect(0, 0, texture.width, texture.height);
    c.globalCompositeOperation = "source-over";
  }
  texture.refresh();
}
