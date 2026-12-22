/** Which wall piece stands on a cell, from the walls and doors around it. No Phaser. */
import type { Room } from "@couch-crawl/sim";

const open = (room: Room, c: number, r: number): boolean =>
  c >= 0 && r >= 0 && c < room.columns && r < room.rows && !room.walls[r * room.columns + c];

/** A wall or door cell that borders a floor, also only by a corner. */
function faced(room: Room, c: number, r: number): boolean {
  if (c < 0 || r < 0 || c >= room.columns || r >= room.rows) return false;
  if (!room.walls[r * room.columns + c]) return false;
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
