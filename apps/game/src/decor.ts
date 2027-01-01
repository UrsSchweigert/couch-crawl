/**
 * What decorates a floor, and where: which picture each tile and wall shows, fires, things on
 * walls and on the ground. All of it follows from the walls and the floor's seed, so everybody
 * sees the same room. It never stops anybody and knows nothing of the simulation. No Phaser.
 */
import type { Point, Room } from "@couch-crawl/sim";
import { placeLook } from "./places";
import { isDrawn, landmarkCells, wallMask } from "./wallShape";

/** The floor's picture repeats after this many tiles each way. */
const FLOOR_PATCH = 5;
/** The masonry of a long wall repeats after this many cells; two looks share its joints. */
const WALL_RUN = 8;
/** The floor generator's sections: doorways are in the middle of their sides. */
const SECTION = 16;
/** World units from the middle of a wall to its face. */
const WALL_FACE = 4;
const ALONG_X = 1 | 2;
const ALONG_Y = 4 | 8;
/** A corner at the back of a room: its walls go on towards the viewer. */
const BACK_CORNER = 1 | 4;

/** The wall whose face is seen runs along this axis. */
type Axis = "x" | "y";

export interface Fire extends Point {
  /** `slag`: melt that shines, with nothing that burns. */
  kind: "brazier" | "torch" | "slag";
  /** Pixels from the ground point up to the foot of the flame. */
  rise: number;
  flame: Point;
  axis?: Axis;
  /** The wall it hangs on. */
  cell?: number;
}

export interface Decoration extends Point {
  frame: string;
  /** Lies on the floor, under every figure. */
  flat: boolean;
  /** Hangs on this wall, and fades with it. */
  cell?: number;
}

/** 0 to 1, the same for the same place, floor and purpose. */
export function chance(room: Room, column: number, row: number, purpose: number): number {
  let h = (room.seed ?? 0) ^ Math.imul(purpose + 1, 0x9e3779b1);
  for (const value of [column, row]) {
    h = Math.imul(h ^ (value + 0x7f4a7c15), 0x85ebca6b);
    h ^= h >>> 13;
  }
  h = Math.imul(h, 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Undefined only from an empty list. */
const pick = <T>(from: readonly T[], at: number): T => from[Math.floor(at * from.length)]!;

export function floorFrame(tileColumn: number, tileRow: number): string {
  return `floor${tileColumn % FLOOR_PATCH}${tileRow % FLOOR_PATCH}`;
}

/** Brightness of a floor tile: slow changes across the floor hide that its picture repeats. */
export function floorShade(room: Room, tileColumn: number, tileRow: number): number {
  const size = 3;
  const [c, r] = [tileColumn / size, tileRow / size];
  const [c0, r0] = [Math.floor(c), Math.floor(r)];
  const smooth = (t: number): number => t * t * (3 - 2 * t);
  const [u, v] = [smooth(c - c0), smooth(r - r0)];
  const at = (dc: number, dr: number): number => chance(room, c0 + dc, r0 + dr, 1);
  const top = at(0, 0) * (1 - u) + at(1, 0) * u;
  const bottom = at(0, 1) * (1 - u) + at(1, 1) * u;
  return 0.72 + 0.28 * (top * (1 - v) + bottom * v);
}

/** One that stands alone: in some corners of a chamber a landmark of the place instead. */
function pillarFrame(room: Room, column: number, row: number): string {
  const { pillar } = placeLook(room.level);
  // One in the middle of a side belongs to a row.
  if (!pillar || !room.level || column % SECTION === SECTION / 2) return "pillar";
  const [c, r] = [Math.floor(column / SECTION), Math.floor(row / SECTION)];
  const corner = (column % SECTION > SECTION / 2 ? 1 : 0) + (row % SECTION > SECTION / 2 ? 2 : 0);
  // Counted round the chamber, so that two stand across from each other.
  const turn = Math.floor(chance(room, c, r, 20) * 4);
  const step = 4 / pillar.share;
  return ([0, 1, 3, 2][corner]! + turn) % step === 0 ? pillar.frame : "pillar";
}

/** The picture of the wall on a cell. */
export function wallFrame(
  room: Room,
  column: number,
  row: number,
  doorCells: ReadonlySet<number>,
): string {
  const mask = wallMask(room, column, row, doorCells);
  if (mask === 0) return pillarFrame(room, column, row);
  // Above ground the walls have come down to all heights; only corners and ends still stand.
  const kind = room.level === 0 ? "ruin" : "wall";
  if (mask !== ALONG_X && mask !== ALONG_Y) return `${kind}${mask}`;
  const alongX = mask === ALONG_X;
  const cell = row * room.columns + column;
  const step = alongX ? 1 : room.columns;
  const axis = alongX ? "x" : "y";
  if (doorCells.has(cell + step)) return `jamb${axis}0`;
  if (doorCells.has(cell - step)) return `jamb${axis}1`;
  const [along, across] = alongX ? [column, row] : [row, column];
  if (room.level === 0) return `ruin${axis}${along % WALL_RUN}`;
  const run = Math.floor(along / WALL_RUN);
  return `wall${axis}${along % WALL_RUN}${chance(room, run, across, alongX ? 2 : 3) < 0.5 ? "a" : "b"}`;
}

export interface Face extends Point {
  column: number;
  row: number;
  axis: Axis;
  /** Cells along the wall. */
  along: number;
}

/** Straight pieces of wall whose face the viewer sees, away from corners and doors. */
export function faces(room: Room, isOpen: (c: number, r: number) => boolean): Face[] {
  const doorCells = new Set(room.doors.flatMap((door) => door.cells));
  const found: Face[] = [];
  const straight = (c: number, r: number, mask: number): boolean =>
    isDrawn(room, c, r) && wallMask(room, c, r, doorCells) === mask;
  for (let row = 0; row < room.rows; row++) {
    for (let column = 0; column < room.columns; column++) {
      if (!room.walls[row * room.columns + column]) continue;
      for (const axis of ["x", "y"] as const) {
        const [dx, dy] = axis === "x" ? [1, 0] : [0, 1];
        const mask = axis === "x" ? ALONG_X : ALONG_Y;
        const whole = [-1, 0, 1].every(
          (i) =>
            straight(column + i * dx, row + i * dy, mask) &&
            isOpen(column + i * dx + dy, row + i * dy + dx),
        );
        if (!whole) continue;
        const x = (column + 0.5) * room.tile;
        const y = (row + 0.5) * room.tile;
        if (room.doors.some((d) => Math.hypot(d.x - x, d.y - y) < room.tile * 2.6)) continue;
        found.push({ column, row, axis, x, y, along: axis === "x" ? column : row });
      }
    }
  }
  return found;
}

export const openIn =
  (room: Room) =>
  (c: number, r: number): boolean =>
    c >= 0 && r >= 0 && c < room.columns && r < room.rows && !room.walls[r * room.columns + c];

export const far = (from: Point, others: readonly Point[], distance: number): boolean =>
  others.every((o) => (o.x - from.x) ** 2 + (o.y - from.y) ** 2 >= distance * distance);

/** A place in front of a wall's face, `out` units from the middle of the wall. */
export const before = (face: Face, out: number, along = 0): Point =>
  face.axis === "x"
    ? { x: face.x + along, y: face.y + out }
    : { x: face.x + out, y: face.y + along };

/** Braziers in two opposite corners of most chambers, and torches on the walls between. */
export function fires(room: Room): Fire[] {
  const found: Fire[] = [];
  // Above ground it is day.
  if (room.level === 0) return found;
  const isOpen = openIn(room);
  const marks = landmarkCells(room);
  const solid = (c: number, r: number): boolean =>
    !isOpen(c, r) && !marks.has(r * room.columns + c) && !room.slag?.[r * room.columns + c];
  const { lamp } = placeLook(room.level);
  for (let r = 2; r < room.rows - 2; r++) {
    for (let c = 2; c < room.columns - 2; c++) {
      if (solid(c, r)) continue;
      const corner =
        (solid(c - 1, r) && solid(c, r - 1) && !solid(c + 4, r) && !solid(c, r + 4)) ||
        (solid(c + 1, r) && solid(c, r + 1) && !solid(c - 4, r) && !solid(c, r - 4));
      if (!corner) continue;
      // A step out of the corner, or the walls would hide its foot.
      const inward = solid(c - 1, r) ? 1.5 : -0.5;
      const at = { x: (c + inward) * room.tile, y: (r + inward) * room.tile };
      if (!far(at, room.landmarks ?? [], room.tile * 3.5)) continue;
      // Nor in the melt.
      if (room.slag && !isOpen(Math.floor(c + inward), Math.floor(r + inward))) continue;
      // Nor where it would hide a lamp or stone of the secret.
      if (!far(at, room.secret?.spots ?? [], room.tile * 3.5)) continue;
      // Not in front of a door.
      if (!far(at, room.doors, room.tile * 4) || !far(at, found, room.tile * 9)) continue;
      found.push({ ...at, kind: "brazier", rise: 50, flame: at });
    }
  }
  for (const face of lamp?.alone ? [] : faces(room, isOpen)) {
    const place = face.along % SECTION;
    if (place !== 4 && place !== 12) continue;
    if (!far(face, found, room.tile * 7.5)) continue;
    const cell = face.row * room.columns + face.column;
    const { x, y, axis } = face;
    found.push({ x, y, axis, cell, kind: "torch", rise: 64, flame: before(face, 9) });
  }
  return found;
}

/** The large flat pieces, one in a chamber at most: in the open, away from all one must see. */
function spreads(
  room: Room,
  isOpen: (c: number, r: number) => boolean,
  things: readonly Point[],
): Decoration[] {
  const { tile, arena, secret, shrines = [] } = room;
  const { spread } = placeLook(room.level);
  if (!spread) return [];
  const stairs = [room.exit, room.up].filter((at) => at !== undefined);
  const found: Decoration[] = [];
  for (let row = 0; row < room.rows; row += SECTION) {
    for (let column = 0; column < room.columns; column += SECTION) {
      if (chance(room, column, row, 21) >= spread.often) continue;
      const c = column + 4 + Math.floor(chance(room, column, row, 22) * 9);
      const r = row + 4 + Math.floor(chance(room, column, row, 23) * 9);
      const open = [-2, -1, 0, 1, 2].every((dc) =>
        [-2, -1, 0, 1, 2].every((dr) => isOpen(c + dc, r + dr)),
      );
      const at = { x: (c + 0.5) * tile, y: (r + 0.5) * tile };
      const inArena =
        arena && Math.max(Math.abs(at.x - arena.x), Math.abs(at.y - arena.y)) < arena.half;
      if (!open || inArena || !far(at, stairs, tile * 5) || !far(at, things, tile * 3)) continue;
      if (!far(at, [...shrines, ...(secret?.spots ?? [])], tile * 3)) continue;
      if (!far(at, [...room.containers, ...room.traps], tile * 3)) continue;
      found.push({ ...at, frame: spread.frame, flat: true });
    }
  }
  return found;
}

/** One thing at most lies in each square of this many cells. */
const LITTER_STEP = 4;

export function decorations(room: Room, lights: readonly Fire[]): Decoration[] {
  const found: Decoration[] = [];
  const isOpen = openIn(room);
  const { tile } = room;
  const look = placeLook(room.level);
  const seen = faces(room, isOpen);

  const hung: Point[] = [];
  const braziers = lights.filter((l) => l.kind === "brazier");
  for (const face of seen) {
    const { column, row, axis } = face;
    const cell = row * room.columns + column;
    if (look.wallRow) {
      if (face.along % 3 === 0 && !lights.some((l) => l.cell === cell)) {
        found.push({ x: face.x, y: face.y, frame: `${look.wallRow}${axis}`, flat: false, cell });
      }
    } else if (chance(room, column, row, 4) < 0.22 && far(face, [...hung, ...lights], tile * 2.5)) {
      const frame = `${pick(look.onWalls, chance(room, column, row, 5))}${axis}`;
      found.push({ x: face.x, y: face.y, frame, flat: false, cell });
      hung.push(face);
    }
    // Things are put away in corners rather than along the middle of a wall.
    const inCorner = [2, 3, -2, -3].some((i) =>
      axis === "x" ? !isOpen(column + i, row + 1) : !isOpen(column + 1, row + i),
    );
    if (chance(room, column, row, 6) >= (inCorner ? 0.5 : 0.05)) continue;
    const fitting = look.standing.filter((s) => !s.alongX || axis === "x");
    if (fitting.length === 0) continue;
    const thing = pick(fitting, chance(room, column, row, 7));
    const at = before(face, WALL_FACE + thing.out, (chance(room, column, row, 8) - 0.5) * 5);
    if (!far(at, braziers, tile * 1.2) || !far(at, room.doors, tile * 3.5)) continue;
    found.push({ ...at, frame: thing.frame, flat: false });
  }

  const doorCells = new Set(room.doors.flatMap((door) => door.cells));
  for (let row = 0; look.cobwebs && row < room.rows; row++) {
    for (let column = 0; column < room.columns; column++) {
      if (!isDrawn(room, column, row) || !isOpen(column + 1, row + 1)) continue;
      if (wallMask(room, column, row, doorCells) !== BACK_CORNER) continue;
      if (chance(room, column, row, 9) >= 0.65) continue;
      const cell = row * room.columns + column;
      const at = { x: (column + 0.5) * tile, y: (row + 0.5) * tile };
      found.push({ ...at, frame: "cobweb", flat: false, cell });
    }
  }

  const upright = found.filter((d) => d.cell === undefined);
  const clear = [...braziers, ...upright, ...room.doors];
  const laid = spreads(room, isOpen, clear);
  found.push(...laid);
  for (let row = 0; row < room.rows; row += LITTER_STEP) {
    for (let column = 0; column < room.columns; column += LITTER_STEP) {
      if (chance(room, column, row, 10) >= 0.6) continue;
      const c = column + Math.floor(chance(room, column, row, 11) * LITTER_STEP);
      const r = row + Math.floor(chance(room, column, row, 12) * LITTER_STEP);
      let walls = 0;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) if (!isOpen(c + dc, r + dr)) walls++;
      }
      if (!isOpen(c, r)) continue;
      const at = { x: (c + 0.5) * tile, y: (r + 0.5) * tile };
      if (!far(at, clear, tile * 1.6) || !far(at, laid, tile * 2)) continue;
      const kinds = walls > 0 ? look.byWalls : look.lying;
      if (kinds.length === 0) continue;
      found.push({ ...at, frame: pick(kinds, chance(room, column, row, 13)), flat: true });
    }
  }
  // Nothing lies or stands where a barrel, a crate, a trap, a staircase or a secret is.
  const taken = [...room.containers, ...room.traps];
  const stairs = [room.exit, room.up].filter((at) => at !== undefined);
  const { spots = [], chest, cells = [] } = room.secret ?? {};
  const hidden = chest ? [...spots, chest] : spots;
  return found.filter((d) =>
    d.cell !== undefined
      ? !cells.includes(d.cell)
      : far(d, taken, tile * 1.6) && far(d, stairs, tile * 2.6) && far(d, hidden, tile * 2.2),
  );
}
