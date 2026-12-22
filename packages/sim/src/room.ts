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
}

export interface Room {
  /** Size in world units. */
  width: number;
  height: number;
  /** Tiles per row and column; 0 in a room without walls. */
  columns: number;
  rows: number;
  /** Row by row. */
  solid: readonly boolean[];
  /** Where heroes appear. */
  spawn: Point;
  exit: Point | undefined;
  packs: readonly PackSpot[];
}

/** A rectangle without walls, packs or exit. */
export function openRoom(width: number, height: number): Room {
  return {
    width,
    height,
    columns: 0,
    rows: 0,
    solid: [],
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
    solid,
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

export function isSolidAt(room: Room, x: number, y: number): boolean {
  return isSolidTile(room, Math.floor(x / TILE_SIZE), Math.floor(y / TILE_SIZE));
}

/**
 * Where a circle that wants to be at (x, y) ends up: inside the room and out of the walls.
 * Callers move in steps smaller than the radius, so nothing passes through a wall.
 */
export function collide(room: Room, x: number, y: number, radius: number): Point {
  let px = Math.min(Math.max(x, radius), room.width - radius);
  let py = Math.min(Math.max(y, radius), room.height - radius);
  if (room.columns === 0) return { x: px, y: py };
  // The deepest overlap first: a flat wall of tiles then pushes straight out, never snags.
  for (let pass = 0; pass < 4; pass++) {
    let best = radius - 1e-7;
    let push: Point | undefined;
    const last = { column: Math.floor((px + radius) / TILE_SIZE), row: (py + radius) / TILE_SIZE };
    for (let row = Math.floor((py - radius) / TILE_SIZE); row <= Math.floor(last.row); row++) {
      for (let c = Math.floor((px - radius) / TILE_SIZE); c <= last.column; c++) {
        if (!isSolidTile(room, c, row)) continue;
        const nx = Math.min(Math.max(px, c * TILE_SIZE), (c + 1) * TILE_SIZE);
        const ny = Math.min(Math.max(py, row * TILE_SIZE), (row + 1) * TILE_SIZE);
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

/** Whether no wall stands between two points. */
export function lineOfSight(room: Room, from: Point, to: Point): boolean {
  if (room.columns === 0) return true;
  const steps = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / (TILE_SIZE / 4));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    if (isSolidAt(room, from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t)) return false;
  }
  return true;
}

/** Steps to `target` from every floor tile; -1 where there is no way. */
export function distanceMap(room: Room, target: Point): Int32Array {
  const distance = new Int32Array(room.columns * room.rows).fill(-1);
  const toColumn = Math.floor(target.x / TILE_SIZE);
  const toRow = Math.floor(target.y / TILE_SIZE);
  // Outside the room there is no way; the index would wrap into another row.
  if (toColumn < 0 || toRow < 0 || toColumn >= room.columns || toRow >= room.rows) return distance;
  const start = toRow * room.columns + toColumn;
  distance[start] = 0;
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const tile = queue[head]!;
    const column = tile % room.columns;
    const row = (tile - column) / room.columns;
    for (const [c, r] of neighbours(column, row)) {
      const next = r * room.columns + c;
      if (isSolidTile(room, c, r) || distance[next] !== -1) continue;
      distance[next] = distance[tile]! + 1;
      queue.push(next);
    }
  }
  return distance;
}

/** The centre of the neighbouring tile one step closer to the map's target, if any. */
export function nextStep(room: Room, map: Int32Array, from: Point): Point | undefined {
  const column = Math.floor(from.x / TILE_SIZE);
  const row = Math.floor(from.y / TILE_SIZE);
  let best = map[row * room.columns + column] ?? -1;
  let step: Point | undefined;
  for (const [c, r] of neighbours(column, row)) {
    if (isSolidTile(room, c, r)) continue;
    const distance = map[r * room.columns + c]!;
    if (distance === -1 || (best !== -1 && distance >= best)) continue;
    best = distance;
    step = { x: (c + 0.5) * TILE_SIZE, y: (r + 0.5) * TILE_SIZE };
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

/** The first hand-built room: four packs between the spawn (south-west) and the exit. */
export const FIRST_ROOM: Room = parseRoom([
  "############################################",
  "#.............#............................#",
  "#.............#............................#",
  "#.............#............................#",
  "#.............#.........................E..#",
  "#.............#...................B........#",
  "#.......S.....#............................#",
  "#.............#......##....................#",
  "#.....##.............##....................#",
  "#.....##................B.....#####....#####",
  "#.............................#............#",
  "#.............................#............#",
  "#.............#......##....................#",
  "#.............#......##....................#",
  "#.............#......................##....#",
  "#.....##......#...............#......##....#",
  "#.....##......#...............#............#",
  "#.............#...............#............#",
  "#.............######....#######............#",
  "#..........................................#",
  "#..........................................#",
  "#..........................................#",
  "#........##.......................##.......#",
  "#........##................S......##.......#",
  "#..........................................#",
  "#....H.....................................#",
  "#.................................##.......#",
  "#.................................##.......#",
  "#..........................................#",
  "############################################",
]);
