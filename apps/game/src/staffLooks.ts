/** The pictures of the King's Staff quests: page `staff`, by tools/blender/staff.py. */
import { FIRST_STAFF, type QuestSpot } from "@couch-crawl/sim";

/** By quest, from `FIRST_STAFF` on, then by step: where the work is done, and where another holds. */
const THINGS: readonly (readonly (readonly string[])[])[] = [
  [["staffRoster"], ["staffBells", "staffRope"], ["staffSock", "staffWool"]],
];
/** Middle of the name over each of them, in screen pixels above its ground point. */
const NAME_UP: readonly (readonly (readonly number[])[])[] = [[[136], [116, 140], [146, 100]]];
/** What lies on the floor from one thing of a pair to the other, until the step is done. */
const BETWEEN: readonly (readonly (string | undefined)[])[] = [
  [undefined, "staffCord", "staffYarn"],
];
/** How long such a piece is, in world units. */
export const PIECE = 40;

export const staffFrame = ({ quest, node, part }: QuestSpot, open: boolean): string =>
  THINGS[quest - FIRST_STAFF]![node]![part]! + (open ? "" : "Done");

export const nameUp = ({ quest, node, part }: QuestSpot): number =>
  NAME_UP[quest - FIRST_STAFF]![node]![part]!;

export const strandFrame = ({ quest, node }: QuestSpot): string | undefined =>
  BETWEEN[quest - FIRST_STAFF]![node];

export const STAFF_FRAMES: readonly string[] = [
  ...THINGS.flat(2).flatMap((thing) => [thing, `${thing}Done`]),
  ...BETWEEN.flat().filter((strand) => strand !== undefined),
];
