/**
 * How the rings that fill look: work on a quest, a revive, the party at the stairs, help over a
 * head; and the column of light when something is unlocked. What lies on the floor is measured in
 * screen pixels along its width; it is half as high. No Phaser, so it is tested in Node.
 */

/** All colours there are: without WebGL each is painted beforehand (ringView.ts). */
export const RING_COLORS = {
  gold: 0xf0c766,
  /** Help and the way down. */
  green: 0x9bff3d,
  wayUp: 0xffd27a,
  /** A winch or lock that stays turned. */
  turned: 0xf4ecd8,
  spark: 0xfff6e0,
  /** Under the light, or it would be lost on snow. */
  shade: 0x120e14,
} as const;
export type RingColor = (typeof RING_COLORS)[keyof typeof RING_COLORS];

/** Pixels from one dab of light to the next, for a band of width 1: closer than one can see. */
const STEP = 11;
/** With the lights off: fewer and bigger. */
const COARSE = 1.5;
/** So wide is a dab drawn for each pixel to the next one. */
export const DAB_PER_STEP = 8;
export const RING_SPARKS = 14;

export interface Dab {
  /** Where on the ring: 0 at the top, clockwise, 1 is once round. */
  share: number;
  size: number;
  /** 0 to 1. */
  alpha: number;
}

export interface Band {
  /** Half the ring's width on the screen. */
  radius: number;
  /** The part of the ring it may take, as shares of it. */
  from: number;
  to: number;
  /** How much of that is full, 0 to 1. */
  full: number;
  /** 1: a band about 20 pixels wide. */
  wide: number;
  /** The lights are on: this computer can afford it. */
  fine: boolean;
  /** Dabs so many times longer than wide, along the ring: fewer of them, for what matters less. */
  long?: number;
}

/** How far light reaches beyond its ring, in pixels. */
const GLOW = 60;

/** Whether any of a ring is in the view; `up`: so far above it something still shines. */
export const ringSeen = (
  view: { x: number; y: number; width: number; height: number },
  { x, y }: { x: number; y: number },
  radius: number,
  up = 0,
): boolean => {
  const reach = radius + GLOW;
  return (
    x + reach > view.x &&
    x - reach < view.x + view.width &&
    y + reach > view.y &&
    y - Math.max(reach, up) < view.y + view.height
  );
};

/**
 * The dabs that make up a band. They stand still, and the last one comes up slowly, so the band
 * grows without steps. Older ones are a little fainter, and a slow wave runs towards the end.
 */
export function dabs({ radius, from, to, full, wide, fine, long = 1 }: Band, t: number): Dab[] {
  const step = STEP * wide * (fine ? 1 : COARSE);
  const count = Math.max(Math.round(((to - from) * Math.PI * 2 * radius) / (step * long)), 1);
  const lit = Math.min(Math.max(full, 0), 1) * count;
  return Array.from({ length: Math.ceil(lit) }, (_, i) => {
    const along = (i + 0.5) / count;
    const wave = Math.sin(along * (to - from) * Math.PI * 12 - t * 3.2);
    const fresh = 0.72 + 0.28 * Math.min((i + 1) / lit, 1) ** 3;
    return {
      share: from + (to - from) * along,
      size: step * DAB_PER_STEP * (1 + 0.07 * wave),
      alpha: Math.min(lit - i, 1) * fresh * (0.88 + 0.12 * wave),
    };
  });
}

/** The same number between 0 and 1 for the same two. */
const chance = (i: number, k: number): number => {
  const value = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return value - Math.floor(value);
};

export interface RingSpark {
  share: number;
  /** Pixels above the floor. */
  up: number;
  size: number;
  alpha: number;
}

/** Motes that come off the full part and rise; more of them near its end, where the work is. */
export function ringSparks(full: number, t: number, count: number): RingSpark[] {
  if (full <= 0) return [];
  return Array.from({ length: count }, (_, i) => {
    const age = t / (1.3 + 0.7 * chance(i, 1)) + chance(i, 2);
    const [life, turn] = [age % 1, Math.floor(age)];
    const share = full * Math.sqrt(chance(i + 3, turn));
    return {
      share: Math.min(share + 0.012 * life, full),
      up: 4 + (26 + 30 * chance(i, turn + 7)) * life,
      size: (9 + 9 * chance(i, turn + 13)) * (1 - 0.4 * life),
      alpha: Math.sin(Math.PI * life),
    };
  });
}

/** Of the way to a new value that comes in steps, in milliseconds. */
const [QUICKEST, SLOWEST] = [100, 800];
/** The first step: a tenth in the time one hero needs for it. */
const FIRST_PACE = 0.1 / 300;

/**
 * The server tells work in tenths. This lets each ring run on evenly: it is at a step when the next
 * one is due, one tenth behind, and as the steps are rounded up, never far from the truth.
 */
export class RingClock {
  private readonly rings = new Map<
    string,
    { shown: number; target: number; pace: number; since: number; seen: boolean }
  >();

  /** Once per drawn frame for each ring there is; `ms` since the last one. */
  at(key: string, target: number, ms: number): number {
    let ring = this.rings.get(key);
    if (!ring) {
      const shown = Math.max(target - 0.1, 0);
      this.rings.set(key, (ring = { shown, target, pace: FIRST_PACE, since: 0, seen: true }));
    }
    ring.seen = true;
    ring.since += ms;
    if (target !== ring.target) {
      const due = Math.min(Math.max(ring.since, QUICKEST), SLOWEST);
      ring.pace = Math.max(Math.abs(target - ring.shown) / due, FIRST_PACE / 4);
      ring.target = target;
      ring.since = 0;
    }
    const left = ring.target - ring.shown;
    ring.shown += Math.sign(left) * Math.min(Math.abs(left), ring.pace * ms);
    return ring.shown;
  }

  /** After the last ring of a frame: forgets those that are gone. */
  done(): void {
    for (const [key, ring] of this.rings) {
      if (ring.seen) ring.seen = false;
      else this.rings.delete(key);
    }
  }
}

export const COLUMN_MS = 2400;
const FALL_MS = 240;
const HOLD_MS = 900;
const WAVE_MS = 800;
/** Never more, or it would hide the fight behind it. */
export const COLUMN_ALPHA = 0.5;
export const COLUMN_SPARKS = 16;

/** The column of light `age` milliseconds after something was unlocked; undefined when it is over. */
export function columnAt(
  age: number,
  /** Less motion is asked for: it comes and goes, and nothing moves. */
  calm = false,
): { alpha: number; down: number; wide: number; wave: number } | undefined {
  if (age < 0 || age >= COLUMN_MS) return undefined;
  const fall = Math.min(age / FALL_MS, 1);
  const going = Math.max((age - HOLD_MS) / (COLUMN_MS - HOLD_MS), 0);
  return {
    alpha: COLUMN_ALPHA * (calm ? fall : Math.sqrt(fall)) * (1 - going) ** 1.5,
    /** How far down it has come. */
    down: calm ? 1 : fall * fall,
    wide: calm ? 1 : 1 - 0.45 * going,
    /** The ring's light running outwards, 0 to 1 and over. */
    wave: calm ? 1 : Math.min(Math.max(age - FALL_MS / 2, 0) / WAVE_MS, 1),
  };
}

/** Motes that sink in the column: `x` from -1 to 1 across, `up` from 0 to 1. */
export const columnSparks = (
  age: number,
  count: number,
): { x: number; up: number; size: number; alpha: number }[] =>
  Array.from({ length: count }, (_, i) => {
    const life = (age / (900 + 700 * chance(i, 5)) + chance(i, 6)) % 1;
    return {
      x: (chance(i, 8) * 2 - 1) * (0.8 + 0.2 * Math.sin(life * 5 + i)),
      up: (1 - life) * (0.35 + 0.5 * chance(i, 9)),
      size: 8 + 12 * chance(i, 10),
      alpha: Math.sin(Math.PI * life),
    };
  });
