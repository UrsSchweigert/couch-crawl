/** What the floorkeeper's map adds to the minimap and the large map: the gold and potions that lie there. */
import { DropKind, staysLying, type Drop, type Point } from "@couch-crawl/sim";
import type { MapMark } from "./minimap";

const COLORS: Readonly<Record<number, number>> = {
  [DropKind.Potion]: 0xe0524a,
  [DropKind.Gold]: 0xf2c84b,
};

/** Small spots, whether the party has been there or not. Gear comes to its owner by itself. */
export const lootMarks = (drops: readonly (Point & Pick<Drop, "kind">)[]): MapMark[] =>
  drops
    .filter(staysLying)
    .map(({ x, y, kind }) => ({ x, y, color: COLORS[kind] ?? 0xffffff, lies: true }));
