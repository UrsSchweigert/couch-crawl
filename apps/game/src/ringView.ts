/** Draws the rings that fill, and the column of light, as soft light (ringLooks.ts). */
import Phaser from "phaser";
import { Pool } from "./imagePool";
import {
  COLUMN_SPARKS,
  RING_COLORS,
  RING_SPARKS,
  columnAt,
  columnSparks,
  dabs,
  ringSeen,
  ringSparks,
  type Band,
  type RingColor,
} from "./ringLooks";
import {
  LINE_RADIUS,
  RING_FRAMES,
  RING_LIGHT,
  makeRingTexture,
  type RingFrame,
} from "./ringTexture";
import { VIEW_SCALE, type Point } from "./view";

const { shade: SHADE, spark: WHITE } = RING_COLORS;
/** Of an empty part at the stairs: a thin line, of few pieces. */
const EMPTY = { wide: 0.55, long: 3 };
/** Of the column, in screen pixels. */
const COLUMN = { wide: 190, tall: 480, pool: 330 };

/** Half the width on the screen of a circle on the floor, `radius` in world units. */
export const ringWidth = (radius: number): number => radius * Math.SQRT2 * VIEW_SCALE;

export interface Ring {
  /** Its middle on the screen, and half its width there. */
  at: Point;
  radius: number;
  color: RingColor;
  /** How far it is, 0 to 1. */
  full: number;
  /** How clearly its whole way shows, 0 to 1. */
  way?: number;
  wide?: number;
  /** Seen from the front, as over a head, and not lying on the floor. */
  upright?: boolean;
}

export class RingView {
  private readonly calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  private readonly shade: Pool;
  private readonly light: Pool;
  /** Of the columns: as deep as what they fall on. */
  private readonly air: Pool;

  constructor(
    private readonly scene: Phaser.Scene,
    depth: number,
    private readonly lit: () => boolean,
    /** Without WebGL there is no tint: each colour gets a texture of its own. */
    private readonly possible: boolean,
  ) {
    makeRingTexture(scene);
    // Now, and not in the middle of a fight: one takes longer than a frame.
    if (!possible)
      for (const color of Object.values(RING_COLORS))
        makeRingTexture(scene, RING_LIGHT + color, color);
    const pool = (at: number, blend: Phaser.BlendModes): Pool =>
      new Pool(() => scene.add.image(0, 0, RING_LIGHT, "dab").setDepth(at).setBlendMode(blend));
    this.shade = pool(depth - 0.01, Phaser.BlendModes.NORMAL);
    this.light = pool(depth, Phaser.BlendModes.ADD);
    this.air = pool(depth, Phaser.BlendModes.ADD);
  }

  /** `t` in seconds. */
  ring({ at, radius, color, full, way = 0.5, wide = 1, upright = false }: Ring, t: number): void {
    if (!this.seen(at, radius)) return;
    const high = upright ? 1 : 0.5;
    const line = (radius / LINE_RADIUS) * RING_FRAMES.line[2];
    if (way > 0) {
      const dark = (0.35 + 0.4 * Math.min(full * 8, 1)) * Math.min(way * 1.6, 1);
      this.put(this.shade, "shade", at.x, at.y, line, line * high, SHADE, dark);
      this.put(
        this.light,
        "line",
        at.x,
        at.y,
        line,
        line * high,
        color,
        full > 0 ? way * 0.65 : way,
      );
    }
    if (full <= 0) return;
    this.band({ radius, from: 0, to: 1, full, wide }, at, high, color, 1, t);
    // The end of it: the place to look at, whatever the colour.
    if (full < 1) {
      const beat = this.calm.matches ? 0.5 : 0.5 + 0.5 * Math.sin(t * 7);
      const end = spot(at, radius, high, full);
      const size = (46 + 10 * beat) * wide;
      this.put(this.light, "mote", end.x, end.y, size * 1.5, size * 1.5 * high, color, 0.9);
      this.put(this.light, "mote", end.x, end.y, size * 0.7, size * 0.6, WHITE, 1);
    }
    if (this.calm.matches || upright) return;
    for (const spark of ringSparks(full, t, this.lit() ? RING_SPARKS : RING_SPARKS / 2)) {
      const { x, y } = spot(at, radius, high, spark.share);
      const { size, alpha } = spark;
      this.put(this.light, "mote", x, y - spark.up, size, size, color, alpha);
    }
  }

  /** In `needed` parts, of which `here` are full: people are counted, not time. */
  parts(
    { at, radius, color, way = 0.5 }: Omit<Ring, "full">,
    here: number,
    needed: number,
    t: number,
  ): void {
    if (!this.seen(at, radius)) return;
    const line = (radius / LINE_RADIUS) * RING_FRAMES.line[2];
    this.put(this.shade, "shade", at.x, at.y, line, line / 2, SHADE, 0.3 + way * 0.4);
    // As wide as the light runs over, however many parts there are.
    const gap = needed > 1 ? 34 / (Math.PI * 2 * radius) : 0;
    for (let part = 0; part < needed; part++) {
      const full = part < here;
      const [from, to] = [part / needed + gap / 2, (part + 1) / needed - gap / 2];
      const band = { radius, from, to, full: 1, ...(full ? { wide: 1.15 } : EMPTY) };
      this.band(band, at, 0.5, color, full ? 1 : way, t);
    }
  }

  /** `age` in milliseconds; `depth` of what is unlocked. Gives back how bright it is. */
  column({ x, y }: Point, radius: number, depth: number, color: RingColor, age: number): number {
    const look = columnAt(age, this.calm.matches);
    if (!look) return 0;
    const { alpha, down, wide, wave } = look;
    if (!this.seen({ x, y }, radius * 1.45, COLUMN.tall)) return alpha;
    this.put(this.light, "pool", x, y, COLUMN.pool, COLUMN.pool / 2, color, 0.75 * alpha * down);
    if (wave < 1) {
      const line = (radius / LINE_RADIUS) * RING_FRAMES.line[2] * (1 + 0.45 * wave);
      this.put(this.light, "line", x, y, line, line / 2, color, (1 - wave) ** 1.5);
    }
    // It ends a little in front of the middle, so that the thing stands in it.
    const top = y + 40 - COLUMN.tall;
    const tall = COLUMN.tall * down;
    const shaft = (width: number, tint: RingColor, strength: number): void =>
      void this.put(
        this.air,
        "column",
        x,
        top + tall / 2,
        width * wide,
        tall,
        tint,
        strength,
      ).setDepth(depth);
    shaft(COLUMN.wide, color, alpha);
    shaft(COLUMN.wide * 0.45, WHITE, alpha * 0.4);
    if (this.calm.matches) return alpha;
    for (const s of columnSparks(age, this.lit() ? COLUMN_SPARKS : COLUMN_SPARKS / 2)) {
      const [at, up] = [x + (s.x * COLUMN.wide * wide) / 3, y - s.up * COLUMN.tall];
      this.put(this.air, "mote", at, up, s.size, s.size, WHITE, s.alpha * alpha).setDepth(depth);
    }
    return alpha;
  }

  /** After the last one of a frame. */
  done(): void {
    this.shade.done();
    this.light.done();
    this.air.done();
  }

  private seen(at: Point, radius: number, up = 0): boolean {
    return ringSeen(this.scene.cameras.main.worldView, at, radius, up);
  }

  private band(
    band: Omit<Band, "fine">,
    at: Point,
    high: number,
    color: RingColor,
    alpha: number,
    t: number,
  ): void {
    const still = this.calm.matches ? 0 : t;
    const { long = 1 } = band;
    for (const dab of dabs({ ...band, fine: this.lit() }, still)) {
      const { x, y } = spot(at, band.radius, high, dab.share);
      // A long one lies along the ring, whose way is squeezed with the floor.
      const angle = dab.share * Math.PI * 2;
      const [dx, dy] = [Math.cos(angle), Math.sin(angle) * high];
      const far = long > 1 ? Math.hypot(dx, dy) : 1;
      this.put(
        this.light,
        "dab",
        x,
        y,
        dab.size * long * far,
        (dab.size * high) / far,
        color,
        dab.alpha * alpha,
      ).setRotation(long > 1 ? Math.atan2(dy, dx) : 0);
    }
  }

  private put(
    pool: Pool,
    frame: RingFrame,
    x: number,
    y: number,
    width: number,
    height: number,
    tint: RingColor,
    alpha: number,
  ): Phaser.GameObjects.Image {
    const key = this.possible ? RING_LIGHT : RING_LIGHT + tint;
    const [, , wide, tall] = RING_FRAMES[frame];
    return pool
      .next()
      .setTexture(key, frame)
      .setPosition(x, y)
      .setRotation(0)
      .setScale(width / wide, height / tall)
      .setTint(tint)
      .setAlpha(Math.min(alpha, 1));
  }
}

/** On the ring: from the top, clockwise. */
function spot({ x, y }: Point, radius: number, high: number, share: number): Point {
  const angle = share * Math.PI * 2;
  return { x: x + Math.sin(angle) * radius, y: y - Math.cos(angle) * radius * high };
}
