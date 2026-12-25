/** The pictures of the King's Staff quests: a page for each floor, by tools/blender/staff.py. */
import { FIRST_STAFF, QUESTS, type QuestSpot } from "@couch-crawl/sim";

/** By quest, from `FIRST_STAFF` on, then by step: where the work is done, and where another holds. */
const THINGS: readonly (readonly (readonly string[])[])[] = [
  [["staffRoster"], ["staffBells", "staffRope"], ["staffSock", "staffWool"]],
  [["staffSalt"], ["staffOnion", "staffWinch"], ["staffPot", "staffTable"]],
  [["staffBoard"], ["staffFlag", "staffLine"], ["staffBow", "staffSpool"]],
  [["staffLamp"], ["staffGardenLamp", "staffLadder"], ["staffSnowLamp"], ["staffCard"]],
];
/** Middle of the name over each of them, in screen pixels above its ground point. */
const NAME_UP: readonly (readonly (readonly number[])[])[] = [
  [[136], [116, 140], [146, 100]],
  [[92], [140, 106], [146, 88]],
  [[114], [164, 116], [128, 92]],
  [[168], [168, 140], [168], [152]],
];
/** What lies on the floor from one thing of a pair to the other, until the step is done. */
const BETWEEN: readonly (readonly (string | undefined)[])[] = [
  [undefined, "staffCord", "staffYarn"],
  [undefined, "staffHawser", "staffRunner"],
  [undefined, "staffTrack", "staffRibbon"],
  [undefined, "staffTwine", undefined, undefined],
];
/** How long such a piece is, in world units. */
export const PIECE = 40;

export const staffFrame = ({ quest, node, part }: QuestSpot, open: boolean): string =>
  THINGS[quest - FIRST_STAFF]![node]![part]! + (open ? "" : "Done");

export const nameUp = ({ quest, node, part }: QuestSpot): number =>
  NAME_UP[quest - FIRST_STAFF]![node]![part]!;

export const strandFrame = ({ quest, node }: QuestSpot): string | undefined =>
  BETWEEN[quest - FIRST_STAFF]![node];

/** What burns: its flame is a picture of its own, laid over it unshaded (pack.py, `BURNING`). */
const BURNING: readonly string[] = [
  "staffLampDone",
  "staffGardenLampDone",
  "staffSnowLampDone",
  "staffPot",
];
export const litFrame = (frame: string): string | undefined =>
  BURNING.includes(frame) ? `${frame}Lit` : undefined;

/** What the page of a floor has. */
export const staffFrames = (level: number): string[] =>
  THINGS.flatMap((steps, i) =>
    steps.flatMap((things, node) =>
      QUESTS[FIRST_STAFF + i]!.nodes[node]!.floor === level
        ? [
            ...things
              .flatMap((thing) => [thing, `${thing}Done`])
              .flatMap((frame) => [frame, litFrame(frame) ?? []].flat()),
            ...[BETWEEN[i]![node]].filter((strand) => strand !== undefined),
          ]
        : [],
    ),
  );
