/**
 * Rooms: walls, collision, sight and the way around corners. A room is a grid of square
 * tiles, or nothing but its bounds. Pure data and functions, shared by server and client.
 */

/** World units per tile side. */
export const TILE_SIZE = 40;

export interface Point {
  x: number;
  y: number;
}

export interface PackSpot extends Point {
  kind: "swarm" | "heavy";
  /** Led by an elite: the small one, the one that throws or the big one of the place. */
  elite?: 1 | 2 | 3;
}

/** Where a boss sleeps: a square around its middle. */
export interface Arena extends Point {
  /** From the middle to each side. */
  half: number;
  /** Who sleeps there, by `EnemyType`: one on floors 1 to 10. */
  bosses: readonly number[];
}

export interface Container extends Point {
  kind: "barrel" | "crate";
  /** Marked with chalk: part of the floor's secret, and nothing is in it (secrets.ts). */
  chalk?: boolean;
}

export type SecretKind = "wall" | "stones" | "lamps" | "barrels";

export interface Secret {
  kind: SecretKind;
  /** The middle of the chamber it is in, or starts from. */
  chamber: Point;
  /** Stones or lamps. */
  spots: Point[];
  /** By stone: its dots, 1 to 4. */
  order: number[];
  /** The chalk barrels, by index of the room's containers. */
  containers: number[];
  /** A hollow wall: the pale cells that fall in, and the chest behind them. */
  cells?: number[];
  chest?: Point;
}

/** Where a door's leaf stands: from its hinge to its free end, closed or swung open. */
export function doorLeaf(room: Room, door: Door, open: boolean): { hinge: Point; end: Point } {
  const [first, second] = [door.cells[0]!, door.cells[1]!];
  const alongX = second - first === 1;
  const column = first % room.columns;
  const row = Math.floor(first / room.columns);
  const hinge = {
    x: (column + (alongX ? 0 : 0.5)) * room.tile,
    y: (row + (alongX ? 0.5 : 0)) * room.tile,
  };
  const length = door.cells.length * room.tile;
  // It swings a quarter turn: from along the doorway to along the jamb.
  const towardsX = alongX !== open;
  return {
    hinge,
    end: { x: hinge.x + (towardsX ? length : 0), y: hinge.y + (towardsX ? 0 : length) },
  };
}

/** Solid until a hero comes to it; x and y are its middle. */
export interface Door extends Point {
  cells: readonly number[];
}

export interface ShrineSpot extends Point {
  /** Which shrine (shrines.ts). */
  type: number;
}

/** The people of the village on floor 0. They stand before their huts and talk (docs/specs/village.md). */
export const VILLAGERS = [
  "tallow",
  "mayor",
  "innkeeper",
  "gardener",
  "icecutter",
  "child",
] as const;
export type Villager = (typeof VILLAGERS)[number];

/** What stands in the village. `green` has no picture: grass that nobody gets to, between huts. */
export type VillageThing =
  | "hutLong"
  | "hutInn"
  | "hutRound"
  | "hutLamps"
  | "hutGable"
  | "hutBacky"
  | "lampPost"
  | "well"
  | "barrow"
  | "fencex"
  | "fencey"
  | "washing"
  | "green";

/** The large things that fill whole cells; the client has a picture of each name. */
export type LandmarkKind =
  | "cask"
  | "stall"
  | "tableShrooms"
  | "bedx0"
  | "bedx1"
  | "bedy0"
  | "bedy1"
  | "castingBed"
  | VillageThing
  | Villager;

export const isVillager = (kind: LandmarkKind): kind is Villager =>
  (VILLAGERS as readonly string[]).includes(kind);

/** x and y are its middle; `along` is the way one walks over it. */
export interface Bridge extends Point {
  along: "x" | "y";
}

/** x and y are its middle. Its cells are walls to everybody. */
export interface Landmark extends Point {
  kind: LandmarkKind;
  cells: readonly number[];
}

export interface Room {
  /** Size in world units. */
  width: number;
  height: number;
  /** Tiles per row and column; 0 in a room without walls. */
  columns: number;
  rows: number;
  /** World units per cell of the grid. */
  tile: number;
  /** Row by row: walls and closed doors. A world works on its own copy. */
  solid: boolean[];
  /** The walls alone: where a hero can get to, since heroes open doors. */
  walls: readonly boolean[];
  /**
   * Cells of molten slag, in the Foundry only: `solid` and `walls` have them too, since nobody walks
   * there, but everybody sees, shoots and throws across them.
   */
  slag?: readonly boolean[];
  /** Iron plates over a runnel of slag: a gap in it, two cells wide. */
  bridges?: readonly Bridge[];
  /** What is drawn on some of the wall cells instead of wall. */
  landmarks?: readonly Landmark[];
  /** The middle of the low stage in the yard, which anybody can walk on. The host starts there. */
  stage?: Point;
  doors: readonly Door[];
  containers: readonly Container[];
  /** The middles of the trap plates. */
  traps: readonly Point[];
  /** Set on generated floors: what they were generated from. */
  seed?: number;
  /** Where heroes appear. */
  spawn: Point;
  /** 0 is the surface; undefined for test rooms and hand maps. */
  level?: number;
  /** The stairs back up. */
  up?: Point;
  exit: Point | undefined;
  packs: readonly PackSpot[];
  arena?: Arena;
  secret?: Secret;
  /** Places for shrines, the first ones used first. */
  shrines?: ShrineSpot[];
}

/** A rectangle without walls, packs or exit. */
export function openRoom(width: number, height: number): Room {
  return {
    width,
    height,
    columns: 0,
    rows: 0,
    tile: TILE_SIZE,
    solid: [],
    walls: [],
    doors: [],
    containers: [],
    traps: [],
    spawn: { x: width / 2, y: height / 2 },
    exit: undefined,
    packs: [],
  };
}

/**
 * Reads a text map: `#` wall, `.` floor, `H` hero spawn, `E` exit, `S` swarm pack,
 * `B` heavy pack. All lines have the same length.
 */
export function parseRoom(lines: readonly string[]): Room {
  const columns = lines[0]?.length ?? 0;
  const rows = lines.length;
  const solid: boolean[] = [];
  const packs: PackSpot[] = [];
  let spawn: Point | undefined;
  let exit: Point | undefined;
  lines.forEach((line, row) => {
    if (line.length !== columns) throw new Error(`room row ${row} has the wrong length`);
    [...line].forEach((char, column) => {
      const centre = { x: (column + 0.5) * TILE_SIZE, y: (row + 0.5) * TILE_SIZE };
      solid.push(char === "#");
      if (char === "H") spawn = centre;
      else if (char === "E") exit = centre;
      else if (char === "S") packs.push({ ...centre, kind: "swarm" });
      else if (char === "B") packs.push({ ...centre, kind: "heavy" });
      else if (char !== "#" && char !== ".") throw new Error(`unknown room tile "${char}"`);
    });
  });
  if (!spawn) throw new Error("room without a hero spawn");
  return {
    width: columns * TILE_SIZE,
    height: rows * TILE_SIZE,
    columns,
    rows,
    tile: TILE_SIZE,
    solid,
    walls: solid.slice(),
    doors: [],
    containers: [],
    traps: [],
    spawn,
    exit,
    packs,
  };
}

/** True outside the grid; a room without a grid has no solid tiles. */
export function isSolidTile(room: Room, column: number, row: number): boolean {
  if (room.columns === 0) return false;
  if (column < 0 || row < 0 || column >= room.columns || row >= room.rows) return true;
  return room.solid[row * room.columns + column]!;
}

/** The boss of an arena that has only one: just those are introduced and announced by their name. */
export const loneBoss = (arena: Arena | undefined): number | undefined =>
  arena?.bosses.length === 1 ? arena.bosses[0] : undefined;

export const inArena = (arena: Arena, at: Point): boolean =>
  Math.abs(at.x - arena.x) <= arena.half && Math.abs(at.y - arena.y) <= arena.half;

export function isSolidAt(room: Room, x: number, y: number): boolean {
  return isSolidTile(room, Math.floor(x / room.tile), Math.floor(y / room.tile));
}

/** The same for eyes, light and whatever flies: slag stops nobody's. */
export function blocksSight(room: Room, x: number, y: number): boolean {
  if (!isSolidAt(room, x, y)) return false;
  if (!room.slag) return true;
  const cell = Math.floor(y / room.tile) * room.columns + Math.floor(x / room.tile);
  return !room.slag[cell];
}

/**
 * Where a circle that wants to be at (x, y) ends up: inside the room and out of the walls.
 * Callers move in steps smaller than the radius, so nothing passes through a wall.
 */
export function collide(room: Room, x: number, y: number, radius: number): Point {
  let px = Math.min(Math.max(x, radius), room.width - radius);
  let py = Math.min(Math.max(y, radius), room.height - radius);
  if (room.columns === 0) return { x: px, y: py };
  const size = room.tile;
  // The deepest overlap first: a flat wall of tiles then pushes straight out, never snags.
  for (let pass = 0; pass < 4; pass++) {
    let best = radius - 1e-7;
    let push: Point | undefined;
    const last = { column: Math.floor((px + radius) / size), row: (py + radius) / size };
    for (let row = Math.floor((py - radius) / size); row <= Math.floor(last.row); row++) {
      for (let c = Math.floor((px - radius) / size); c <= last.column; c++) {
        if (!isSolidTile(room, c, row)) continue;
        const nx = Math.min(Math.max(px, c * size), (c + 1) * size);
        const ny = Math.min(Math.max(py, row * size), (row + 1) * size);
        const distance = Math.hypot(px - nx, py - ny);
        if (distance >= best) continue;
        best = distance;
        push =
          distance > 0
            ? { x: nx + ((px - nx) / distance) * radius, y: ny + ((py - ny) / distance) * radius }
            : { x: px, y: py };
      }
    }
    if (!push) break;
    px = push.x;
    py = push.y;
  }
  return { x: px, y: py };
}

function clearLine(
  room: Room,
  from: Point,
  to: Point,
  blocked: (room: Room, x: number, y: number) => boolean,
): boolean {
  if (room.columns === 0) return true;
  const steps = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / (room.tile / 4));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    if (blocked(room, from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t)) return false;
  }
  return true;
}

/** Whether no wall stands between two points. */
export const lineOfSight = (room: Room, from: Point, to: Point): boolean =>
  clearLine(room, from, to, blocksSight);
/** Whether one can also walk from one to the other in a straight line: no slag either. */
export const openWay = (room: Room, from: Point, to: Point): boolean =>
  clearLine(room, from, to, isSolidAt);

/** Steps to `target` from every floor cell up to `reach` steps away; -1 elsewhere. */
export function distanceMap(room: Room, target: Point, reach = Infinity): Int32Array {
  const distance = new Int32Array(room.columns * room.rows).fill(-1);
  const toColumn = Math.floor(target.x / room.tile);
  const toRow = Math.floor(target.y / room.tile);
  // Outside the room there is no way; the index would wrap into another row.
  if (toColumn < 0 || toRow < 0 || toColumn >= room.columns || toRow >= room.rows) return distance;
  const { columns, rows, solid } = room;
  const start = toRow * columns + toColumn;
  distance[start] = 0;
  // Plain numbers all through: this runs for many a hero in every tick, over a large floor.
  const queue = new Int32Array(distance.length);
  queue[0] = start;
  let count = 1;
  for (let head = 0; head < count; head++) {
    const tile = queue[head]!;
    const steps = distance[tile]! + 1;
    if (steps > reach) break;
    const column = tile % columns;
    for (let side = 0; side < 4; side++) {
      let next: number;
      if (side === 0) next = column + 1 < columns ? tile + 1 : tile;
      else if (side === 1) next = column > 0 ? tile - 1 : tile;
      else if (side === 2) next = tile + columns < columns * rows ? tile + columns : tile;
      else next = tile >= columns ? tile - columns : tile;
      if (solid[next] || distance[next] !== -1) continue;
      distance[next] = steps;
      queue[count++] = next;
    }
  }
  return distance;
}

/** The centre of the neighbouring cell one step closer to the map's target, if any. */
export function nextStep(room: Room, map: Int32Array, from: Point): Point | undefined {
  const column = Math.floor(from.x / room.tile);
  const row = Math.floor(from.y / room.tile);
  let best = map[row * room.columns + column] ?? -1;
  let step: Point | undefined;
  for (const [c, r] of neighbours(column, row)) {
    if (isSolidTile(room, c, r)) continue;
    const distance = map[r * room.columns + c]!;
    if (distance === -1 || (best !== -1 && distance >= best)) continue;
    best = distance;
    step = { x: (c + 0.5) * room.tile, y: (r + 0.5) * room.tile };
  }
  return step;
}

function neighbours(column: number, row: number): [number, number][] {
  return [
    [column + 1, row],
    [column - 1, row],
    [column, row + 1],
    [column, row - 1],
  ];
}

/** The room with the hollow wall fallen in, as new arrays: whoever built on the walls looks again. */
export function openSecret(room: Room): Room {
  const cells = room.secret?.cells;
  if (!cells || !room.walls[cells[0]!]) return room;
  const [walls, solid] = [room.walls.slice(), room.solid.slice()];
  for (const cell of cells) walls[cell] = solid[cell] = false;
  return { ...room, walls, solid };
}
