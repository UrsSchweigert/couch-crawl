/** Which pages of the atlas there are. Shared with the build (vite.config.ts), so nothing else in here. */

/** The page every run begins with, floor 0's: loaded at the start as well. */
export const FIRST_PAGE = "surface";

/** The figures of fiends (types 1 to 9) and bosses (10 to 13). Too large for one page: two. */
export const FIGURE_PAGES: Readonly<Record<number, readonly string[]>> = {
  1: ["mudling"],
  2: ["puffcap"],
  3: ["boulderback"],
  4: ["bramblet"],
  5: ["bogbelly"],
  6: ["stumphorn", "stumphorn2"],
  7: ["frostling"],
  8: ["rimespitter"],
  9: ["snowroller"],
  10: ["clapper"],
  11: ["morel", "morel2"],
  12: ["hog", "hog2"],
  13: ["finalboss", "finalboss2"],
};

/**
 * Who is on floors 0 to 10: in each place first the small fiend, then also the one that throws,
 * then also the big one and the boss. Any other is loaded when it is first seen.
 */
const WHO: readonly (readonly number[])[] = [
  [],
  ...[[1], [1, 2], [1, 2, 3, 10]],
  ...[[4], [4, 5], [4, 5, 6, 11]],
  ...[[7], [7, 8], [7, 8, 9, 12]],
  [1, 13],
];
/** The tiles and props of a place; the Crypt's are always loaded. */
const TILES: readonly (readonly string[])[] = [
  [FIRST_PAGE],
  ...[[], [], []],
  ...[["moss"], ["moss"], ["moss"]],
  ...[["ice"], ["ice"], ["ice"]],
  ["final"],
];

/** What a floor needs besides the pages loaded at the start; nothing if there is no such floor. */
export const floorPages = (level: number): readonly string[] => [
  ...(TILES[level] ?? []),
  ...(WHO[level] ?? []).flatMap((type) => FIGURE_PAGES[type]!),
];

/** All that stays loaded on a floor: its own, the next one's and the one's before (owner's rule). */
export const keptPages = (level: number): readonly string[] => [
  ...new Set([level, level + 1, level - 1].flatMap(floorPages)),
];

/** Loaded with the floors that need them; every other page is loaded at the start. */
export const FLOOR_PAGES: readonly string[] = [
  ...new Set([...TILES.flat(), ...Object.values(FIGURE_PAGES).flat()]),
];

/** One small page for each holiday, loaded only while its surprise is on the floor. */
export const HOLIDAY_PAGE = "fest-";

/** The things of the quests: loaded only in a run that has some. */
export const QUEST_PAGE = "quests";

/** The pages to load at the start, from the names of the files. */
export const atlasPages = (files: readonly string[]): string[] =>
  files
    .filter((file) => file.endsWith(".json"))
    .map((file) => file.slice(0, -".json".length))
    .filter(
      (page) => ![...FLOOR_PAGES, QUEST_PAGE].includes(page) && !page.startsWith(HOLIDAY_PAGE),
    )
    .sort();
