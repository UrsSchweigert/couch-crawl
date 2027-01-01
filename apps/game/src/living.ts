/**
 * What lives on a floor, and where: small plants, the homes of critters, banks of fog, and what
 * flies about the lights. As in decor.ts all of it follows from the floor's seed, so everybody
 * sees the same, and it stops nobody. Plants and homes keep away from finds, traps, doors and
 * stairs, fog from traps and stairs, critters and fog from the arenas of bosses; the last hall has
 * none of it. No Phaser.
 */
import type { Point, Room } from "@couch-crawl/sim";
import type { CritterKind, Home } from "./critters";
import { type Decoration, type Fire, chance } from "./decor";
import { placeLook } from "./places";
import { isDrawn, landmarkCells } from "./wallShape";

/** `roots` and `frost` creep out from the foot of a wall: a picture for each way a wall runs. */
export type SproutName =
  | "weeds0"
  | "weeds1"
  | "weeds2"
  | "clover0"
  | "clover1"
  | "shrooms0"
  | "shrooms1"
  | "roots"
  | "frost"
  | "frost0"
  | "straw";
const FROM_WALL: ReadonlySet<SproutName> = new Set(["roots", "frost"]);

export interface Sprout extends Point {
  frame: string;
  /** 1 is as rendered. */
  size: number;
}

export interface Bank extends Point {
  /** World units from its middle to its edge. */
  radius: number;
  /** Makes its drifting its own. */
  phase: number;
}

export interface Flyer extends Point {
  frame: "moth" | "firefly" | "butterfly" | "dust";
  tint: number;
  /** Screen pixels from the floor to the middle of its rounds. */
  rise: number;
  /** World units it strays from there. */
  roam: number;
  phase: number;
}

export interface Living {
  sprouts: Sprout[];
  critters: Home[];
  fog: Bank[];
  flyers: Flyer[];
}

/** The purposes of chance() from here on are this file's. */
const PURPOSE = 40;
/** One plant at most in the open in each square of this many cells; the same for the others. */
const PATCH = 5;
const TERRITORY = 11;
/** World units from a fire to those who live beside it. */
const BY_FIRE = 58;
const BANK = 9;
const BANK_RADIUS = 70;
/** World units a bank drifts to either side. */
export const FOG_DRIFT = 14;
/** Cells from a critter's home to the wall it hides in, at most. */
const DEN_REACH = 5;
/** From the edge of a cell towards the wall: the wall's face is a little beyond it. */
const FOOT = -4;
const YARD_CRITTERS: readonly CritterKind[] = ["sparrow"];
const DUST = 0xffd8a0;
const BUTTERFLIES = [0xf0e8d8, 0xe8b070, 0xa8b8e8];
const SIDES = [
  [-1, 0],
  [0, -1],
  [1, 0],
  [0, 1],
] as const;

const pick = <T>(from: readonly T[], at: number): T => from[Math.floor(at * from.length)]!;
const far = (from: Point, others: readonly Point[], distance: number): boolean =>
  others.every((o) => Math.hypot(o.x - from.x, o.y - from.y) >= distance);

/** `lights` and `things` are what decor.ts or surface.ts has placed on this floor. */
export function living(room: Room, lights: readonly Fire[], things: readonly Decoration[]): Living {
  const { tile, columns, rows, arena } = room;
  const found: Living = { sprouts: [], critters: [], fog: [], flyers: [] };
  const yard = room.level === 0;
  const { life } = placeLook(room.level);
  if (!life || columns === 0) return found;

  const roll = (c: number, r: number, purpose: number): number =>
    chance(room, c, r, PURPOSE + purpose);
  const isOpen = (c: number, r: number): boolean =>
    c >= 0 && r >= 0 && c < columns && r < rows && !room.walls[r * columns + c];
  /** Not what stands on a landmark's cells: nothing grows on a cask. */
  const isWall = (c: number, r: number): boolean =>
    !isOpen(c, r) && !landmarkCells(room).has(r * columns + c) && !room.slag?.[r * columns + c];
  const stairs = [room.exit, room.up].filter((at) => at !== undefined);
  const inArena = (at: Point, margin = 0): boolean =>
    !!arena && Math.max(Math.abs(at.x - arena.x), Math.abs(at.y - arena.y)) < arena.half + margin;
  const finds = [...room.containers, ...room.traps];
  /** Clear of all that a player must see or use, by so many cells. */
  const clear = (at: Point, cells: number): boolean =>
    far(at, finds, cells * tile) &&
    far(at, room.doors, (cells + 0.5) * tile) &&
    far(at, stairs, (cells + 2) * tile);
  /** A place somewhere in the square of `size` cells that starts there. */
  const within = (c: number, r: number, size: number, purpose: number): [number, number] => [
    c + Math.floor(roll(c, r, purpose) * size),
    r + Math.floor(roll(c, r, purpose + 1) * size),
  ];
  const squares = function* (size: number): Generator<[number, number]> {
    for (let r = 0; r < rows; r += size) for (let c = 0; c < columns; c += size) yield [c, r];
  };
  const middle = (c: number, r: number): Point => ({ x: (c + 0.5) * tile, y: (r + 0.5) * tile });

  // The yard has a meadow of its own (surface.ts).
  if (!yard) {
    const flat = things.filter((d) => d.cell === undefined);
    const sprout = (at: Point, frame: string, c: number, r: number): void => {
      if (!clear(at, 1.6) || !far(at, flat, tile) || !far(at, found.sprouts, tile * 1.5)) return;
      found.sprouts.push({ ...at, frame, size: 0.8 + 0.4 * roll(c, r, 3) });
    };
    for (let r = 1; r < rows - 1; r++) {
      for (let c = 1; c < columns - 1; c++) {
        if (!isOpen(c, r) || roll(c, r, 0) >= life.often.byWalls) continue;
        // Only at walls whose face is seen: the others would hide it.
        const alongX = [-1, 0, 1].every((i) => isWall(c + i, r - 1) && isOpen(c + i, r));
        const alongY = [-1, 0, 1].every((i) => isWall(c - 1, r + i) && isOpen(c, r + i));
        if (alongX === alongY) continue;
        const name = pick(life.byWalls, roll(c, r, 1));
        const creeps = FROM_WALL.has(name);
        const foot = creeps ? FOOT : FOOT + 10;
        const at = alongX
          ? { x: (c + 0.5) * tile, y: r * tile + foot }
          : { x: c * tile + foot, y: (r + 0.5) * tile };
        sprout(at, creeps ? `${name}${alongX ? "x" : "y"}` : name, c, r);
      }
    }
    for (const [c, r] of squares(PATCH)) {
      if (roll(c, r, 4) >= life.often.lying) continue;
      const [column, row] = within(c, r, PATCH, 5);
      if (!isOpen(column, row)) continue;
      const at = middle(column, row);
      if (inArena(at)) continue;
      sprout(at, pick(life.lying, roll(c, r, 7)), c, r);
    }
  }

  // Beside fires and lamps, where they are seen before they run, and here and there in the dark.
  const spots: [number, number][] = [];
  for (const [i, { flame }] of lights.entries()) {
    if (roll(i, 2, 10) >= 0.4) continue;
    const angle = roll(i, 2, 11) * Math.PI * 2;
    const out = BY_FIRE * (0.7 + 0.3 * roll(i, 2, 12));
    spots.push([
      Math.floor((flame.x + Math.cos(angle) * out) / tile),
      Math.floor((flame.y + Math.sin(angle) * out) / tile),
    ]);
  }
  for (const [c, r] of squares(TERRITORY)) {
    if (roll(c, r, 10) < (yard ? 0.9 : 0.3)) spots.push(within(c, r, TERRITORY, 11));
  }
  const homes: Point[] = [];
  for (const [column, row] of spots) {
    const at = middle(column, row);
    if (!isOpen(column, row) || inArena(at, tile * 2) || !clear(at, 2.5)) continue;
    const den = denNear(isOpen, column, row, tile);
    if (!den || !far(at, homes, tile * 6)) continue;
    homes.push(at);
    const kind = pick(yard ? YARD_CRITTERS : life.critters, roll(column, row, 13));
    const many = kind === "frog" ? 1 : 1 + Math.floor(roll(column, row, 14) * 3);
    for (let i = 0; i < many; i++) {
      const angle = (i / many + roll(column, row, 15)) * Math.PI * 2;
      const [x, y] = [at.x + Math.cos(angle) * 9, at.y + Math.sin(angle) * 9];
      const seed = Math.floor(roll(column, row, 16 + i) * 0x100000000);
      found.critters.push({ x, y, kind, den, seed });
    }
  }

  if (yard) {
    const flowers = things.filter((d) => d.frame.startsWith("flowers") && inside(room, d));
    for (const [i, { x, y }] of flowers.entries()) {
      if (roll(i, 0, 20) >= 0.5) continue;
      const tint = pick(BUTTERFLIES, roll(i, 0, 21));
      const phase = roll(i, 0, 22) * 100;
      found.flyers.push({ x, y, frame: "butterfly", tint, rise: 26, roam: 22, phase });
    }
    return found;
  }

  // A bank that reached beyond the walls would hang over the black.
  const black = (at: Point): boolean => {
    const [c, r] = [Math.floor(at.x / tile), Math.floor(at.y / tile)];
    return !isOpen(c, r) && !isDrawn(room, c, r);
  };
  for (const [c, r] of squares(BANK)) {
    if (roll(c, r, 30) >= 0.85) continue;
    const [column, row] = within(c, r, BANK, 31);
    const at = middle(column, row);
    const reach = BANK_RADIUS + FOG_DRIFT;
    const spilt = [0.5, 1].some((share) =>
      Array.from({ length: 8 }, (_, i) => (i * Math.PI) / 4).some((angle) =>
        black({
          x: at.x + Math.cos(angle) * reach * share,
          y: at.y + Math.sin(angle) * reach * share,
        }),
      ),
    );
    if (!isOpen(column, row) || spilt || inArena(at, reach)) continue;
    // Plates of traps and the way on must stay plain to see.
    if (!far(at, [...room.traps, ...stairs], reach + tile)) continue;
    if (!far(at, found.fog, BANK_RADIUS * 1.6)) continue;
    found.fog.push({ ...at, radius: BANK_RADIUS, phase: roll(c, r, 33) * 100 });
  }

  const { flyers } = life;
  if (flyers?.frame === "moth") {
    for (const [i, { flame, rise }] of lights.entries()) {
      if (inArena(flame, tile) || roll(i, 1, 20) >= 0.55 || !far(flame, finds, 2 * tile)) continue;
      const many = roll(i, 1, 21) < 0.4 ? 2 : 1;
      for (let n = 0; n < many; n++) {
        const phase = roll(i, n, 22) * 100;
        found.flyers.push({ ...flyers, ...flame, rise: rise + 22, roam: 9, phase });
      }
    }
  } else if (flyers) {
    for (const [c, r] of squares(BANK)) {
      if (roll(c, r, 23) >= 0.5) continue;
      const [column, row] = within(c, r, BANK, 24);
      const at = middle(column, row);
      if (!isOpen(column, row) || inArena(at, tile * 2) || !clear(at, 2)) continue;
      const phase = roll(c, r, 26) * 100;
      found.flyers.push({ ...flyers, ...at, rise: 34, roam: 26, phase });
    }
  }
  for (const [i, { flame, rise }] of lights.entries()) {
    if (inArena(flame, tile)) continue;
    for (let n = 0; n < (life.dust ?? 0); n++) {
      const phase = roll(i, n, 27) * 100;
      const angle = roll(i, n, 28) * Math.PI * 2;
      const at = { x: flame.x + 22 * Math.cos(angle), y: flame.y + 22 * Math.sin(angle) };
      if (!far(at, finds, 2 * tile)) continue;
      found.flyers.push({ ...at, frame: "dust", tint: DUST, rise: rise + 10, roam: 20, phase });
    }
  }
  return found;
}

const inside = (room: Room, { x, y }: Point): boolean =>
  x > 0 && y > 0 && x < room.width && y < room.height;

/** The foot of the nearest wall straight ahead in any of the four directions. */
function denNear(
  isOpen: (c: number, r: number) => boolean,
  column: number,
  row: number,
  tile: number,
): Point | undefined {
  for (let away = 1; away <= DEN_REACH; away++) {
    for (const [dx, dy] of SIDES) {
      if (isOpen(column + dx * away, row + dy * away)) continue;
      const reach = (away - 0.5) * tile - 3;
      return { x: (column + 0.5) * tile + dx * reach, y: (row + 0.5) * tile + dy * reach };
    }
  }
  return undefined;
}

/** Where something that flies is, `seconds` into the game: rounds that never quite repeat. */
export function flyerAt(flyer: Flyer, seconds: number): Point & { z: number } {
  const t = seconds + flyer.phase;
  const hurry = { moth: 2.6, butterfly: 1, firefly: 0.45, dust: 0.16 }[flyer.frame];
  const wave = (rate: number, shift: number): number =>
    0.65 * Math.sin(t * hurry * rate + shift) + 0.35 * Math.sin(t * hurry * rate * 2.3 + shift * 2);
  return {
    x: flyer.x + flyer.roam * wave(1, 0),
    y: flyer.y + flyer.roam * wave(0.83, 1.7),
    z: flyer.rise + (flyer.frame === "dust" ? 40 : 13) * wave(1.31, 0.6),
  };
}

/** Seconds from one breath to the next, and how long its cloud is seen. */
export const BREATH = { every: 3.4, seen: 1.5 };

/** How far the cloud of a hero's breath has gone, 0 to 1; undefined between two breaths. */
export function breathAt(slot: number, seconds: number): number | undefined {
  // Each in its own time, so that a party does not puff like one engine.
  const t = (seconds + slot * 0.77) % BREATH.every;
  return t < BREATH.seen ? t / BREATH.seen : undefined;
}

/**
 * How a bank of fog lies `seconds` into the game: it drifts, thins out and thickens again. Two
 * swathes that pass through each other make its shape change.
 */
export function fogAt(bank: Bank, swathe: 0 | 1, seconds: number): Point & { density: number } {
  const t = (swathe ? -0.21 : 0.16) * seconds + bank.phase * (swathe + 1);
  return {
    x: bank.x + FOG_DRIFT * Math.sin(t),
    y: bank.y + FOG_DRIFT * Math.sin(t * 0.7 + 2),
    density: 0.7 + 0.3 * Math.sin(t * 1.3 + 1),
  };
}
