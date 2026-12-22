/** The six marks of the sealed doors as plain shapes, about 2 by 2 around the middle. No Phaser. */
import type { Point } from "./view";

type Shape = readonly Point[];
const at = (x: number, y: number): Point => ({ x, y });

/** Points on an arc; angles in turns, clockwise from the right. */
const arc = (x: number, y: number, rx: number, ry: number, from: number, to: number): Point[] =>
  Array.from({ length: 17 }, (_, i) => {
    const angle = (from + ((to - from) * i) / 16) * Math.PI * 2;
    return at(x + Math.cos(angle) * rx, y + Math.sin(angle) * ry);
  });

/** By the number of the mark: what is filled, and what is cut out of that again. */
export const MARK_SHAPES: readonly { fill: readonly Shape[]; cut: readonly Shape[] }[] = [
  // Moon.
  { fill: [arc(0, 0, 0.95, 0.95, 0, 1)], cut: [arc(0.45, -0.15, 0.78, 0.78, 0, 1)] },
  // Leaf, with a rib.
  {
    fill: [
      [...arc(0.62, 0, 1.15, 1.15, 0.36, 0.64), ...arc(-0.62, 0, 1.15, 1.15, 0.86, 1.14)],
      [at(-0.07, 0.6), at(0.07, 0.6), at(0.07, 1), at(-0.07, 1)],
    ],
    cut: [[at(-0.05, -0.55), at(0.05, -0.55), at(0.05, 0.6), at(-0.05, 0.6)]],
  },
  // Star.
  {
    fill: [
      Array.from({ length: 10 }, (_, i) => {
        const angle = (i / 10 - 0.25) * Math.PI * 2;
        const r = i % 2 ? 0.42 : 1;
        return at(Math.cos(angle) * r, Math.sin(angle) * r);
      }),
    ],
    cut: [],
  },
  // Fish.
  {
    fill: [arc(-0.2, 0, 0.75, 0.48, 0, 1), [at(0.35, 0), at(0.98, -0.5), at(0.98, 0.5)]],
    cut: [arc(-0.58, -0.1, 0.1, 0.1, 0, 1)],
  },
  // Bell.
  {
    fill: [
      [
        ...arc(0, -0.25, 0.52, 0.62, 0.5, 1),
        at(0.6, 0.35),
        at(0.9, 0.58),
        at(-0.9, 0.58),
        at(-0.6, 0.35),
      ],
      arc(0, 0.72, 0.22, 0.2, 0, 1),
    ],
    cut: [],
  },
  // Snail.
  {
    fill: [
      arc(0.15, -0.12, 0.62, 0.62, 0, 1),
      [
        at(-0.95, 0.62),
        at(-0.95, -0.1),
        at(-0.68, -0.1),
        at(-0.62, 0.35),
        at(0.6, 0.35),
        at(1, 0.62),
      ],
      [at(-0.95, -0.05), at(-1.0, -0.5), at(-0.88, -0.5), at(-0.82, -0.05)],
    ],
    cut: [arc(0.15, -0.12, 0.36, 0.36, 0, 1)],
  },
];
