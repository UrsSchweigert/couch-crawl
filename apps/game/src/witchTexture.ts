/**
 * What witchfire and the light round a floor's secret are made of (secretLooks.ts), painted in code
 * into one texture. It has its colours already, so it looks the same where nothing can be tinted.
 */
import type Phaser from "phaser";
import { LAMP_LIGHT, TONGUES, WITCH } from "./secretLooks";

export const WITCH_LIGHT = "witchLight";
export const POOL = { width: 128, height: 64 };
export const TONGUE = { width: 64, height: 128 };
export const EMBER = 32;

type Context = CanvasRenderingContext2D;

const css = (color: number, alpha: number): string =>
  `rgba(${color >> 16},${(color >> 8) & 255},${color & 255},${alpha})`;

function glow(c: Context, r: number, stops: readonly (readonly [number, number, number])[]): void {
  const fill = c.createRadialGradient(0, 0, 0, 0, 0, r);
  for (const [share, color, alpha] of stops) fill.addColorStop(share, css(color, alpha));
  c.fillStyle = fill;
  c.fillRect(-r, -r, r * 2, r * 2);
}

/** The outline of a tongue from its root at 0,0: up along one side of a bent line, down the other. */
function tongue(c: Context, high: number, half: number, bend: number, waves: number): void {
  const steps = 24;
  const at = (s: number): [number, number] => {
    // Round at the root, widest low down, then ever thinner to the tip.
    const width = half * Math.min(1, Math.sqrt(s / 0.14)) * (1 - s) ** 0.85 * (1 + 0.35 * s);
    return [bend * Math.sin(s * waves) * s, width];
  };
  c.beginPath();
  for (let i = 0; i <= steps; i++) {
    const [x, w] = at(i / steps);
    c.lineTo(x - w, (-high * i) / steps);
  }
  for (let i = steps; i >= 0; i--) {
    const [x, w] = at(i / steps);
    c.lineTo(x + w, (-high * i) / steps);
  }
  c.closePath();
}

/** Height, half width, bend and waves of each of the three; the second has a smaller one beside it. */
const SHAPES: readonly (readonly (readonly [number, number, number, number, number])[])[] = [
  [[108, 17, 13, 4.2, 0]],
  [
    [104, 13, -11, 5, -5],
    [58, 9, 9, 3.6, 13],
  ],
  [
    [112, 11, 15, 6, 2],
    [44, 8, -8, 3.4, -13],
  ],
];

function paintTongue(c: Context, shape: number): void {
  // From a dark violet edge to a pale heart low in the flame; blurred outside, never a clean line.
  const layers = [
    [1, 1, WITCH.edge, 0.55, 7],
    [0.93, 0.8, WITCH.body, 0.85, 3],
    [0.62, 0.5, 0xb98aff, 0.9, 3],
    [0.36, 0.3, WITCH.heart, 0.95, 3],
  ] as const;
  for (const [high, wide, color, alpha, blur] of layers) {
    for (const [h, half, bend, waves, aside] of SHAPES[shape]!) {
      c.save();
      c.translate(aside, 0);
      const fill = c.createLinearGradient(0, 0, 0, -h * high);
      fill.addColorStop(0, css(color, 0));
      fill.addColorStop(0.16, css(color, alpha));
      fill.addColorStop(0.7, css(color, alpha * 0.8));
      fill.addColorStop(1, css(color, 0));
      c.fillStyle = fill;
      c.shadowColor = css(color, alpha * 0.6);
      c.shadowBlur = blur;
      tongue(c, h * high, half * wide, bend * high, waves);
      c.fill();
      c.restore();
    }
  }
}

export function makeWitchTexture(scene: Phaser.Scene): void {
  if (scene.textures.exists(WITCH_LIGHT)) return;
  const texture = scene.textures.createCanvas(
    WITCH_LIGHT,
    TONGUE.width * 3 + EMBER * 2,
    TONGUE.height + POOL.height * 2,
  );
  if (!texture) return;
  const c = texture.context;
  const cell = (
    name: string,
    [x, y, w, h]: readonly [number, number, number, number],
    [ax, ay]: readonly [number, number],
    paint: () => void,
  ): void => {
    c.save();
    c.beginPath();
    c.rect(x, y, w, h);
    c.clip();
    c.translate(x + ax, y + ay);
    paint();
    c.restore();
    texture.add(name, 0, x, y, w, h);
  };
  TONGUES.forEach((name, i) =>
    cell(
      name,
      [i * TONGUE.width, 0, TONGUE.width, TONGUE.height],
      [TONGUE.width / 2, TONGUE.height - 8],
      () => paintTongue(c, i),
    ),
  );
  const ember = (name: string, row: number, heart: number, body: number): void =>
    cell(name, [TONGUE.width * 3, row * EMBER, EMBER, EMBER], [EMBER / 2, EMBER / 2], () =>
      glow(c, EMBER / 2 - 1, [
        [0, heart, 1],
        [0.3, heart, 0.95],
        [0.5, body, 0.5],
        [1, body, 0],
      ]),
    );
  ember("ember", 0, WITCH.heart, WITCH.body);
  ember("spark", 1, 0xfff0c8, LAMP_LIGHT);
  ember("dust", 2, 0xe8dcc4, 0xb8a888);
  const pool = (name: string, x: number, y: number, color: number, alpha: number): void =>
    cell(
      name,
      [x * POOL.width, TONGUE.height + y * POOL.height, POOL.width, POOL.height],
      [POOL.width / 2, POOL.height / 2],
      () => {
        c.scale(1, 0.5);
        glow(c, POOL.width / 2 - 1, [
          [0, color, alpha],
          [0.35, color, alpha * 0.55],
          [0.7, color, alpha * 0.15],
          [1, color, 0],
        ]);
      },
    );
  pool("pool", 0, 0, WITCH.light, 0.9);
  pool("warm", 1, 0, LAMP_LIGHT, 0.9);
  pool("shade", 0, 1, 0x0e0a14, 0.9);
  texture.refresh();
}
