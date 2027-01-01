/** Which wall piece stands on a cell, from the walls and doors around it. No Phaser. */
import type { Landmark, Room } from "@couch-crawl/sim";

const known = new WeakMap<readonly Landmark[], ReadonlySet<number>>();

/** The cells that landmarks fill: walls to the simulation, but none to the eye. */
export function landmarkCells({ landmarks }: Room): ReadonlySet<number> {
  if (!landmarks) return NONE;
  let cells = known.get(landmarks);
  if (!cells) known.set(landmarks, (cells = new Set(landmarks.flatMap((mark) => mark.cells))));
  return cells;
}
const NONE: ReadonlySet<number> = new Set();

const open = (room: Room, c: number, r: number): boolean =>
  c >= 0 &&
  r >= 0 &&
  c < room.columns &&
  r < room.rows &&
  // There is floor under a landmark, and the wall behind it is seen; melt lies as low as the floor.
  (!room.walls[r * room.columns + c] ||
    !!room.slag?.[r * room.columns + c] ||
    landmarkCells(room).has(r * room.columns + c));

/** A wall or door cell that borders a floor, also only by a corner. */
function faced(room: Room, c: number, r: number): boolean {
  if (c < 0 || r < 0 || c >= room.columns || r >= room.rows) return false;
  const cell = r * room.columns + c;
  if (!room.walls[cell] || room.slag?.[cell] || landmarkCells(room).has(cell)) return false;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) if (open(room, c + dx, r + dy)) return true;
  }
  return false;
}

/**
 * The sides a wall goes on to: 1 for +x, 2 for -x, 4 for +y, 8 for -y. Two walls join only
 * if a floor runs along the joint, so that walls lying side by side get no rungs between.
 */
export function wallMask(room: Room, c: number, r: number, doorCells: ReadonlySet<number>): number {
  let mask = 0;
  [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ].forEach(([dx, dy], bit) => {
    const [nc, nr] = [c + dx!, r + dy!];
    if (doorCells.has(nr * room.columns + nc)) mask |= 1 << bit;
    if (!faced(room, nc, nr)) return;
    const [sx, sy] = [Math.abs(dy!), Math.abs(dx!)];
    const alongside = [
      [c, r],
      [nc, nr],
    ].some(([x, y]) => open(room, x! + sx, y! + sy) || open(room, x! - sx, y! - sy));
    if (alongside) mask |= 1 << bit;
  });
  return mask;
}

/** Whether a wall cell is drawn at all. */
export const isDrawn = faced;
