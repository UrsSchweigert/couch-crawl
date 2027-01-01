/**
 * The particles (beads, chips, sparks, glows), the short-lived shapes (slashes, rings, claw marks)
 * and the marks on the floor, in fixed pools. What an effect is made of is in effectsLooks.ts. No Phaser, so it is tested in Node.
 * None of it may use the red of the warnings (enemyView.ts).
 */
import { EnemyType } from "@couch-crawl/sim";
import { COLORS, FIEND_COLORS } from "./effectsColors";
import type { Effect } from "./effectsEvents";
import { look } from "./effectsLooks";
import { GRAND, type WeaponColors } from "./weaponColors";

export { COLORS, FIEND_COLORS } from "./effectsColors";

export const MAX_PARTICLES = 640;
/** How much bigger, more and faster than life: the fighting should feel mighty. */
const SIZE = 1.7;
const AMOUNT = 1.1;
const PUSH = 1.4;
export const MAX_SHAPES = 40;
export const MAX_MARKS = 14;
/** Above this many alive, only the own hero's effects still come with all their particles. */
const BUSY = MAX_PARTICLES * 0.45;

export const SPRITES = [
  "puff",
  "bead",
  "chip",
  "shard",
  "hook",
  "feather",
  "cloth",
  "glow",
  "mote",
  "streak",
  "beam",
] as const;
export type SpriteName = (typeof SPRITES)[number];

/** Added to what is behind them, so that they shine. */
export const SHINING: ReadonlySet<SpriteName> = new Set(["glow", "mote", "streak", "beam"]);

/** Sparks of these colours cool to rust as they fall; lightning does not. */
const WARM: ReadonlySet<number> = new Set([
  COLORS.spark,
  COLORS.gold,
  COLORS.shout,
  COLORS.ember,
  GRAND.spark,
]);

export interface Particle {
  sprite: SpriteName;
  tint: number;
  /** The colour it has when it goes out. */
  cool: number;
  /** World position, and height above the floor in screen pixels. */
  x: number;
  y: number;
  z: number;
  /** World units per second, and screen pixels per second upwards. */
  vx: number;
  vy: number;
  vz: number;
  gravity: number;
  /** Below 0 it has yet to appear. */
  age: number;
  life: number;
  /** Width in screen pixels at birth and at death. */
  from: number;
  to: number;
  alpha: number;
  spin: number;
  important: boolean;
}

export type ShapeKind =
  | "slash"
  | "shield"
  | "brass"
  | "rays"
  | "fork"
  | "window"
  | "snap"
  | "swirl"
  | "claw"
  | "wave"
  | "ring"
  | "cuts"
  | "ray"
  | "column";

export interface Shape {
  kind: ShapeKind;
  x: number;
  y: number;
  angle: number;
  /** Half the arc, in radians; pi for a full circle. */
  half: number;
  radius: number;
  /** Height above the floor in screen pixels; 0 lies on the floor under the warnings. */
  z: number;
  color: number;
  /** Of the weapon that draws it, unless it is a plain one. */
  weapon?: WeaponColors;
  alpha: number;
  age: number;
  life: number;
  /** Where a ray ends. */
  to?: { x: number; y: number };
}

/** Others' slashes and rings are faint so the own one reads (warrior.md). */
export const OTHERS_ALPHA = 0.35;

export type MarkKind = "cracks" | "branch" | "scorch" | "splat";

/** What a blow leaves on the floor for a while. */
export interface Mark {
  kind: MarkKind;
  x: number;
  y: number;
  radius: number;
  color: number;
  alpha: number;
  age: number;
  life: number;
  /** Makes its outline its own. */
  seed: number;
  own: boolean;
}

export interface Burst {
  sprite: SpriteName;
  tint: number;
  /** The colour it ends in; the same without. */
  cool?: number;
  count: number;
  /** World units per second outward. */
  speed: number;
  /** Screen pixels per second upwards. */
  up: number;
  gravity: number;
  /** Seconds. */
  life: number;
  from: number;
  to: number;
  z?: number;
  /** Starting distance from the centre in world units. */
  ring?: number;
  /** Direction and half width of a cone; all round without. */
  angle?: number;
  half?: number;
  alpha?: number;
  /** Turns the way it flies away from outward: a quarter turn runs along the ring. */
  turn?: number;
  /** Seconds from the first to the last, which start one after the other. */
  over?: number;
}

export class EffectStore {
  /** The first `count` entries are alive. */
  readonly particles: Particle[] = [];
  count = 0;
  shapes: Shape[] = [];
  marks: Mark[] = [];
  /** 1, or less on a slow machine: the share of particles that is made. */
  detail = 1;
  /** Of the run, for the colours of its fiends. */
  place = 0;
  private seed = 1;

  private random(): number {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    return this.seed / 0x100000000;
  }

  private take(important: boolean): Particle | undefined {
    if (this.count < MAX_PARTICLES) {
      return (this.particles[this.count++] ??= {} as Particle);
    }
    if (!important) return undefined;
    return this.particles.find((p) => !p.important);
  }

  /** Below 1 for others' effects, on a slow machine and when there is much going on already. */
  private share(effect: Effect): number {
    const crowd = !effect.own && this.count > BUSY ? 0.5 : 1;
    return this.detail * crowd * (effect.slot >= 0 && !effect.own ? 0.5 : 1);
  }

  burst(effect: Effect, b: Burst): void {
    const share = this.share(effect);
    const count = Math.max(1, Math.round(b.count * AMOUNT * share));
    for (let i = 0; i < count; i++) {
      const p = this.take(effect.own);
      if (!p) return;
      const spread = b.half ?? Math.PI;
      const angle = (b.angle ?? 0) + spread * ((2 * (i + this.random())) / count - 1);
      const speed = b.speed * PUSH * (0.6 + 0.4 * this.random());
      const at = b.ring ?? 0;
      p.sprite = b.sprite;
      p.tint = b.tint;
      p.cool = b.cool ?? b.tint;
      p.x = effect.x + Math.cos(angle) * at;
      p.y = effect.y + Math.sin(angle) * at;
      p.z = b.z ?? 0;
      const way = angle + (b.turn ?? 0);
      p.vx = Math.cos(way) * speed;
      p.vy = Math.sin(way) * speed;
      p.vz = b.up * 1.2 * (0.6 + 0.4 * this.random());
      p.gravity = b.gravity;
      p.age = b.over ? (-b.over * i) / count : 0;
      p.life = b.life * (0.75 + 0.25 * this.random());
      p.from = b.from * SIZE;
      p.to = b.to * SIZE;
      p.alpha = (b.alpha ?? 1) * (effect.slot >= 0 && !effect.own ? 0.6 : 1);
      p.spin = (this.random() - 0.5) * 8;
      p.important = effect.own;
    }
  }

  /** The same effect at some place within `radius` of its own. */
  within(e: Effect, radius: number): Effect {
    const [angle, far] = [this.random() * Math.PI * 2, Math.sqrt(this.random()) * radius];
    return { ...e, x: e.x + Math.cos(angle) * far, y: e.y + Math.sin(angle) * far };
  }

  /** One soft light that is there at once and gone in a moment. `size` in screen pixels. */
  flash(e: Effect, tint: number, size: number, z = 30, life = 0.14): void {
    // A big one has a white core in its colour.
    if (size > 100 && tint !== COLORS.white) this.flash(e, COLORS.white, size * 0.3, z, life * 0.7);
    const p = this.take(e.own);
    if (!p) return;
    const alpha = e.slot >= 0 && !e.own ? 0.35 : 0.8;
    const still = { vx: 0, vy: 0, vz: 0, gravity: 0, age: 0, spin: 0, important: e.own };
    const { x, y } = e;
    Object.assign(p, { sprite: "glow", tint, cool: tint, x, y, z, life, alpha, ...still });
    p.from = size;
    p.to = size * 0.6;
  }

  /** A mote left behind by something thrown. `size` in screen pixels. */
  trail(x: number, y: number, z: number, tint: number, size: number): void {
    const p = this.count < BUSY ? this.take(false) : undefined;
    if (!p) return;
    const still = { vx: 0, vy: 0, vz: -10, gravity: 0, age: 0, spin: 0, important: false };
    const light = { sprite: "glow", tint, cool: tint, life: 0.35, alpha: 0.8 };
    Object.assign(p, { ...light, x, y, z, ...still });
    p.from = size;
    p.to = size * 0.3;
  }

  /** Bright lines that shoot away from a blow and fall: all round, or in a cone along `angle`. */
  sparks(e: Effect, tint: number, count: number, more: Partial<Burst> = {}): void {
    this.burst(e, {
      sprite: "streak",
      tint,
      cool: WARM.has(tint) ? COLORS.rust : tint,
      count,
      speed: 170,
      up: 130,
      gravity: 520,
      life: 0.32,
      from: 22,
      to: 8,
      z: 28,
      ...more,
    });
  }

  mark(e: Effect, kind: MarkKind, radius: number, color: number, life = 2.4, alpha = 0.8): void {
    if (this.marks.length >= MAX_MARKS) {
      const old = this.marks.findIndex((m) => !m.own);
      if (old < 0 && !e.own) return;
      this.marks.splice(Math.max(old, 0), 1);
    }
    const { x, y, own } = e;
    const faint = e.slot >= 0 && !own ? 0.5 : 1;
    const seed = this.random() * 100;
    this.marks.push({ kind, x, y, radius, color, alpha: alpha * faint, age: 0, life, seed, own });
  }

  /** Motes from one place to another, the last ones leaving `over` seconds after the first. */
  stream(e: Effect, sprite: SpriteName, tint: number, count: number): void {
    if (!e.to) return;
    const [dx, dy] = [e.to.x - e.x, e.to.y - e.y];
    const flight = 0.22;
    const n = Math.max(2, Math.round(count * this.share(e)));
    for (let i = 0; i < n; i++) {
      const p = this.take(e.own);
      if (!p) return;
      const [off, side] = [(this.random() - 0.5) * 14, (this.random() - 0.5) * 14];
      p.sprite = sprite;
      p.tint = tint;
      p.cool = tint;
      p.x = e.x + off;
      p.y = e.y + side;
      p.z = 40;
      p.vx = dx / flight;
      p.vy = dy / flight;
      // Up and down again to the height it left from.
      p.gravity = 700;
      p.vz = (700 * flight) / 2;
      p.age = (-0.14 * i) / n;
      p.life = flight;
      p.from = 26;
      p.to = 14;
      p.alpha = e.slot >= 0 && !e.own ? 0.5 : 1;
      p.spin = 6;
      p.important = e.own;
    }
  }

  shape(
    effect: Effect,
    kind: ShapeKind,
    radius: number,
    half: number,
    z: number,
    color: number,
    life: number,
    alpha = 1,
  ): void {
    if (this.shapes.length >= MAX_SHAPES) {
      if (!effect.own) return;
      this.shapes.shift();
    }
    const faint = effect.slot >= 0 && !effect.own ? OTHERS_ALPHA : 1;
    const { x, y, angle, weapon, to } = effect;
    this.shapes.push({
      kind,
      x,
      y,
      angle,
      half,
      radius,
      z,
      color,
      ...(weapon ? { weapon } : {}),
      ...(to ? { to } : {}),
      alpha: alpha * faint,
      age: 0,
      life,
    });
  }

  dust(e: Effect, count: number, speed: number, size: number, ring = 0): void {
    this.burst(e, {
      sprite: "puff",
      tint: COLORS.dust,
      count,
      speed,
      up: 16,
      gravity: 0,
      life: 0.6,
      from: size * 0.5,
      to: size,
      z: 4,
      ring,
      alpha: 0.7,
    });
  }

  /** Dark smoke that drifts up behind a flash. */
  smoke(e: Effect, count: number, size: number, z = 24): void {
    this.burst(e, {
      sprite: "puff",
      tint: COLORS.smoke,
      count,
      speed: 26,
      up: 34,
      gravity: 0,
      life: 0.7,
      from: size * 0.5,
      to: size,
      z,
      alpha: 0.75,
    });
  }

  /** Bits that fly up and fall: chips, hooks and crystals. */
  debris(e: Effect, sprite: SpriteName, tint: number, count: number, size: number, z = 24): void {
    this.burst(e, {
      sprite,
      tint,
      count,
      speed: 70,
      up: 170,
      gravity: 620,
      life: 0.45,
      from: size,
      to: size * 0.5,
      z,
    });
  }

  /** Little candle flames that float up. */
  motes(e: Effect, tint: number, count: number, ring: number, z = 14): void {
    this.burst(e, {
      sprite: "mote",
      tint,
      cool: WARM.has(tint) ? COLORS.rust : tint,
      count,
      speed: 5,
      up: 62,
      gravity: 0,
      life: 1,
      from: 9,
      to: 4,
      z,
      ring,
    });
  }

  /** Shafts of light, `tall` screen pixels high, that stand around it and rise. */
  beams(e: Effect, tint: number, count: number, ring: number, tall: number): void {
    this.burst(e, {
      sprite: "beam",
      tint,
      count,
      speed: 1,
      up: 22,
      gravity: 0,
      life: 0.7,
      from: (tall * 0.8) / SIZE,
      to: tall / SIZE,
      z: tall * 0.4,
      ring,
      alpha: 0.6,
    });
  }

  get fiends(): (typeof FIEND_COLORS)[number] {
    return FIEND_COLORS[this.place]!;
  }

  fiendTint(type: number): number {
    if (type === EnemyType.Puffcap) return this.fiends.lobber;
    return type === EnemyType.Boulderback ? this.fiends.big : this.fiends.small;
  }

  emit(e: Effect, color: number): void {
    look(this, e, color);
  }

  /** Moves everything on by `seconds` and drops what has run out. */
  update(seconds: number): void {
    for (let i = this.count - 1; i >= 0; i--) {
      const p = this.particles[i]!;
      p.age += seconds;
      if (p.age < 0) continue;
      if (p.age >= p.life) {
        // The last living one takes its place; the dead object is used again later.
        const last = --this.count;
        this.particles[i] = this.particles[last]!;
        this.particles[last] = p;
        continue;
      }
      p.x += p.vx * seconds;
      p.y += p.vy * seconds;
      p.z += p.vz * seconds;
      p.vz -= p.gravity * seconds;
      if (p.z < 0) {
        p.z = 0;
        p.vz = -p.vz * 0.35;
        p.vx *= 0.6;
        p.vy *= 0.6;
      }
    }
    for (const shape of this.shapes) shape.age += seconds;
    this.shapes = this.shapes.filter((shape) => shape.age < shape.life);
    for (const mark of this.marks) mark.age += seconds;
    this.marks = this.marks.filter((mark) => mark.age < mark.life);
  }

  clear(): void {
    this.count = 0;
    this.shapes = [];
    this.marks = [];
  }
}
