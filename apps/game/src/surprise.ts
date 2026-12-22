/**
 * Holiday surprises: what each looks like, and where on a floor it is. As in decor.ts the place
 * follows from the floor's seed, so everybody finds it in the same one; it stops nobody and the
 * simulation does not know of it. No Phaser. Which holiday it is: packages/protocol/holidays.ts.
 */
import type { Holiday } from "@couch-crawl/protocol";
import type { Point, Room } from "@couch-crawl/sim";
import { type Decoration, type Face, type Fire, before, chance, faces, far, openIn } from "./decor";

/** A soft light on a picture, in screen pixels from its ground point. */
export interface Glow {
  dx: number;
  rise: number;
  color: number;
  /** Of the halo; 1 is that of a small lamp. */
  size: number;
}

export interface SurpriseLook {
  /** Stands by a wall, lies on the floor before one, or hangs on it. */
  way: "stands" | "lies" | "hangs";
  /** Several frames: "blink" now and then, or "spin" while a hero is near. */
  frames?: { count: number; how: "blink" | "spin" };
  /** The colours of its sparkle. */
  sparks: readonly number[];
  glows?: readonly Glow[];
}

const WARM = 0xffa040;
/** The lamps of Diwali on one side; the other mirrors them. */
const LAMPS = [
  [16, 32],
  [42, 24],
  [57, 11],
  [57, -4],
  [42, -17],
  [15, -25],
] as const;
const candles = (at: readonly (readonly [number, number])[], color = WARM, size = 0.5): Glow[] =>
  at.map(([dx, rise]) => ({ dx, rise, color, size }));

export const SURPRISES: Readonly<Record<Holiday, SurpriseLook>> = {
  newyear: { way: "stands", sparks: [0xffe08a, 0xff6a5a, 0x7ad8e0] },
  lunarnewyear: {
    way: "stands",
    sparks: [0xffd060, 0xff5030],
    glows: candles(
      [
        [-27, 84],
        [26, 90],
      ],
      0xff5028,
      1,
    ),
  },
  valentine: { way: "hangs", sparks: [0xffa0b4, 0xffe0e4] },
  carnival: {
    way: "stands",
    sparks: [0xffd060, 0x50d0d0, 0xc070e0, 0xff6a5a],
    glows: candles([[0, 50]], 0xff7a28, 1.1),
  },
  holi: { way: "lies", sparks: [0xff50a0, 0xffc030, 0x50c860, 0x5090ff] },
  ramadan: {
    way: "stands",
    sparks: [0xffd880, 0x70e0c0],
    glows: candles([[-5, 42]], 0xffb050, 1.3),
  },
  passover: { way: "stands", sparks: [0xfff0c8, 0x90b8ff] },
  easter: { way: "stands", sparks: [0xfff0a0, 0xffa0c0, 0x90d8ff] },
  vesak: {
    way: "lies",
    sparks: [0xffd0dc, 0xffe8b0],
    glows: candles(
      [
        [-5, 21],
        [19, 5],
        [-18, 2],
      ],
      0xffb060,
      0.7,
    ),
  },
  eidaladha: { way: "stands", sparks: [0xfff0c8, 0x60e0d0] },
  pride: { way: "hangs", sparks: [0xff5050, 0xffa040, 0xffe050, 0x50d070, 0x5080ff, 0xb060e0] },
  midautumn: {
    way: "stands",
    sparks: [0xffe8b0, 0xffc870],
    glows: candles([[18, 56]], 0xffb868, 1.2),
  },
  roshhashanah: { way: "stands", sparks: [0xffc040, 0xfff0c0] },
  harvest: { way: "stands", sparks: [0xffb040, 0xffe090] },
  halloween: {
    way: "stands",
    frames: { count: 2, how: "blink" },
    sparks: [0xffa030, 0xc080e0],
    glows: candles([[0, 26]], 0xff8a28, 0.9),
  },
  diwali: {
    way: "lies",
    sparks: [0xffd060, 0xffa040, 0xff70a0],
    glows: candles(
      [-1, 1].flatMap((side) => LAMPS.map(([dx, rise]) => [side * dx, rise] as const)),
    ),
  },
  hanukkah: {
    way: "stands",
    frames: { count: 4, how: "spin" },
    sparks: [0x90b8ff, 0xfff4d8],
  },
  christmas: { way: "stands", sparks: [0xffe8a0, 0xff7060, 0xa0e8a0] },
};

/** Every frame on the page of a holiday that stands for the surprise itself. */
export function holidayFrames(holiday: Holiday): string[] {
  const { way, frames } = SURPRISES[holiday];
  if (way === "hangs") return [`${holiday}x`, `${holiday}y`];
  if (!frames) return [holiday];
  return Array.from({ length: frames.count }, (_, i) => `${holiday}${i}`);
}
/** Beside the crate of New Year, for the one that still goes off. */
export const ROCKET = "rocket";

export interface Surprise extends Point {
  holiday: Holiday;
  frame: string;
  /** The wall it hangs on, whose own decoration it takes the place of. */
  cell?: number;
  /** Where it sparkles: before the wall if it hangs on one. */
  front: Point;
}

/** Of chance(), beyond those of decor.ts and living.ts. */
const PURPOSE = 90;
/** World units from the middle of the wall to that of the thing: its back is at the wall. */
const OUT = { stands: 26, lies: 30, hangs: 0 } as const;
/** Cells before the wall, and to either side, that must be floor: no wall then hides it. */
const AHEAD = [1, 2, 3, 4].flatMap((out) =>
  [-2, -1, 0, 1, 2].map((along) => [along, out] as const),
);
/** The least cells to what must never be hidden or mistaken, and to other decoration. */
const APART = { finds: 3, doors: 4, stairs: 5, fires: 2.6, upright: 2.2, litter: 1.5, arena: 2 };

/** Places by a wall where it is plain to see and in nobody's way. */
function places(
  room: Room,
  lights: readonly Fire[],
  things: readonly Decoration[],
  plants: readonly Point[],
  hangs: boolean,
): { face: Face; corner: boolean }[] {
  const { tile, arena } = room;
  const isOpen = openIn(room);
  const finds = [...room.containers, ...room.traps];
  const stairs = [room.exit, room.up].filter((at) => at !== undefined);
  const flames = lights.map((light) => light.flame);
  // What hangs elsewhere is no matter; what hangs here gives way only to another banner.
  const upright = things.filter((d) => !d.flat && d.cell === undefined);
  const litter = hangs ? [] : [...things.filter((d) => d.flat), ...plants];
  const hung = things.filter((d) => d.cell !== undefined);
  const found: { face: Face; corner: boolean }[] = [];
  for (const face of faces(room, isOpen)) {
    const { axis, column, row } = face;
    const at = before(face, OUT.stands);
    if (arena) {
      const off = Math.max(Math.abs(at.x - arena.x), Math.abs(at.y - arena.y));
      if (off < arena.half + APART.arena * tile) continue;
    }
    const cell = (along: number, out: number): boolean =>
      axis === "x" ? isOpen(column + along, row + out) : isOpen(column + out, row + along);
    if (!AHEAD.every(([along, out]) => cell(along, out))) continue;
    const others = hung.filter((d) => d.cell !== row * room.columns + column);
    const clear =
      far(at, finds, APART.finds * tile) &&
      far(at, room.doors, APART.doors * tile) &&
      far(at, stairs, APART.stairs * tile) &&
      far(at, flames, APART.fires * tile) &&
      far(at, upright, APART.upright * tile) &&
      far(at, litter, APART.litter * tile) &&
      (!hangs || far(face, others, 2 * tile));
    if (clear) found.push({ face, corner: [3, 4, -3, -4].some((along) => !cell(along, 1)) });
  }
  return found;
}

/**
 * The one surprise of a floor; undefined in the yard. In the last hall it is at the edge, outside
 * the arena.
 * `lights` and `things` are what decor.ts has placed there, `plants` what living.ts has.
 */
export function surprise(
  room: Room,
  holiday: Holiday,
  lights: readonly Fire[],
  things: readonly Decoration[],
  plants: readonly Point[] = [],
): Surprise | undefined {
  if (!room.level || room.columns === 0) return undefined;
  const { way, frames } = SURPRISES[holiday];
  const hangs = way === "hangs";
  const all = places(room, lights, things, plants, hangs);
  const isBanner = ({ row, column }: Face): boolean =>
    things.some((d) => d.cell === row * room.columns + column && d.frame.startsWith("banner"));
  // In a corner, as if somebody had put it away there; a banner in the place of another one.
  const best = all.filter(({ face, corner }) => (holiday === "pride" ? isBanner(face) : corner));
  const from = best.length ? best : all;
  const face = from[Math.floor(chance(room, 0, 0, PURPOSE) * from.length)]?.face;
  if (!face) return undefined;
  const at = before(face, OUT[way]);
  const front = before(face, OUT.stands);
  const frame = hangs ? `${holiday}${face.axis}` : frames ? `${holiday}0` : holiday;
  const cell = hangs ? { cell: face.row * room.columns + face.column } : {};
  return { ...at, holiday, frame, front, ...cell };
}

/** World units at which a hero has walked up to it, and at which it has left it again. */
const NEAR = 62;
const LEFT = 130;
/** Heroes who come together share one sparkle: the least milliseconds between two. */
const PAUSE = 1500;

/** Greets every hero who walks up to a surprise, and again only once it has been away. */
export class Greeter {
  private readonly here = new Set<number>();
  private last = -Infinity;

  /** Once per frame; whether to sparkle now. */
  greets(at: Point, heroes: readonly (Point & { slot: number })[], time: number): boolean {
    let isNew = false;
    for (const { slot, x, y } of heroes) {
      const away = Math.hypot(x - at.x, y - at.y);
      if (away > LEFT) this.here.delete(slot);
      if (away > NEAR || this.here.has(slot)) continue;
      this.here.add(slot);
      isNew = true;
    }
    if (!isNew || time - this.last < PAUSE) return false;
    this.last = time;
    return true;
  }

  /** Whether anybody is still there. */
  get visited(): boolean {
    return this.here.size > 0;
  }
}
