/** What the floorkeeper's map adds to the minimap and the large map: all that lies on the floor. */
import { DropKind, type Point } from "@couch-crawl/sim";
import type { MapMark } from "./minimap";

const COLORS: Readonly<Record<number, number>> = {
  [DropKind.Potion]: 0xe0524a,
  [DropKind.Gold]: 0xf2c84b,
  [DropKind.Gear]: 0xc98a4a,
};

/** Small spots, whether the party has been there or not. */
export const lootMarks = (drops: readonly (Point & { kind: number })[]): MapMark[] =>
  drops.map(({ x, y, kind }) => ({ x, y, color: COLORS[kind] ?? 0xffffff, lies: true }));
