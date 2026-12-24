/**
 * What grows and lies about on floor 0, above ground, inside the ruined walls and around them.
 * As in decor.ts all of it follows from the floor's seed and stops nobody. No Phaser.
 */
import { isVillager, type Point, type Room } from "@couch-crawl/sim";
import { type Decoration, chance } from "./decor";
import { outlying } from "./village";

/** The meadow's picture repeats after this many tiles each way. */
const MEADOW = 3;
/** Cells of meadow around the walls: as far as a screen can show from the edge of the yard. */
export const OUTSIDE = 20;
/** A tree this many cells or nearer beyond the walls on the viewer's side would hide the yard. */
const TREES_OFF = 12;
/** One thing at most grows in each square of this many cells outside. */
const PLANTING = 3;
const PAVINGS = 3;
/** Share of the cells between the huts on which something grows. */
const GREEN = 0.3;
/** Cells from the middle of one piece of paving to the next. */
const PAVING_STEP = 4;

const wrap = (n: number, by: number): number => ((n % by) + by) % by;

export function meadowFrame(tileColumn: number, tileRow: number): string {
  return `grass${wrap(tileColumn, MEADOW)}${wrap(tileRow, MEADOW)}`;
}

const pick = <T>(from: readonly T[], at: number): T => from[Math.floor(at * from.length)]!;

const TALL = ["tree0", "tree1", "pine0", "tree0", "pine0", "bush0"];
const LOW = ["bush0", "bush1", "rock0", "rock1", "tuft0", "tuft1", "flowers0"];
/** Against walls, where no hero can walk through them. */
const BY_WALLS = ["bush0", "bush1", "rock0", "rock1", "tuft0"];
const SIDES = [
  [-1, 0],
  [0, -1],
  [1, 0],
  [0, 1],
] as const;
/** World units from the middle of the cell towards the wall. */
const NESTLE = 4;
/** Low enough to be walked over. */
const LYING = [
  ...["tuft0", "tuft1", "tuft0", "tuft1", "flowers0", "flowers1", "flowers0"],
  ...["dirt0", "dirt1", "rubble2", "rubble1"],
];

/** Those that move in the wind. */
export const isTree = (frame: string): boolean => /^(tree|pine)/.test(frame);

export function surfaceDecorations(room: Room): Decoration[] {
  const { tile, columns, rows, exit, spawn } = room;
  const found: Decoration[] = [];
  const isOpen = (c: number, r: number): boolean =>
    c >= 0 && r >= 0 && c < columns && r < rows && !room.walls[r * columns + c];
  const far = (from: Point, others: readonly Point[], cells: number): boolean =>
    others.every((o) => Math.hypot(o.x - from.x, o.y - from.y) >= cells * tile);
  const marks = room.landmarks ?? [];
  // Nothing grows round those who can be talked to, nor on the stage.
  const things = [
    ...room.containers,
    ...room.traps,
    ...marks.filter(({ kind }) => isVillager(kind)),
  ];
  const huts = outlying(room);

  // An old paved way from where the party stands to the stairs, and a place around them.
  if (exit) {
    const pave = (x: number, y: number): void => {
      const which = Math.floor(chance(room, x, y, 20) * PAVINGS);
      found.push({ x, y, frame: `paving${which}`, flat: true });
    };
    const step = PAVING_STEP * tile;
    for (let y = exit.y + step; y <= spawn.y + step; y += step) pave(exit.x, y);
    for (const side of [-1, 1]) {
      pave(exit.x + side * step, exit.y);
      pave(exit.x + side * step, exit.y + step);
    }
    // On to the stage. Beyond the stairs stand the huts.
    if (room.stage) pave(room.stage.x - 1.6 * step, room.stage.y);
  }
  const paved = [...found, ...(room.stage ? [room.stage] : [])];

  for (let r = 1; r < rows - 1; r++) {
    for (let c = 1; c < columns - 1; c++) {
      if (!isOpen(c, r)) continue;
      const at = { x: (c + 0.5) * tile, y: (r + 0.5) * tile };
      const byWall = SIDES.some(([dx, dy]) => !isOpen(c + dx, r + dy));
      // In the middle of a wall's side, not where somebody may cut round its end.
      const wall = SIDES.find(([dx, dy]) =>
        [-1, 0, 1].every((i) => !isOpen(c + dx + i * dy, r + dy + i * dx)),
      );
      const roll = chance(room, c, r, 21);
      const kind = chance(room, c, r, 22);
      if (byWall) {
        if (wall && roll < 0.2 && far(at, things, 1.8)) {
          const close = { x: at.x + wall[0] * NESTLE, y: at.y + wall[1] * NESTLE };
          found.push({ ...close, frame: pick(BY_WALLS, kind), flat: false });
        }
      } else if (roll < 0.05 && far(at, [...things, ...paved], 2.4)) {
        found.push({ ...at, frame: pick(LYING, kind), flat: true });
      }
    }
  }

  // Between the huts, where nobody gets to.
  for (const { kind, cells } of marks) {
    if (kind !== "green") continue;
    for (const cell of cells) {
      const [c, r] = [cell % columns, Math.floor(cell / columns)];
      if (chance(room, c, r, 27) >= GREEN) continue;
      const at = { x: (c + 0.5) * tile, y: (r + 0.5) * tile };
      found.push({ ...at, frame: pick(LOW, chance(room, c, r, 28)), flat: false });
    }
  }

  for (let r = -OUTSIDE; r < rows + OUTSIDE; r += PLANTING) {
    for (let c = -OUTSIDE; c < columns + OUTSIDE; c += PLANTING) {
      const column = c + chance(room, c, r, 23) * (PLANTING - 1);
      const row = r + chance(room, c, r, 24) * (PLANTING - 1);
      const beyond = Math.max(-column, -row, column - columns, row - rows);
      if (beyond < 1.5) continue;
      if (
        huts.some((h) => Math.max(Math.abs(column - h.column), Math.abs(row - h.row)) < h.half + 2)
      )
        continue;
      const nearer = Math.max(column - columns, row - rows);
      const roll = chance(room, c, r, 25);
      const kind = chance(room, c, r, 26);
      const place = { x: column * tile, y: row * tile, flat: false };
      if (nearer < 0 || nearer >= TREES_OFF) {
        // Thicker further out, so the yard lies in a clearing.
        if (roll < 0.3 + 0.05 * beyond) found.push({ ...place, frame: pick(TALL, kind) });
      } else if (roll < 0.45) found.push({ ...place, frame: pick(LOW, kind) });
    }
  }
  return found;
}
