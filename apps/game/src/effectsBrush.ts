/** Soft-edged strokes for the effects: triangles whose corners fade by themselves. */
import type Phaser from "phaser";
import { type Glass, ROSE } from "./roseWindow";
import { type Point, toScreen } from "./view";

type Graphics = Phaser.GameObjects.Graphics;

/** A place on the floor, or `z` screen pixels above it. */
export interface Spot {
  x: number;
  y: number;
  z?: number;
}

export function around({ x, y, z = 0 }: Spot, angle: number, radius: number, lift = 0): Point {
  const at = toScreen(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius);
  at.y -= z + lift;
  return at;
}

/** A triangle with an alpha for each corner. */
export function tri(
  g: Graphics,
  p: Point,
  q: Point,
  r: Point,
  color: number,
  a: number,
  b = a,
  c = a,
): void {
  g.fillGradientStyle(color, color, color, color, a, b, c, c);
  g.fillTriangle(p.x, p.y, q.x, q.y, r.x, r.y);
}

/** The surface between two lines of equally many points; the alphas are those of either line. */
export function strip(
  g: Graphics,
  one: readonly Point[],
  other: readonly Point[],
  color: number,
  alphaOne: number,
  alphaOther: number,
  /** Multiplies the alpha at the start; it grows to 1 at the end. */
  tail = 1,
): void {
  const last = one.length - 1;
  for (let i = 0; i < last; i++) {
    const [m, n] = [tail + ((1 - tail) * i) / last, tail + ((1 - tail) * (i + 1)) / last];
    const [a, b, c, d] = [one[i]!, one[i + 1]!, other[i]!, other[i + 1]!];
    tri(g, a, b, c, color, alphaOne * m, alphaOne * n, alphaOther * m);
    tri(g, b, d, c, color, alphaOne * n, alphaOther * n, alphaOther * m);
  }
}

export interface Arc {
  from: number;
  to: number;
  inner: number;
  outer: number;
  steps?: number;
}

/** A part of a ring, of the same width all along. */
export function band(
  g: Graphics,
  spot: Spot,
  { from, to, inner, outer, steps = 28 }: Arc,
  color: number,
  alphaInner: number,
  alphaOuter: number,
  tail = 1,
): void {
  const line = (radius: number): Point[] =>
    Array.from({ length: steps + 1 }, (_, i) =>
      around(spot, from + ((to - from) * i) / steps, radius),
    );
  strip(g, line(inner), line(outer), color, alphaInner, alphaOuter, tail);
}

/** A soft round patch; `edge` gives each of its corners a share of the radius. */
export function pool(
  g: Graphics,
  spot: Spot,
  radius: number,
  color: number,
  alpha: number,
  edge: (corner: number) => number = () => 1,
): void {
  const corners = 18;
  const middle = around(spot, 0, 0);
  const at = (i: number): Point =>
    around(spot, (i / corners) * Math.PI * 2, radius * edge(i % corners));
  for (let i = 0; i < corners; i++) tri(g, middle, at(i), at(i + 1), color, alpha, 0, 0);
}

/** The window's light; `g` should add to what is under it. `time` in seconds makes it flicker. */
export function castWindow(
  g: Graphics,
  spot: Spot,
  radius: number,
  glass: Glass,
  alpha: number,
  time = 0,
): void {
  ROSE.forEach((pane, i) => {
    const color = glass.tones[pane.tone];
    // Like candles behind the glass, each pane in its own time.
    const lit = alpha * (0.5 + 0.09 * Math.sin(time * 2.6 + i * 2.1));
    const middle = around(spot, pane.middle[0], pane.middle[1] * radius);
    const edge = pane.edge.map(([angle, far]) => around(spot, angle, far * radius));
    edge.forEach((corner, n) => {
      tri(g, middle, corner, edge[(n + 1) % edge.length]!, color, lit, lit * 0.6, lit * 0.6);
    });
    g.lineStyle(1.2, glass.lead, 0.4 * alpha);
    g.strokePoints(edge as Phaser.Math.Vector2[], true, true);
  });
  const whole = { from: 0, to: Math.PI * 2, steps: 40 };
  band(g, spot, { ...whole, inner: radius * 0.965, outer: radius }, glass.lead, alpha, alpha);
  band(
    g,
    spot,
    { ...whole, inner: radius * 0.915, outer: radius * 0.93 },
    glass.lead,
    0.6 * alpha,
    0.6 * alpha,
  );
}
