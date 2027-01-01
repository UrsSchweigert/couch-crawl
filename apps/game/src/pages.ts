/** Which pages of the atlas there are. Shared with the build (vite.config.ts), so nothing else in here. */

/** The page every run begins with, floor 0's: loaded at the start as well. */
export const FIRST_PAGE = "surface";
/**
 * The village round the yard and its people: large, so it comes after the start, under the loading
 * screen, and stays on floor 0 only.
 */
export const VILLAGE_PAGE = "village";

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

/** The pages of those who wear another coat in the Foundry and below it: known fiends, drawn anew. */
const COATS: Readonly<Record<number, string>> = {
  ...{ 4: "hotbramblet", 5: "hotbogbelly", 7: "hotfrostling" },
  ...{ 8: "hotrimespitter", 9: "hotsnowroller" },
};
/** The first floor of the Foundry. */
const COATED_FROM = 11;
export const inCoat = (type: number, level: number | undefined): boolean =>
  (level ?? 0) >= COATED_FROM && type in COATS;
/** Where a fiend or boss is painted as it looks on a floor; none for who is neither. */
export const figurePages = (type: number, level: number | undefined): readonly string[] =>
  inCoat(type, level) ? [COATS[type]!] : (FIGURE_PAGES[type] ?? []);
export const COAT_PAGES: readonly string[] = Object.values(COATS);

/**
 * Who is on floors 0 to 13: in each place first the small fiend, then also the one that throws,
 * then also the big one and the boss. Any other is loaded when it is first seen.
 */
const WHO: readonly (readonly number[])[] = [
  [],
  ...[[1], [1, 2], [1, 2, 3, 10]],
  ...[[4], [4, 5], [4, 5, 6, 11]],
  ...[[7], [7, 8], [7, 8, 9, 12]],
  [1, 13],
  // The Foundry (packages/sim/src/enemies.ts), and below it all four bosses at once.
  ...[
    [4, 5, 7],
    [4, 5, 7, 8, 9],
  ],
  [4, 10, 11, 12, 13],
];
/**
 * The stone of a place, its props, and copies of what stands between its walls on every floor, so
 * that a room is drawn from one page (tools/blender/pack.py).
 */
export const PLACE_PAGES = ["crypt", "moss", "ice", "final", "foundry", "casting"] as const;
export type PlacePage = (typeof PLACE_PAGES)[number];
const TILES: readonly (readonly string[])[] = [
  [FIRST_PAGE, VILLAGE_PAGE],
  ...[["crypt"], ["crypt"], ["crypt"]],
  ...[["moss"], ["moss"], ["moss"]],
  ...[["ice"], ["ice"], ["ice"]],
  ["final"],
  ...[["foundry"], ["foundry"]],
  ["casting"],
];

/** What a floor needs besides the pages loaded at the start; nothing if there is no such floor. */
export const floorPages = (level: number): readonly string[] => [
  ...(TILES[level] ?? []),
  ...(WHO[level] ?? []).flatMap((type) => figurePages(type, level)),
];

/** The last hall, out of which nobody comes back; few go on, so nothing is fetched ahead for that. */
const HALL = 10;
/** The Casting Hall, where all four bosses fight at once (docs/specs/foundry.md). */
const FOUR_BOSSES = 13;
/** Where the party can go from a floor: the next one first. Nobody goes back up into a hall. */
const beside = (level: number): readonly number[] =>
  level === HALL || level >= FOUR_BOSSES
    ? []
    : [level + 1, level - 1].filter((at) => at !== HALL || level < HALL);

/**
 * All that stays in graphics memory on a floor. Compressed: its own, the next one's and the one's
 * before (owner's rule), but a hall comes and stays alone (owner's exception): it is loaded
 * on arrival, and the village is there on floor 0 only. The original pages take four times the room: its own only.
 */
export const keptPages = (level: number, compressed: boolean): readonly string[] =>
  compressed
    ? [
        ...new Set(
          [level, ...beside(level).filter((at) => at !== HALL && at !== FOUR_BOSSES)].flatMap(
            floorPages,
          ),
        ),
      ].filter((page) => level === 0 || page !== VILLAGE_PAGE)
    : floorPages(level);

/** What the floors beside this one need besides: only the files are fetched ahead. */
export const nearPages = (level: number, compressed: boolean): readonly string[] => {
  const kept = keptPages(level, compressed);
  return [...new Set(beside(level).flatMap(floorPages))].filter((page) => !kept.includes(page));
};

/**
 * Pages that a computer without compressed ones shows at half their size, a quarter of the memory:
 * the four bosses where they are all there. Alone on their own floors they are as sharp as ever.
 */
export const halvedPages = (level: number, compressed: boolean): readonly string[] =>
  compressed || level !== FOUR_BOSSES
    ? []
    : [10, 11, 12, 13].flatMap((type) => FIGURE_PAGES[type]!);

/** Loaded with the floors that need them; every other page is loaded at the start. */
export const FLOOR_PAGES: readonly string[] = [
  ...new Set([...TILES.flat(), ...Object.values(FIGURE_PAGES).flat(), ...COAT_PAGES]),
];

/** One small page for each holiday, loaded only while its surprise is on the floor. */
export const HOLIDAY_PAGE = "fest-";

/** The things of the quests: loaded only in a run that has some. */
export const QUEST_PAGE = "quests";

/** The things of the King's Staff on a floor: only in a run with its quests, one page at a time. */
export const STAFF_PAGE = "staff";
/** In the yard already that of the first floor; nothing of it is in the last hall. */
export const staffPageOf = (level: number): string | undefined =>
  level < HALL ? `${STAFF_PAGE}${Math.max(level, 1)}` : undefined;

/** The shrines, waiting and spent: loaded with the first floor that has some. */
export const SHRINE_PAGE = "shrines";

/** The Supper bell: only on the floor whose boss has it. */
export const BELL_PAGE = "bell";

/** What flies, sticks and lies about on every floor; it stays (smalls.ts). */
export const SMALLS_PAGE = "smalls";

/** The floorkeeper by the stairs down: loaded with the first floor that has him; it stays. */
export const KEEPER_PAGE = "keeper";

/** What a boss throws, by its type (10 to 13): each only on its own floor. */
export const THROWS_PAGE = "throws-";
export const THROWS_PAGES: Readonly<Partial<Record<number, string>>> = {
  10: "throws-clapper",
  11: "throws-morel",
  12: "throws-hog",
  13: "throws-king",
};

/** The things of a floor's secret in the look of its place: one page at a time (`secretPage`). */
export const SECRET_PAGE = "secrets-";

/** The page of a floor's secret; undefined where there is none: floor 0 and the last hall. */
export const secretPageOf = (level: number): string | undefined =>
  level >= 1 && level <= 9 ? SECRET_PAGE + PLACE_PAGES[Math.floor((level - 1) / 3)]! : undefined;

/** The chest with a name on it, from a secret or a boss, in the look of its place: one page at a time. */
export const NAMED_PAGE = "named-";
export const namedPageOf = (level: number): string | undefined =>
  secretPageOf(level)?.replace(SECRET_PAGE, NAMED_PAGE);

/** The host's ghost: loaded only where there is a host. */
export const HOST_PAGE = "hostghost";

/** The figures of the heroes, a page each. */
export const HERO_FIGURES = ["warrior", "cleric", "ranger", "battlemage", "rogue"] as const;
export type HeroFigure = (typeof HERO_FIGURES)[number];
/** Weapons by look, then the armour added to the plain one (tools/blender/sculpt.py). */
const LAYERS = ["w0", "w1", "w2", "a1", "a2"] as const;
/** The page of a hero's weapon or armour of a look, 0 to 2; nothing is added for plain armour. */
export const gearPage = (figure: HeroFigure, part: "w" | "a", look: number): string | undefined =>
  part === "a" && look === 0 ? undefined : `${figure}_${part}${look}`;
/** Weapons and armour, a layer over the figure each: loaded once somebody has them. */
export const GEAR_PAGES: readonly string[] = HERO_FIGURES.flatMap((figure) =>
  LAYERS.map((layer) => `${figure}_${layer}`),
);
/** Those every hero starts with, loaded with the figure. */
export const PLAIN_PAGES: readonly string[] = GEAR_PAGES.filter((page) => page.endsWith("_w0"));

/** A hero's figure, weapons and armour: loaded while somebody plays one (art.ts). */
export const heroPages = (figure: HeroFigure): readonly string[] => [
  figure,
  ...GEAR_PAGES.filter((page) => page.startsWith(`${figure}_`)),
];
/** What a figure and its plain weapon take of the graphics memory as original pages, in MiB. */
export const HERO_MIB: Readonly<Record<HeroFigure, number>> = {
  ...{ warrior: 60.5, cleric: 55, ranger: 40.5 },
  ...{ battlemage: 70.8, rogue: 49 },
};
/** So much of it is left for all heroes on the fullest floor (floor 9). */
export const HEROES_MIB = 161;
/**
 * The heroes of a party that a computer without compressed pages shows at half their size, a quarter of
 * the memory: all or none. That is so with four or five classes, and with three of the larger ones.
 */
export const halvedHeroes = (
  party: readonly HeroFigure[],
  compressed: boolean,
): readonly HeroFigure[] => {
  const figures = [...new Set(party)];
  const all = figures.reduce((sum, figure) => sum + HERO_MIB[figure], 0);
  return compressed || all <= HEROES_MIB ? [] : figures;
};

/** The pages of weapons and armour there are, from the names of the files. */
export const gearPages = (files: readonly string[]): string[] =>
  GEAR_PAGES.filter((page) => files.includes(`${page}.json`));

/** The pages to load at the start, of the heroes those who are in the party, from the names of the files. */
export const atlasPages = (files: readonly string[]): string[] =>
  files
    .filter((file) => file.endsWith(".json"))
    .map((file) => file.slice(0, -".json".length))
    .filter(
      (page) =>
        ![
          ...[...FLOOR_PAGES, QUEST_PAGE, HOST_PAGE, SHRINE_PAGE, BELL_PAGE, SMALLS_PAGE],
          KEEPER_PAGE,
        ].includes(page) &&
        !page.startsWith(HOLIDAY_PAGE) &&
        !page.startsWith(SECRET_PAGE) &&
        !page.startsWith(NAMED_PAGE) &&
        !page.startsWith(THROWS_PAGE) &&
        !page.startsWith(STAFF_PAGE) &&
        (!GEAR_PAGES.includes(page) || PLAIN_PAGES.includes(page)),
    )
    .sort();
