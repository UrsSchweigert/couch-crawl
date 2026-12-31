/**
 * How the things of a floor's secret look and burn (docs/specs/secrets.md). The flames follow from
 * the time alone, so there is nothing to keep and never more than the limits below. No Phaser, so
 * it is tested in Node.
 */

/** The names of the three places in the frames of their secrets (tools/blender/hideaways.py). */
const PLACES = ["Crypt", "Moss", "Ice"] as const;
export const SECRET_THINGS = [
  ...["Stone1", "Stone2", "Stone3", "Stone4"],
  ...["Stone1Glow", "Stone2Glow", "Stone3Glow", "Stone4Glow"],
  ...["LampCold", "LampLit", "LampWitch"],
  // By which the form shows in the dark; the game adds it.
  ...["LampColdShape", "ChestShape"],
  ...["Wall", "Rubble", "Chest", "ChestOpen"],
  ...["Barrel", "BarrelBroken"],
] as const;
export type SecretThing = (typeof SECRET_THINGS)[number];

export const secretFrame = (level: number, thing: SecretThing): string =>
  `secret${PLACES[Math.floor((level - 1) / 3)] ?? PLACES[0]}${thing}`;

/** The chest with a name on it, in the look of its place. */
export const namedFrame = (level: number, open: boolean): string =>
  `named${PLACES[Math.floor((level - 1) / 3)] ?? PLACES[0]}${open ? "Open" : ""}`;

/** Of witchfire, from its edge to its heart, and of a lamp that one lights: none is a warning's red. */
export const WITCH = { edge: 0x4a1fc4, body: 0x8a46ff, heart: 0xe6d4ff, light: 0x7646ff } as const;
export const LAMP_LIGHT = 0xffb45a;

/** What stands is never quite dark (as shrines are), in the colour of its place: it has to be found. */
const LEAST_LIGHTS = [0x4e4236, 0x414a3a, 0x3e4856];
export const leastLight = (level: number): number => LEAST_LIGHTS[Math.floor((level - 1) / 3)]!;

/** Where a thing burns, in screen pixels from its foot. */
export interface Hearth {
  /** Half the width and half the height of the ring the tongues stand in. */
  rx: number;
  ry: number;
  /** How far above the floor the ring is. */
  up: number;
  /** The highest tongue, at the back; those in front stay low, so that what burns can be seen. */
  tall: number;
  tongues: number;
  embers: number;
  /** The tongues come from joints here and there, in clumps, instead of from a rim; few in front. */
  joints?: boolean;
}

export const HEARTHS = {
  stone: { rx: 60, ry: 29, up: 0, tall: 80, tongues: 15, embers: 7, joints: true },
  lamp: { rx: 15, ry: 6, up: 64, tall: 54, tongues: 8, embers: 6 },
  chest: { rx: 30, ry: 13, up: 25, tall: 62, tongues: 11, embers: 8 },
  barrel: { rx: 42, ry: 19, up: 2, tall: 52, tongues: 10, embers: 6 },
} as const satisfies Record<string, Hearth>;

/** The most that all things of one secret show at once: four stones. */
export const MOST_FLAMES = 88;

export const TONGUES = ["tongue0", "tongue1", "tongue2"] as const;
export type FlameFrame = (typeof TONGUES)[number] | "ember";

export interface Flame {
  frame: FlameFrame;
  /** Screen pixels from the foot of the thing: of a tongue its root, of an ember its middle. */
  x: number;
  y: number;
  wide: number;
  tall: number;
  alpha: number;
  /** Radians a tongue leans, about its root. */
  lean: number;
  /** Mirrored. */
  flip: boolean;
  /** How much nearer to the viewer its place on the floor is than the thing: figures sort by it. */
  near: number;
}

const TURN = Math.PI * 2;
/** The same number between 0 and 1 for the same seed. */
const chance = (seed: number): number => {
  const n = Math.sin(seed * 91.7 + 5.3) * 43758.5453;
  return n - Math.floor(n);
};
const smooth = (s: number): number => {
  const t = Math.max(0, Math.min(1, s));
  return t * t * (3 - 2 * t);
};
/** 0 at both ends of a life; `edge`: the share of it that coming takes, and going. */
const inAndOut = (s: number, edge: number): number => smooth(Math.min(s, 1 - s) / edge);

/**
 * The fire at `t` seconds. Tongues leap up at ever other places of the ring, lick, lean with a
 * draught that passes through all of them, and tear off; embers rise from between them, sway and
 * go out. `size`, 0 to 1: how far it has caught; `detail`: the share of particles that is shown.
 */
export function witchfire(hearth: Hearth, t: number, seed: number, size = 1, detail = 1): Flame[] {
  const made: Flame[] = [];
  if (size <= 0) return made;
  const { rx, ry, up, tall, joints } = hearth;
  const draught = 0.16 * Math.sin(t * 1.3 + seed) + 0.08 * Math.sin(t * 3.1 + seed * 2);
  const tongues = Math.max(1, Math.round(hearth.tongues * detail));
  for (let i = 0; i < tongues; i++) {
    const own = seed * 31 + i;
    const beat = t / (0.75 + 0.75 * chance(own)) + chance(own + 0.5);
    const [life, s] = [Math.floor(beat), beat % 1];
    let angle = ((i + 0.9 * (chance(own + life * 1.7) - 0.5)) / tongues) * TURN;
    let out = 0.82 + 0.18 * chance(own + life * 3.1);
    let share = 1;
    if (joints) {
      // In three clumps, other ones on every stone. In front are the studs that tell the order.
      angle += 0.75 * Math.sin(3 * angle + seed * 2.1);
      if (Math.sin(angle) > 0.35 && chance(own + life * 5.3) < 0.8) angle = -angle;
      out = 0.45 + 0.55 * chance(own + life * 3.1);
      share = 0.3 + 0.75 * chance(own + life * 6.1) ** 1.5;
    }
    const back = -Math.sin(angle);
    // From tall at the back to low in front, and every one of its own height.
    const most = tall * (0.6 + 0.3 * back) * (0.55 + 0.45 * chance(own + life * 2.3)) * share;
    const licks = 1 + 0.12 * Math.sin(t * 17 + own * 3) + 0.07 * Math.sin(t * 29 + own);
    const grown = Math.min(1, s / 0.3) ** 0.7 * (1 - 0.35 * smooth((s - 0.6) / 0.4));
    const high = most * licks * grown * size;
    made.push({
      frame: TONGUES[Math.floor(chance(own + life) * TONGUES.length)]!,
      x: Math.cos(angle) * rx * out,
      // Near its end it leaves the ground.
      y: Math.sin(angle) * ry * (joints ? out : 1) - up - 0.22 * most * smooth((s - 0.7) / 0.3),
      wide: (9 + 0.36 * most) * (0.8 + 0.2 * size) * (1 - 0.3 * smooth((s - 0.6) / 0.4)),
      tall: high,
      alpha: 0.92 * inAndOut(s, 0.22) * size,
      lean: draught + 0.13 * Math.sin(t * 7 + own * 2),
      flip: chance(own + life * 4.7) < 0.5,
      near: Math.sin(angle) * ry * (joints ? out : 1),
    });
  }
  for (let i = 0; i < Math.round(hearth.embers * detail); i++) {
    const own = seed * 53 + i + 0.25;
    const beat = t / (1.5 + 1.3 * chance(own)) + chance(own + 0.5);
    const [life, s] = [Math.floor(beat), beat % 1];
    const angle = chance(own + life * 1.3) * TURN;
    const dot = (7 - 4 * s) * (0.7 + 0.6 * chance(own + life * 2.9));
    made.push({
      frame: "ember",
      x: Math.cos(angle) * rx * 0.8 + Math.sin(t * 2.6 + own * 5) * 9 * s + draught * 70 * s,
      y: Math.sin(angle) * ry * 0.8 - up - (12 + tall * 1.7 * s) * size,
      wide: dot,
      tall: dot,
      alpha: inAndOut(s, 0.2) * (0.75 + 0.25 * Math.sin(t * 19 + own * 7)) * size,
      lean: 0,
      flip: false,
      near: Math.sin(angle) * ry,
    });
  }
  return made;
}

/** What a stone, barrel or wall not solved yet gives off: a few slow motes, so that it is found. */
export function motes(
  t: number,
  seed: number,
  count: number,
  reach: number,
  tall: number,
): Flame[] {
  return Array.from({ length: count }, (_, i) => {
    const own = seed * 19 + i + 0.7;
    const beat = t / (3.2 + 1.6 * chance(own)) + chance(own + 0.5);
    const [life, s] = [Math.floor(beat), beat % 1];
    const angle = chance(own + life * 1.9) * TURN;
    const dot = 6 - 2 * s;
    return {
      frame: "ember",
      x: Math.cos(angle) * reach + Math.sin(t * 1.4 + own) * 4,
      y: Math.sin(angle) * reach * 0.4 - 6 - tall * s,
      wide: dot,
      tall: dot,
      alpha: 0.75 * inAndOut(s, 0.3),
      lean: 0,
      flip: false,
      near: Math.sin(angle) * reach * 0.4,
    };
  });
}

/** 0.8 to 1.2, never the same twice: how bright the light of a fire is. */
export const flicker = (t: number, seed: number): number =>
  1 + 0.11 * Math.sin(t * 9 + seed * 2) + 0.09 * Math.sin(t * 23 + seed * 5);

/** How long a fire takes to catch, and how much later each further thing does. */
const CATCH_SECONDS = 0.7;
const CATCH_LATER = 0.18;

/** When which floor's secret was solved, as far as somebody watched. */
export class Kindling {
  private floor: number | undefined;
  private since: number | undefined;

  /**
   * How far the `index`th thing burns, 0 to 1. One that was solved before the party came (back)
   * burns at once.
   */
  next(floor: number, done: boolean, seconds: number): (index: number) => number {
    if (floor !== this.floor) [this.floor, this.since] = [floor, done ? -Infinity : undefined];
    else if (!done) this.since = undefined;
    else this.since ??= seconds;
    const { since } = this;
    return (index) =>
      since === undefined ? 0 : smooth((seconds - since - index * CATCH_LATER) / CATCH_SECONDS);
  }
}
