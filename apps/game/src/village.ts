/**
 * The village round the yard of floor 0, as far as it is looks (docs/specs/village.md): what stands
 * outside the walls, how large the pictures are, who sorts in front of whom. What stands inside is in
 * the simulation (packages/sim/src/floor.ts). No Phaser.
 */
import { isVillager, type Landmark, type LandmarkKind, type Room } from "@couch-crawl/sim";

/** Pixels by which a hut may reach beyond its foot: more than anything else in the game. */
export const HUT_REACH = 340;
/** The pictures of a villager breathing, and how long each one shows. */
const BREATHS = [0, 1, 2, 3];
const BREATH_MS = 420;
/** Huts, fences and all but the people were rendered on a canvas twice as wide. */
const PEOPLE = /^(tallow|mayor|innkeeper|gardener|icecutter|child)\d$/;

export const isHut = (kind: string): boolean => kind.startsWith("hut");

/** The size of a picture of the village page, for `fit` in art.ts. */
export const villageSize = (frame: string): number => (PEOPLE.test(frame) ? 1 : 2);

/** The picture that stands for a thing; none for the grass between the huts. */
export const villageFrame = (kind: LandmarkKind): string | undefined =>
  kind === "green" ? undefined : isVillager(kind) ? `${kind}0` : kind;

/** Which picture of a villager shows now; `nth` keeps them out of step. */
export const breath = (kind: string, nth: number, time: number): string =>
  `${kind}${BREATHS[Math.floor(time / BREATH_MS + nth * 1.7) % BREATHS.length]}`;

/**
 * How far down the screen a thing sorts. Nobody gets behind a hut, so it lies behind everybody who
 * stands at any of its front sides, also beside a corner.
 */
export function villageDepth({ kind, x, y, cells }: Landmark, { columns, tile }: Room): number {
  if (!isHut(kind)) return x + y;
  const across = cells.map((cell) => cell % columns);
  const down = cells.map((cell) => Math.floor(cell / columns));
  const [left, top] = [Math.min(...across), Math.min(...down)];
  const [right, bottom] = [Math.max(...across) + 1, Math.max(...down) + 1];
  return (Math.min(left + bottom, right + top) - 1) * tile;
}

export interface Outlying {
  frame: string;
  /** Its middle, in cells, and half its side. */
  column: number;
  row: number;
  half: number;
}

/** Cells beyond the walls on the viewer's side at which the middle of a hut hides nobody. */
export const HUTS_OFF = 9;

/** The huts outside the walls: on the viewer's side they are seen from behind. */
export function outlying({ columns, rows }: Pick<Room, "columns" | "rows">): Outlying[] {
  const [south, east] = [rows + HUTS_OFF, columns + HUTS_OFF];
  return [
    { frame: "hutBackx", column: 5, row: south, half: 3 },
    { frame: "hutBackx", column: 17, row: south + 2, half: 3 },
    { frame: "hutBackx", column: 29, row: south, half: 3 },
    { frame: "hutBacky", column: east, row: 4, half: 3 },
    { frame: "hutBacky", column: east + 2, row: 16, half: 3 },
    { frame: "hutBacky", column: east, row: 28, half: 3 },
    { frame: "hutRound", column: 24, row: -5, half: 3 },
    { frame: "hutGable", column: -6, row: 13, half: 3 },
    { frame: "hutLong", column: 8, row: -7, half: 4 },
  ];
}
