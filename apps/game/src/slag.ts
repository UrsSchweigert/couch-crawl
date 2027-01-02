/**
 * The slag of the Old Foundry as it is drawn: cells of melt, kerbs of basalt round them, and iron
 * plates to walk over (docs/specs/foundry-art.md, "Frames"). All of it lies on the floor. No Phaser.
 */
import {
  BURST_RADIUS,
  Marked,
  blocksSight,
  inFoundry,
  type Point,
  type Room,
} from "@couch-crawl/sim";
import { chance, far, type Fire } from "./decor";
import { landmarkCells } from "./wallShape";

/** The melt's picture repeats after this many cells each way. */
const PATCH = 4;
/** What lies over what, from the lowest. */
export type SlagLayer = "melt" | "kerb" | "post" | "plate";

export interface SlagPiece extends Point {
  frame: string;
  layer: SlagLayer;
}

/** The cells that show melt: also under the plates, which are gaps to who walks. */
export function meltCells(room: Room): Set<number> {
  const found = new Set<number>();
  const beds = landmarkCells(room);
  room.slag?.forEach((molten, cell) => {
    // A casting bed has its own melt.
    if (molten && !beds.has(cell)) found.add(cell);
  });
  for (const { x, y, along } of room.bridges ?? []) {
    for (const side of [-0.5, 0.5]) {
      const column = Math.floor(x / room.tile + (along === "y" ? side : 0));
      const row = Math.floor(y / room.tile + (along === "x" ? side : 0));
      found.add(row * room.columns + column);
    }
  }
  return found;
}

/** Every piece, none of them twice. */
export function slagPieces(room: Room): SlagPiece[] {
  const { tile, columns, slag, bridges = [] } = room;
  if (!slag) return [];
  const melt = meltCells(room);
  const found: SlagPiece[] = [];
  /** By corner of cells: which ways kerbs run from it, 1 for +x, 2 for -x, 4 for +y, 8 for -y. */
  const corners = new Map<number, number>();
  const corner = (c: number, r: number, way: number): void => {
    const at = r * (columns + 1) + c;
    corners.set(at, (corners.get(at) ?? 0) | way);
  };
  for (const cell of melt) {
    const [c, r] = [cell % columns, Math.floor(cell / columns)];
    found.push({
      ...{ frame: `slag${c % PATCH}${r % PATCH}`, layer: "melt" },
      ...{ x: (c + 0.5) * tile, y: (r + 0.5) * tile },
    });
    // The ends of a plate reach over the edge.
    if (!slag[cell]) continue;
    for (const [dx, dy] of [
      [0, -1],
      [0, 1],
      [-1, 0],
      [1, 0],
    ] as const) {
      if (melt.has((r + dy) * columns + c + dx)) continue;
      const alongX = dy !== 0;
      // 0: the melt is on the side of growing y, or x.
      const side = dx + dy < 0 ? 0 : 1;
      const look = chance(room, c, r, 40 + side + (alongX ? 0 : 2)) < 0.7 ? "a" : "b";
      found.push({
        ...{ frame: `slagKerb${alongX ? "x" : "y"}${side}${look}`, layer: "kerb" },
        ...{ x: (c + 0.5 + dx / 2) * tile, y: (r + 0.5 + dy / 2) * tile },
      });
      const [left, top] = [c + Math.max(dx, 0), r + Math.max(dy, 0)];
      corner(left, top, alongX ? 1 : 4);
      corner(left + (alongX ? 1 : 0), top + (alongX ? 0 : 1), alongX ? 2 : 8);
    }
  }
  for (const [at, ways] of corners) {
    if (ways === (1 | 2) || ways === (4 | 8)) continue;
    const [c, r] = [at % (columns + 1), Math.floor(at / (columns + 1))];
    found.push({ frame: "slagPost", layer: "post", x: c * tile, y: r * tile });
  }
  for (const { x, y, along } of bridges)
    found.push({ frame: `slagBridge${along}`, layer: "plate", x, y });
  return found;
}

/** Cells between two lights of the melt, and between one and any other. */
const APART = 7;

/** Where the melt lights the room: a few places only, since every light costs frame time. */
export function slagLights(room: Room, others: readonly Point[]): Fire[] {
  const found: Fire[] = [];
  const { tile, columns } = room;
  for (const cell of meltCells(room)) {
    const at = {
      x: ((cell % columns) + 0.5) * tile,
      y: (Math.floor(cell / columns) + 0.5) * tile,
    };
    if (!far(at, [...others, ...found], tile * APART)) continue;
    found.push({ ...at, kind: "slag", rise: 0, flame: at });
  }
  return found;
}

/** What stops the pictures of whatever flies: walls and shut doors, and no slag. */
export const stopsFlight =
  (room: Room) =>
  (x: number, y: number): boolean =>
    blocksSight(room, x, y);

/** The rings of fallen elites among all that lies on the floor. Shaken burrs fly as far. */
export const burstsAmong = <T extends { radius?: number | undefined; kind?: number | undefined }>(
  level: number | undefined,
  shots: readonly T[],
): T[] =>
  inFoundry(level)
    ? shots.filter(({ radius, kind }) => radius === BURST_RADIUS && kind !== Marked.Burrs)
    : [];
