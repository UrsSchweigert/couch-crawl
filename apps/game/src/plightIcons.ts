/**
 * The small pictures, as shapes: one source for the room (Phaser) and for the card (SVG). Each
 * has an outline of its own, so they can be told apart without their colours. Units: -10 to 10, y
 * down.
 */
import type { Plight } from "./plight";

export interface Shape {
  color: number;
  points: readonly (readonly [number, number])[];
}

const round = (x: number, y: number, rx: number, ry = rx, n = 20): [number, number][] =>
  Array.from({ length: n }, (_, i) => {
    const angle = (i / n) * Math.PI * 2;
    return [x + Math.cos(angle) * rx, y + Math.sin(angle) * ry];
  });
/** A star with many short points. */
const spiky = (radius: number, inner: number, spikes: number): [number, number][] =>
  Array.from({ length: spikes * 2 }, (_, i) => {
    const angle = (i / (spikes * 2)) * Math.PI * 2;
    const r = i % 2 ? inner : radius;
    return [Math.cos(angle) * r, Math.sin(angle) * r];
  });

export const BURR: readonly Shape[] = [
  { color: 0x2a160a, points: spiky(10, 6, 11) },
  { color: 0x9a6230, points: spiky(8.4, 5, 11) },
  { color: 0xd79a55, points: round(-1.4, -1.6, 2.6) },
];
/** A lantern with a handle, dark glass, and a stroke through it. */
export const DEAD_LAMP: readonly Shape[] = [
  { color: 0xe0b45e, points: round(0, -7, 3.6) },
  { color: 0x15121c, points: round(0, -7, 2) },
  {
    color: 0xe0b45e,
    points: [
      [-3, -5],
      [3, -5],
      [6.6, -1.6],
      [-6.6, -1.6],
    ],
  },
  {
    color: 0xe0b45e,
    points: [
      [-5.4, -1.6],
      [5.4, -1.6],
      [6.4, 9.4],
      [-6.4, 9.4],
    ],
  },
  {
    color: 0x2c2940,
    points: [
      [-3.8, -0.2],
      [3.8, -0.2],
      [4.6, 6.8],
      [-4.6, 6.8],
    ],
  },
  {
    color: 0x15121c,
    points: [
      [-9.6, 7],
      [7, -8.4],
      [9.6, -6],
      [-7, 9.6],
    ],
  },
  {
    color: 0xf4f0ff,
    points: [
      [-8.6, 7.2],
      [7.2, -7.2],
      [8.6, -5.8],
      [-7.2, 8.6],
    ],
  },
];
export const BELL: readonly Shape[] = [
  { color: 0x5a3c08, points: round(0, 7.4, 2.6) },
  {
    color: 0x5a3c08,
    points: [
      [-2, -10],
      [2, -10],
      [5.6, -6.4],
      [6.6, 1],
      [9.8, 6.6],
      [-9.8, 6.6],
      [-6.6, 1],
      [-5.6, -6.4],
    ],
  },
  {
    color: 0xf0c040,
    points: [
      [-1.6, -8.6],
      [1.6, -8.6],
      [4.4, -5.8],
      [5.4, 1.2],
      [7.8, 5.4],
      [-7.8, 5.4],
      [-5.4, 1.2],
      [-4.4, -5.8],
    ],
  },
  {
    color: 0xfff0b0,
    points: [
      [-2.8, -5.6],
      [-1.2, -5.6],
      [-2.2, 2.4],
      [-4.2, 2.4],
    ],
  },
];
/** A boot that sticks. */
export const STUCK_BOOT: readonly Shape[] = [
  { color: 0x4f7a3a, points: round(0.5, 7.2, 9.4, 2.8) },
  {
    color: 0x3a2414,
    points: [
      [-5.4, -9],
      [1.8, -9],
      [1.8, -0.6],
      [8.4, 2.4],
      [8.4, 7],
      [-5.4, 7],
    ],
  },
  {
    color: 0xb98452,
    points: [
      [-4, -7.6],
      [0.4, -7.6],
      [0.4, 0.4],
      [6.8, 3.4],
      [6.8, 5.4],
      [-4, 5.4],
    ],
  },
];

/** One bubble: a dark rim, green, and a gleam. */
const bubble = (x: number, y: number, r: number): Shape[] => [
  { color: 0x123008, points: round(x, y, r) },
  { color: 0x74c22c, points: round(x, y, r * 0.78) },
  { color: 0xe6ffb0, points: round(x - r * 0.3, y - r * 0.32, r * 0.24) },
];
export const BUBBLES: readonly Shape[] = [
  ...bubble(-3, 3.4, 6.4),
  ...bubble(5.6, -1.6, 4.2),
  ...bubble(-1.6, -7, 3),
];
/** A band that winds outwards one and three quarter times and thins out at both ends. */
const spiral = (width: number): [number, number][] => {
  const side = (sign: number): [number, number][] =>
    Array.from({ length: 36 }, (_, i) => {
      const t = i / 35;
      const angle = t * Math.PI * 3.5;
      const r = 1.2 + 7.2 * t + sign * width * Math.sin(Math.PI * (0.1 + 0.85 * t));
      return [Math.cos(angle) * r, Math.sin(angle) * r];
    });
  return [...side(1), ...side(-1).reverse()];
};
export const SWIRL: readonly Shape[] = [
  { color: 0x2a1040, points: spiral(1.9) },
  { color: 0xf0a8ff, points: spiral(1.05) },
];

export const PLIGHT_ICONS: Record<Plight, readonly Shape[]> = {
  bell: BELL,
  burrs: BURR,
  snuffed: DEAD_LAMP,
  poisoned: BUBBLES,
  confused: SWIRL,
  slowed: STUCK_BOOT,
};

const hex = (color: number): string => `#${color.toString(16).padStart(6, "0")}`;

/** For the page: only numbers of this file go into it. */
export const iconSvg = (plight: Plight): string =>
  `<svg viewBox="-11 -11 22 22" aria-hidden="true">${PLIGHT_ICONS[plight]
    .map(
      ({ color, points }) =>
        `<polygon fill="${hex(color)}" points="${points.map((p) => p.map((v) => v.toFixed(2)).join()).join(" ")}"/>`,
    )
    .join("")}</svg>`;
