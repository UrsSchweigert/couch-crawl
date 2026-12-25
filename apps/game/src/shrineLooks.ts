/**
 * How shrines and the auras of their boons move, pulse and run out (docs/specs/shrines.md). What is
 * seen follows from the time alone, so there is nothing to keep and never more than the limits
 * below. No Phaser, so it is tested in Node.
 */
import { EBB_STEPS, EBB_STEP_TICKS, Shrine, TICK_RATE } from "@couch-crawl/sim";

export interface ShrineArt {
  /** Its picture on the page `shrines`, with `Glow` for its light alone and `Spent` once used. */
  frame: string;
  /** Of its light: far from the red of the warnings and the green of healing. */
  tint: number;
  /** Where its light sits, in screen pixels from its foot. */
  light: { x: number; up: number };
  /** Seconds from one beat of its light to the next. */
  beat: number;
  /** Strength of its light round a shrine and of its aura, 1 if left out: pale light hides more. */
  glow?: number;
  aura?: number;
}

export const SHRINE_LOOKS: Readonly<Record<number, ShrineArt>> = {
  [Shrine.Hare]: { frame: "shrineHare", tint: 0x8fd4ff, light: { x: 0, up: 56 }, beat: 1.4 },
  [Shrine.Lantern]: {
    frame: "shrineLantern",
    tint: 0xffd070,
    light: { x: -10, up: 47 },
    beat: 3.2,
  },
  [Shrine.Ember]: { frame: "shrineEmber", tint: 0xffa040, light: { x: 0, up: 26 }, beat: 1.9 },
  [Shrine.Tortoise]: {
    frame: "shrineTortoise",
    tint: 0xd8ccb4,
    light: { x: 0, up: 22 },
    beat: 4.4,
    glow: 0.4,
    aura: 0.75,
  },
  [Shrine.Knack]: { frame: "shrineKnack", tint: 0xb48cff, light: { x: 0, up: 52 }, beat: 2.5 },
};

/** Particles round a waiting shrine, the own hero and each other one: 46 for ten heroes. */
export const SHRINE_SPARKS = 9;
export const OWN_SPARKS = 10;
export const OTHER_SPARKS = 4;
/** Half the width of an aura on the screen. */
export const AURA_REACH = 52;

export type SparkFrame = "mote" | "streak" | "tongue" | "plate" | "shard" | "glint";

export interface Spark {
  frame: SparkFrame;
  /** Screen pixels from the feet; `y` grows down the screen. */
  x: number;
  y: number;
  /** Width in screen pixels. */
  size: number;
  alpha: number;
  turn: number;
  /** Nearer to the viewer than the feet. */
  front: boolean;
}

const TURN = Math.PI * 2;
/** The same number between 0 and 1 for the same seed. */
const chance = (seed: number): number => {
  const n = Math.sin(seed * 127.1 + 3.7) * 43758.5453;
  return n - Math.floor(n);
};
/** 0 at both ends of a life, 1 in the middle of it; `edge`: how long it takes to come and go. */
const inAndOut = (share: number, edge = 0.25): number =>
  Math.max(0, Math.min(1, share / edge, (1 - share) / edge));

/**
 * The particles at `t` seconds, each kind moving its own way: gusts for the Hare, slow motes for
 * the Lantern, sparks and tongues of fire for the Ember, stone plates that rise and settle for the
 * Tortoise, crystals that grow and glint for the Knack. `seed` keeps two heroes out of step.
 */
export function sparksOf(
  type: number,
  t: number,
  count: number,
  seed: number,
  reach = AURA_REACH,
  tall = 64,
): Spark[] {
  const made: Spark[] = [];
  const add = (frame: SparkFrame, angle: number, r: number, up: number, more: Partial<Spark>) => {
    const y = Math.sin(angle) * reach * r * 0.5;
    const x = Math.cos(angle) * reach * r;
    made.push({ frame, x, y: y - up, size: 10, alpha: 1, turn: 0, front: y > 0, ...more });
  };
  for (let i = 0; i < count; i++) {
    const own = seed * 17 + i;
    /** How often it has started anew, and how far it is this time. */
    const life = (seconds: number): [number, number] => {
      const n = t / (seconds * (0.8 + 0.4 * chance(own))) + chance(own + 0.5);
      return [Math.floor(n), n % 1];
    };
    if (type === Shrine.Hare) {
      const [n, s] = life(0.85);
      // A gust: it leaps off, slows down and is gone before it has come round.
      const angle = chance(own + n * 1.3) * TURN + 2.4 * (1 - (1 - s) ** 2);
      const up = 3 + tall * 0.45 * chance(own + n) * s + 4 * (i % 3);
      const turn = Math.atan2(Math.cos(angle) * 0.5, -Math.sin(angle));
      add("streak", angle, 0.86, up, { size: 34 - 12 * s, alpha: inAndOut(s, 0.3), turn });
    } else if (type === Shrine.Lantern) {
      const [n, s] = life(3.4);
      const angle = (i / count + chance(own + n) * 0.12) * TURN;
      const sway = Math.sin(t * 1.6 + own) * 5;
      add("mote", angle, 0.45 + 0.45 * chance(own + n * 2), s * tall, {
        size: 13 - 4 * s,
        alpha: inAndOut(s) * (0.75 + 0.25 * Math.sin(t * 5 + own)),
      });
      made.at(-1)!.x += sway;
    } else if (type === Shrine.Ember) {
      if (i % 3 === 0) {
        // It licks up from the edge, always at another place.
        const [n, s] = life(0.9);
        const angle = chance(own + n * 1.7) * TURN;
        const high = 26 * Math.sin(Math.PI * s) * (0.8 + 0.2 * Math.sin(t * 23 + own));
        add("tongue", angle, 0.72, high * 0.5, { size: high, alpha: 0.95 * inAndOut(s, 0.2) });
        continue;
      }
      const [n, s] = life(1.1);
      const angle = chance(own + n * 2.1) * TURN;
      add("mote", angle, 0.75 - 0.35 * s, tall * 1.25 * s ** 0.8, {
        size: 9 - 5 * s,
        alpha: inAndOut(s, 0.15),
      });
      made.at(-1)!.x += Math.sin(t * 7 + own * 2) * 6 * s;
    } else if (type === Shrine.Tortoise) {
      const [, s] = life(4.2);
      // Always at its own place: heavy, not whirling.
      const angle = ((i + 0.5) / count) * TURN + chance(seed) * 0.6;
      const rise = Math.sin(Math.PI * s) ** 2;
      add("plate", angle, 0.9, 2 + 13 * rise, { size: 19 + 3 * rise, alpha: 0.35 + 0.65 * rise });
    } else if (type === Shrine.Knack) {
      const [n, s] = life(2.1);
      const angle = (i / count + chance(own + n * 1.9) * 0.2) * TURN;
      const grown = Math.min(1, s * 4);
      const size = i % 2 ? 20 * grown : 24 * inAndOut(s, 0.5);
      add(i % 2 ? "shard" : "glint", angle, 0.82, i % 2 ? size * 0.5 : 10 + tall * 0.6 * s, {
        size,
        alpha: inAndOut(s, 0.2),
        turn: i % 2 ? 0 : t * 0.8 + own,
      });
    }
  }
  return made;
}

/** 0 to 1 and back once a `beat`: quickly up, slowly down, as something that breathes. */
export function pulse(t: number, beat: number): number {
  const s = (((t / beat) % 1) + 1) % 1;
  return s < 0.35
    ? Math.sin((s / 0.35) * (Math.PI / 2))
    : Math.cos(((s - 0.35) / 0.65) * (Math.PI / 2));
}

export interface AuraState {
  /** Share of its full size, strength and particles. */
  size: number;
  alpha: number;
  sparks: number;
}

/**
 * An aura with `ebb` steps left (4: more than 15 seconds, then 3 down to 0, also between them): in
 * the end it draws together towards the feet, thins out and, unless `calm`, flickers.
 */
export function auraState(
  ebb: number,
  t: number,
  own: boolean,
  detail = 1,
  calm = false,
): AuraState {
  const left = Math.max(0, Math.min(1, ebb / (EBB_STEPS - 1)));
  const flicker = left < 1 && !calm ? 0.72 + 0.28 * Math.sin(t * TURN * 1.7) : 1;
  const most = own ? OWN_SPARKS : OTHER_SPARKS;
  return {
    size: 0.5 + 0.5 * left,
    alpha: (own ? 1 : 0.75) * (0.4 + 0.6 * left) * flicker,
    sparks: Math.max(1, Math.round(most * Math.min(1, detail) * (0.2 + 0.8 * left))),
  };
}

const STEP_SECONDS = EBB_STEP_TICKS / TICK_RATE;

/** The own boon's steps, which are known to the tick. */
export const ebbLeft = (ticks: number): number => Math.min(ticks / EBB_STEP_TICKS, EBB_STEPS);

/** Between the steps that are told of other heroes, their auras run down evenly. */
export class EbbClock {
  private readonly seen = new Map<number, { type: number; ebb: number; at: number }>();

  /** `seconds`: any clock that runs on. */
  left(slot: number, type: number, ebb: number, seconds: number): number {
    const last = this.seen.get(slot);
    if (!last || last.type !== type || last.ebb !== ebb) {
      this.seen.set(slot, { type, ebb, at: seconds });
      return ebb;
    }
    // In a pause or camp it waits at the next step.
    return ebb >= EBB_STEPS ? ebb : Math.max(ebb - 1, ebb - (seconds - last.at) / STEP_SECONDS);
  }
}
