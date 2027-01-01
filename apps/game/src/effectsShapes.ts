/**
 * Paints the shapes and marks of the effect store: a bright core, a coloured edge and dark smoke
 * or soot. The looks that use them are in effectsLooks.ts.
 */
import { isCalm } from "./calm";
import type Phaser from "phaser";
import { around, band, castWindow, pool, strip, tri } from "./effectsBrush";
import { COLORS } from "./effectsColors";
import type { Mark, Shape } from "./effectsParticles";
import { DAWN_GLASS, FLASH_GLASS } from "./roseWindow";
import type { Point } from "./view";

type Graphics = Phaser.GameObjects.Graphics;

/** On the floor and over the figures; what shines is added to what is behind it. */
export interface Layers {
  floor: Graphics;
  floorLight: Graphics;
  air: Graphics;
  airLight: Graphics;
}

const TURN = Math.PI * 2;
/** Seconds a crack in the floor glows, and between two shapes of a fork of light. */
const HOT = 0.7;
const FLICKER = 0.05;
/** Forged steel, and the glow of its edge. */
const PLAIN_BLADE = { main: COLORS.silver, spark: COLORS.spark, deep: COLORS.steelDark };

/** Between 0 and 1, always the same for the same numbers. */
function rough(seed: number, n: number): number {
  const value = Math.sin(seed * 12.9 + n * 78.2) * 43758.5453;
  return value - Math.floor(value);
}

function line(g: Graphics, points: readonly Point[], width: number, color: number, alpha: number) {
  g.lineStyle(width, color, alpha);
  g.strokePoints(points as Phaser.Math.Vector2[], false);
}

export function paintShape(layers: Layers, s: Shape): void {
  const done = s.age / s.life;
  PAINT[s.kind](layers, s, done, s.alpha * (1 - done * done));
}

const whole = { from: 0, to: TURN, steps: 36 };

const PAINT: Record<Shape["kind"], (l: Layers, s: Shape, done: number, fade: number) => void> = {
  /**
   * A heavy steel blade's way through the air, as wide at its end as at its start: from the
   * hero's right to the left, once the pull-back is over.
   */
  slash({ air, airLight }, s, done, fade) {
    const run = Math.min(Math.max((done - 0.15) / 0.45, 0), 1);
    if (run === 0) return;
    // The metal and its light are the weapon's; the outline stays the player's.
    const { main: steel, spark, deep } = s.weapon ?? PLAIN_BLADE;
    const ember = s.weapon ? steel : COLORS.ember;
    const from = s.angle + s.half;
    const to = from - 2 * s.half * run;
    const r = s.radius;
    const width = Math.min(r * 0.52, 32);
    const all = s.half > 2;
    const steps = all ? 40 : 20;
    const tail = all ? 0.45 : 0.8;
    const arc = (inner: number, outer: number) => ({ from, to, inner, outer, steps });
    const [back, ridge] = [r - width, r - width * 0.45];
    band(air, s, arc(back - 6, r + 4), COLORS.smoke, 0, 0.8 * fade, tail);
    band(air, s, arc(back, ridge), deep, 0, 0.85 * fade, tail);
    band(air, s, arc(ridge, r - 3), deep, 0.85 * fade, 0.9 * fade, tail);
    band(air, s, arc(ridge, r - 3), steel, 0.1 * fade, 0.95 * fade, tail);
    // Lines that the edge draws in the air, like the grain of forged steel.
    for (const [far, alpha] of [
      [0.22, 0.6],
      [0.42, 0.75],
      [0.6, 0.45],
      [0.78, 0.35],
    ] as const) {
      const at = r - width * far;
      band(air, s, arc(at - 1, at), steel, alpha * fade, alpha * fade, tail);
    }
    band(air, s, arc(r - 3, r + 0.5), s.color, fade, fade, 0.85);
    band(airLight, s, arc(r, r + 9), ember, 0.75 * fade, 0, 0.6);
    // The blade itself, white-hot at the head of it.
    const head = Math.min(0.35, 2 * s.half * run);
    const blade = { from: to + head, to, inner: r - width, outer: r + 2, steps: 6 };
    band(airLight, s, blade, spark, 0.35 * fade, 0.95 * fade, 0);
  },

  /** A shield, point first, that is pushed outwards: a low wall of force over a bright outline. */
  shield({ floor, air, airLight }, s, done, fade) {
    const size = s.radius * (0.3 + 0.7 * Math.sqrt(done));
    const [cos, sin] = [Math.cos(s.angle), Math.sin(s.angle)];
    const half = 14;
    const rim = (share: number, lift: number): Point[] =>
      Array.from({ length: half * 2 + 1 }, (_, i) => {
        const t = 1 - Math.abs(i / half - 1);
        // Straight sides that bend to meet in a point.
        const bend = Math.cos((Math.max(0, t - 0.3) / 0.7) * (Math.PI / 2));
        const far = size * share * (-0.12 + 1.12 * t);
        const side = Math.sign(i - half) * size * share * 0.72 * bend;
        const x = s.x + cos * far - sin * side;
        const y = s.y + sin * far + cos * side;
        return around({ x, y }, 0, 0, lift);
      });
    const ground = rim(1, 0);
    strip(floor, rim(0.55, 0), ground, COLORS.smoke, 0, 0.6 * fade);
    strip(floor, rim(0.86, 0), ground, s.color, 0, 0.75 * fade);
    strip(air, ground, rim(1.02, 30), s.color, 0.7 * fade, 0);
    strip(airLight, ground, rim(1, 7), COLORS.candle, 0.9 * fade, 0.1 * fade);
    // The top edge, and the bars across it.
    const at = (far: number, side: number): Point =>
      around(
        { x: s.x + (cos * far - sin * side) * size, y: s.y + (sin * far + cos * side) * size },
        0,
        0,
      );
    for (const [a, b, width] of [
      [at(-0.12, -0.72), at(-0.12, 0.72), 3],
      [at(-0.12, 0), at(1, 0), 4],
      [at(0.25, -0.71), at(0.25, 0.71), 4],
    ] as const) {
      line(floor, [a, b], width + 3, COLORS.smoke, 0.5 * fade);
      line(floor, [a, b], width, s.color, 0.7 * fade);
    }
  },

  /** Broken rings of struck brass that turn a little as they widen. */
  brass({ floor, floorLight }, s, done, fade) {
    const r = s.radius * (0.2 + 0.8 * Math.sqrt(done));
    const pieces = 9;
    const wide = Math.max(1.5, 4 * (1 - done));
    for (let i = 0; i < pieces; i++) {
      const start = ((i + rough(s.radius, i) * 0.25) / pieces) * TURN + done * 0.5;
      const piece = TURN / pieces;
      for (const [from, to] of [
        [0, 0.62],
        [0.7, 0.8],
      ] as const) {
        const arc = { from: start + piece * from, to: start + piece * to, steps: 5 };
        band(floor, s, { ...arc, inner: r - wide, outer: r }, s.color, 0.55 * fade, fade);
        band(floorLight, s, { ...arc, inner: r - wide * 4, outer: r }, s.color, 0, 0.35 * fade);
      }
    }
  },

  /** Light that stands up from a ring on the floor. */
  rays({ airLight }, s, done, fade) {
    const rays = 14;
    const grown = Math.min(done * 4, 1);
    for (let i = 0; i < rays; i++) {
      const angle = (i / rays) * TURN + 0.1;
      const foot = around(s, angle, s.radius * (0.85 + 0.3 * rough(3, i)));
      const tall = (45 + 65 * rough(7, i)) * grown;
      const tip = { x: foot.x, y: foot.y - tall };
      const [left, right] = [
        { x: foot.x - 4, y: foot.y },
        { x: foot.x + 4, y: foot.y },
      ];
      tri(airLight, left, { x: foot.x, y: foot.y }, tip, s.color, 0, 0.8 * fade, 0);
      tri(airLight, right, { x: foot.x, y: foot.y }, tip, s.color, 0, 0.8 * fade, 0);
    }
  },

  /** Forks of light from a white core down to the floor. */
  fork({ airLight }, s, done, fade) {
    const step = isCalm() ? 0 : Math.floor(s.age / FLICKER);
    const arms = 9;
    const start = around(s, 0, 0);
    const reach = Math.min(0.4 + done * 3, 1);
    for (let arm = 0; arm < arms; arm++) {
      const angle = ((arm + 0.6 * rough(arm, 1)) / arms) * TURN;
      const far = s.radius * reach * (0.7 + 0.3 * rough(arm, step));
      const end = around({ x: s.x, y: s.y }, angle, far);
      const path = Array.from({ length: 7 }, (_, i) => {
        const share = i / 6;
        const off = i === 0 || i === 6 ? 0 : 20;
        return {
          x: start.x + (end.x - start.x) * share + (rough(arm * 9 + i, step) - 0.5) * off,
          y: start.y + (end.y - start.y) * share + (rough(arm * 7 + i, step + 5) - 0.5) * off,
        };
      });
      line(airLight, path, 7, s.weapon?.deep ?? 0x3a6cff, 0.3 * fade);
      line(airLight, path, 3, s.color, 0.8 * fade);
      line(airLight, path, 1.2, COLORS.white, fade);
    }
  },

  /** The window's light, burnt into the eye: it fades. */
  window({ floorLight }, s, _done, fade) {
    const glass = s.color === COLORS.gold ? DAWN_GLASS : FLASH_GLASS;
    castWindow(floorLight, s, s.radius, glass, fade);
  },

  /** Ropes that are pulled taut around a net; the net itself is a missile (missiles.ts). */
  snap({ floor }, s, done, fade) {
    const slack = 1 - Math.min(done / 0.4, 1);
    for (let i = 0; i < 10; i++) {
      const angle = (i / 10) * TURN;
      const r = s.radius * (1 + 0.5 * slack);
      const ends = [around(s, angle, r), around(s, angle, r + 10 + 24 * slack, 10)];
      line(floor, ends, 4.5, COLORS.smoke, 0.6 * fade);
      line(floor, ends, 2, s.color, fade);
    }
  },

  /** Ink that is drawn in from all sides. */
  swirl({ floor, floorLight }, s, done, fade) {
    pool(floor, s, s.radius * (1.1 - 0.5 * done), COLORS.ink, 0.85 * fade);
    for (let arm = 0; arm < 3; arm++) {
      const line = (wide: number): Point[] =>
        Array.from({ length: 19 }, (_, i) => {
          const share = i / 18;
          const r = s.radius * (1 - 0.7 * done) * (1 - 0.55 * share);
          const angle = (arm / 3) * TURN + share * 2.4 + done * 2.6;
          return around(s, angle, r + wide * (1 - share), share * 22);
        });
      strip(floorLight, line(-3), line(2), s.color, 0, 0.75 * fade);
    }
  },

  /** Three nicks, one behind the other. */
  claw({ air }, s, done, fade) {
    const from = s.angle - s.half;
    const to = from + 2 * s.half * Math.min(done * 2, 1);
    for (const r of [s.radius, s.radius - 9, s.radius - 18]) {
      const arc = { from, to, steps: 10, outer: r };
      band(air, s, { ...arc, inner: r - 6 }, COLORS.smoke, 0, 0.6 * fade, 0);
      band(air, s, { ...arc, inner: r - 3 }, s.color, 0.3 * fade, 0.9 * fade, 0);
    }
  },

  wave({ floor, floorLight }, s, done, fade) {
    const r = s.radius * (0.25 + 0.75 * Math.sqrt(done));
    band(floor, s, { ...whole, inner: r * 0.6, outer: r }, COLORS.smoke, 0, 0.5 * fade);
    band(floorLight, s, { ...whole, inner: r - 12, outer: r }, s.color, 0, 0.8 * fade);
    band(floor, s, { ...whole, inner: r - 1.5, outer: r }, s.color, fade, fade);
  },

  /** Two thin curved cuts that cross, one after the other. */
  cuts({ air, airLight }, s, done, fade) {
    const { main, spark, deep } = s.weapon ?? PLAIN_BLADE;
    for (const side of [1, -1] as const) {
      const run = Math.min(Math.max((done - (side > 0 ? 0 : 0.28)) / 0.3, 0), 1);
      if (run === 0) continue;
      const half = s.half;
      const line = (off: number): Point[] =>
        Array.from({ length: 13 }, (_, i) => {
          const t = (i / 12) * run;
          const angle = s.angle + side * half * (1 - 2 * t);
          // From high on one side to low on the other.
          const r = s.radius * (0.62 + 0.38 * Math.sin(Math.PI * t));
          const thick = off * Math.sin(Math.PI * (i / 12));
          return around(s, angle, r + thick, s.z + 22 - 40 * t);
        });
      strip(air, line(-9), line(5), COLORS.smoke, 0, 0.6 * fade);
      strip(air, line(-6), line(2), deep, 0.2 * fade, 0.9 * fade);
      strip(air, line(-3), line(2), main, 0.3 * fade, fade);
      strip(airLight, line(0), line(4), spark, 0.9 * fade, 0.2 * fade);
    }
  },

  /** A thin line of light from the staff to where a wall stops it. */
  ray({ air, airLight, floorLight }, s, done, fade) {
    if (!s.to) return;
    const reach = Math.min(0.3 + done * 6, 1);
    const end = { x: s.x + (s.to.x - s.x) * reach, y: s.y + (s.to.y - s.y) * reach };
    const [from, to] = [around(s, s.angle, 14, s.z), around(end, 0, 0, s.z)];
    const thin = 1 - done * 0.7;
    line(air, [from, to], 16 * thin, COLORS.smoke, 0.35 * fade);
    line(airLight, [from, to], 22 * thin, COLORS.violet, 0.3 * fade);
    line(airLight, [from, to], 10 * thin, s.color, 0.7 * fade);
    line(airLight, [from, to], 3.5 * thin, COLORS.white, fade);
    // What it lights up on the floor: as wide as it hits.
    const [cos, sin] = [Math.cos(s.angle), Math.sin(s.angle)];
    const rim = (side: number): Point[] =>
      [s, end].map(({ x, y }) => around({ x: x - sin * side, y: y + cos * side }, 0, 0));
    strip(floorLight, rim(-s.radius), rim(0), COLORS.violet, 0, 0.35 * fade);
    strip(floorLight, rim(s.radius), rim(0), COLORS.violet, 0, 0.35 * fade);
  },

  /**
   * Light that stands on a circle of the floor. It swells and is never white, because it covers much of
   * the view: nothing that big may be there at full brightness from one frame to the next. With less
   * motion only the circle is lit, and it stays as it is until it fades.
   */
  column({ floorLight, airLight }, s, done, fade) {
    const swell = Math.min(done * 4, 1);
    pool(floorLight, s, s.radius, COLORS.violet, 0.3 * swell * fade);
    band(floorLight, s, { ...whole, inner: s.radius - 9, outer: s.radius }, s.color, 0, 0.7 * fade);
    if (isCalm()) return;
    const tall = 110 + s.radius * 0.9;
    const narrow = 1 - 0.35 * done;
    const rim = (share: number, lift: number): Point[] =>
      Array.from({ length: 37 }, (_, i) =>
        around(s, (i / 36) * TURN, s.radius * narrow * share, lift),
      );
    strip(airLight, rim(1, 0), rim(0.94, tall), COLORS.violet, 0.2 * swell * fade, 0);
    strip(airLight, rim(0.6, 0), rim(0.56, tall), s.color, 0.1 * swell * fade, 0);
  },

  ring({ floor }, s, done, fade) {
    const r = s.radius * (0.25 + 0.75 * Math.sqrt(done));
    band(floor, s, { ...whole, inner: r - 7, outer: r }, s.color, 0, 0.75 * fade);
  },
};

/** Cracks, burnt spots and stains: there at once, gone slowly. */
export function paintMark({ floor, floorLight }: Layers, mark: Mark): void {
  const { radius, color, seed } = mark;
  const alpha = mark.alpha * Math.min(1, (1 - mark.age / mark.life) * 2);
  const random = (n: number): number => rough(seed, n);
  if (mark.kind === "scorch" || mark.kind === "splat") {
    const edge = (i: number): number => 0.75 + 0.25 * random(i);
    pool(floor, mark, radius * 1.2, color, alpha, edge);
    if (mark.kind === "splat") pool(floor, mark, radius * 0.8, color, alpha, edge);
    return;
  }
  // Both glow at first, or nobody would see them on a dark floor.
  const heat = (1 - mark.age / HOT) * mark.alpha;
  const branch = mark.kind === "branch";
  const big = radius > 50;
  const arms = big ? 11 : branch ? 6 : 7;
  for (let arm = 0; arm < arms; arm++) {
    const angle = ((arm + random(arm)) / arms) * TURN;
    const far = radius * (0.55 + 0.45 * random(arm + 20));
    const path = [0.12, 0.4, 0.7, 1].map((share, i) =>
      around(mark, angle + (random(arm * 5 + i) - 0.5) * 0.5, far * share),
    );
    line(floor, path.slice(0, 3), big ? 4 : 2.5, color, alpha);
    line(floor, path.slice(2), 1.5, color, alpha);
    const glow = branch ? COLORS.light : COLORS.ember;
    if (heat > 0) line(floorLight, path, branch ? 2 : 1.5, glow, heat);
    if (!branch) continue;
    // Lightning splits on its way.
    const side = random(arm + 40) < 0.5 ? -0.45 : 0.45;
    const twig = [path[1]!, around(mark, angle + side, far * 0.85)];
    line(floor, twig, 1.5, color, alpha);
    if (heat > 0) line(floorLight, twig, 1.2, glow, heat);
  }
}
