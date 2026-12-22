/**
 * What each effect looks like: particles (toy beads, chips, shards) and short-lived shapes
 * (slashes, rings, claw marks), in fixed pools. No Phaser, so it is tested in Node.
 * None of it may use the red of the warnings (enemyView.ts).
 */
import { HeroClass } from "@couch-crawl/protocol";
import { CLASSES, EnemyType, SKILLS, SWING } from "@couch-crawl/sim";
import type { Effect } from "./effectsEvents";

export const MAX_PARTICLES = 420;
/** How much bigger, more and faster than life: the fighting should feel mighty. */
const SIZE = 1.9;
const AMOUNT = 1.6;
const PUSH = 1.4;
export const MAX_SHAPES = 40;

export const SPRITES = ["puff", "bead", "chip", "shard", "plus", "star"] as const;
export type SpriteName = (typeof SPRITES)[number];

export interface Particle {
  sprite: SpriteName;
  tint: number;
  /** World position, and height above the floor in screen pixels. */
  x: number;
  y: number;
  z: number;
  /** World units per second, and screen pixels per second upwards. */
  vx: number;
  vy: number;
  vz: number;
  gravity: number;
  age: number;
  life: number;
  /** Width in screen pixels at birth and at death. */
  from: number;
  to: number;
  alpha: number;
  spin: number;
  important: boolean;
}

export type ShapeKind = "slash" | "wave" | "ring" | "claw";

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
  alpha: number;
  age: number;
  life: number;
}

export const COLORS = {
  white: 0xffffff,
  spark: 0xffe9a8,
  dust: 0xb9a890,
  heal: 0x9bff3d,
  gold: 0xffd45a,
  /** Neither the green of healing nor the red of the warnings. */
  shout: 0xffbf38,
  mudling: 0x3fd6c0,
  puffcap: 0xb06cf0,
  spore: 0xd9a8ff,
  boulderback: 0x5a62c8,
  crystal: 0x7ff0ff,
  bone: 0xe8dfc4,
  light: 0x8fd0ff,
  shade: 0x8a6ad0,
} as const;

/** Of the small fiend, the one that throws, what it throws, the big one and its splinters, by place. */
export const FIEND_COLORS = [
  {
    small: COLORS.mudling,
    lobber: COLORS.puffcap,
    spore: COLORS.spore,
    big: COLORS.boulderback,
    shard: COLORS.crystal,
  },
  { small: 0xa83c74, lobber: 0x2f9c98, spore: 0x9a6c3c, big: 0x7a5478, shard: 0xe8dfc4 },
  { small: 0x8fd0f0, lobber: 0x4a5a98, spore: 0xe0f4ff, big: 0xd4ecfa, shard: 0xa8e8ff },
] as const;

/** Others' slashes and rings are faint so the own one reads (warrior.md). */
export const OTHERS_ALPHA = 0.35;

interface Burst {
  sprite: SpriteName;
  tint: number;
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
}

export class EffectStore {
  /** The first `count` entries are alive. */
  readonly particles: Particle[] = [];
  count = 0;
  shapes: Shape[] = [];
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

  private burst(effect: Effect, b: Burst): void {
    const share = this.detail * (effect.slot >= 0 && !effect.own ? 0.5 : 1);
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
      p.x = effect.x + Math.cos(angle) * at;
      p.y = effect.y + Math.sin(angle) * at;
      p.z = b.z ?? 0;
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed;
      p.vz = b.up * 1.2 * (0.6 + 0.4 * this.random());
      p.gravity = b.gravity;
      p.age = 0;
      p.life = b.life * (0.75 + 0.25 * this.random());
      p.from = b.from * SIZE;
      p.to = b.to * SIZE;
      p.alpha = (b.alpha ?? 1) * (effect.slot >= 0 && !effect.own ? 0.6 : 1);
      p.spin = (this.random() - 0.5) * 8;
      p.important = effect.own;
    }
  }

  private shape(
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
    const { x, y, angle } = effect;
    this.shapes.push({
      kind,
      x,
      y,
      angle,
      half,
      radius,
      z,
      color,
      alpha: alpha * faint,
      age: 0,
      life,
    });
  }

  private dust(e: Effect, count: number, speed: number, size: number, ring = 0): void {
    this.burst(e, {
      sprite: "puff",
      tint: COLORS.dust,
      count,
      speed,
      up: 26,
      gravity: 0,
      life: 0.45,
      from: size * 0.5,
      to: size,
      z: 4,
      ring,
      alpha: 0.7,
    });
  }

  /** Bits that fly up and fall: sparks, stars, chips and crystals. */
  private debris(
    e: Effect,
    sprite: SpriteName,
    tint: number,
    count: number,
    size: number,
    z = 24,
  ): void {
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

  private rise(e: Effect, sprite: SpriteName, tint: number, count: number, ring: number): void {
    this.burst(e, {
      sprite,
      tint,
      count,
      speed: 3,
      up: 75,
      gravity: 0,
      life: 0.8,
      from: 14,
      to: 7,
      z: 16,
      ring,
    });
  }

  private get fiends(): (typeof FIEND_COLORS)[number] {
    return FIEND_COLORS[this.place]!;
  }

  private fiendTint(type: number): number {
    if (type === EnemyType.Puffcap) return this.fiends.lobber;
    return type === EnemyType.Boulderback ? this.fiends.big : this.fiends.small;
  }

  emit(e: Effect, color: number): void {
    const [sweep, backOff, taunt] = SKILLS;
    switch (e.kind) {
      case "swing":
        this.shape(e, "slash", SWING.range * 0.85, Math.acos(SWING.cos), 34, color, 0.17);
        break;
      case "sweep":
        this.shape(e, "slash", sweep.range * 0.9, Math.PI, 30, color, 0.28);
        this.shape(e, "ring", sweep.range, Math.PI, 0, COLORS.white, 0.35);
        this.dust(e, 14, 170, 30, 24);
        this.debris(e, "star", color, 10, 16, 30);
        break;
      case "backOff":
        this.shape(e, "wave", backOff.range, Math.acos(backOff.cos), 0, color, 0.3);
        this.burst(e, {
          sprite: "puff",
          tint: COLORS.white,
          count: 5,
          speed: 220,
          up: 10,
          gravity: 0,
          life: 0.25,
          from: 8,
          to: 16,
          z: 16,
          ring: 16,
          angle: e.angle,
          half: Math.PI / 2,
          alpha: 0.8,
        });
        this.debris(e, "star", color, 6, 15, 30);
        break;
      case "taunt":
        // Two rings one after the other, like a shout; never the green of healing.
        this.shape(e, "ring", taunt.range, Math.PI, 0, COLORS.shout, 0.55);
        this.shape(e, "ring", taunt.range * 0.6, Math.PI, 0, COLORS.shout, 0.7);
        this.debris(e, "star", COLORS.shout, 7, 15, 60);
        break;
      case "dodge":
        this.dust(e, 6, 60, 24);
        break;
      case "dodgeTrail":
        // Little beads in the player's colour mark where the hop went.
        this.burst(e, {
          sprite: "bead",
          tint: color,
          count: 2,
          speed: 10,
          up: 0,
          gravity: 0,
          life: 0.22,
          from: 10,
          to: 2,
          z: 26,
          ring: 6,
        });
        break;
      case "bolt":
        this.debris(e, "star", COLORS.light, 2, 9, 50);
        break;
      case "shot":
      case "volley":
        this.burst(e, {
          sprite: "puff",
          tint: COLORS.white,
          count: e.kind === "volley" ? 6 : 2,
          speed: 90,
          up: 8,
          gravity: 0,
          life: 0.2,
          from: 5,
          to: 11,
          z: 44,
          ring: 14,
          angle: e.angle,
          half: e.kind === "volley" ? 0.5 : 0.2,
          alpha: 0.6,
        });
        break;
      case "mend":
      case "circle":
        this.rise(e, "star", COLORS.heal, 4, 12);
        break;
      case "flash": {
        const { range } = CLASSES[HeroClass.Cleric].skills[2];
        this.shape(e, "wave", range, Math.PI, 0, COLORS.light, 0.35);
        this.shape(e, "ring", range * 0.6, Math.PI, 0, COLORS.white, 0.3);
        this.debris(e, "star", COLORS.white, 9, 16, 40);
        break;
      }
      case "snare":
        this.dust(e, 3, 50, 18);
        break;
      case "stealth":
        this.burst(e, {
          sprite: "puff",
          tint: COLORS.shade,
          count: 10,
          speed: 40,
          up: 40,
          gravity: 0,
          life: 0.6,
          from: 14,
          to: 34,
          z: 20,
          alpha: 0.7,
        });
        break;
      case "soothed":
        this.rise(e, "plus", COLORS.heal, 1, 14);
        break;
      case "potion":
        this.shape(e, "ring", 38, Math.PI, 0, COLORS.heal, 0.5);
        this.rise(e, "plus", COLORS.heal, 6, 14);
        this.rise(e, "bead", COLORS.white, 4, 10);
        break;
      case "hurt":
        this.debris(e, "star", COLORS.spark, 4, 13, 44);
        break;
      case "downed":
        this.dust(e, 9, 80, 30, 8);
        this.debris(e, "star", color, 5, 14, 50);
        break;
      case "reviving":
        this.rise(e, "plus", COLORS.heal, 1, 18);
        break;
      case "revived":
        this.shape(e, "ring", 40, Math.PI, 0, color, 0.4);
        this.rise(e, "star", COLORS.gold, 10, 16);
        break;
      case "spawn":
        this.dust(e, 4, 45, 22, 8);
        break;
      case "hit":
        this.debris(e, "star", COLORS.spark, 3, 18);
        this.debris(e, "bead", this.fiendTint(e.type), 2, 8);
        break;
      case "death": {
        const big = e.type === EnemyType.Boulderback;
        this.burst(e, {
          sprite: "puff",
          tint: this.fiendTint(e.type),
          count: big ? 10 : 5,
          speed: big ? 70 : 45,
          up: 45,
          gravity: 0,
          life: 0.5,
          from: big ? 22 : 16,
          to: big ? 46 : 30,
          z: 14,
          alpha: 0.75,
        });
        if (e.type === EnemyType.Puffcap) this.debris(e, "bead", this.fiends.spore, 6, 9);
        else if (big) this.debris(e, "shard", this.fiends.shard, 8, 17);
        else this.debris(e, "bead", this.fiends.small, 4, 11);
        break;
      }
      case "swipe":
        this.shape(e, "claw", 36, Math.PI / 3, 16, COLORS.bone, 0.18);
        break;
      case "spit":
        break;
      case "burst":
        this.burst(e, {
          sprite: "puff",
          tint: this.place === 0 ? COLORS.puffcap : this.fiends.spore,
          count: 10,
          speed: 75,
          up: 30,
          gravity: 0,
          life: 0.6,
          from: 16,
          to: 40,
          z: 8,
          ring: 10,
          alpha: 0.65,
        });
        this.debris(e, "bead", this.fiends.spore, 8, 8, 6);
        break;
      case "scrape":
        this.dust(e, 2, 40, 18, 18);
        break;
      case "chargeTrail":
        this.dust(e, 2, 30, 30, 14);
        this.debris(e, "shard", this.fiends.shard, 1, 10, 36);
        break;
      case "chargeEnd":
        this.dust(e, 9, 100, 34, 16);
        this.debris(e, "chip", COLORS.dust, 7, 11, 6);
        break;
    }
  }

  /** Moves everything on by `seconds` and drops what has run out. */
  update(seconds: number): void {
    for (let i = this.count - 1; i >= 0; i--) {
      const p = this.particles[i]!;
      p.age += seconds;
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
  }

  clear(): void {
    this.count = 0;
    this.shapes = [];
  }
}
