/** The atlas pages of the room and its figures (tools/blender/render.py and pack.py). */
import Phaser from "phaser";
import { HeroClass, type HeroClassValue, type Holiday } from "@couch-crawl/protocol";
import {
  BELL_PAGE,
  FIRST_PAGE,
  HERO_FIGURES as HEROES,
  HOLIDAY_PAGE,
  HOST_PAGE,
  KEEPER_PAGE,
  NAMED_PAGE,
  QUEST_PAGE,
  SECRET_PAGE,
  SHRINE_PAGE,
  SMALLS_PAGE,
  THROWS_PAGE,
  THROWS_PAGES,
  floorPages,
  gearPage,
  halvedHeroes,
  halvedPages,
  heroPages,
  keptPages,
  nearPages,
  STAFF_PAGE,
  namedPageOf,
  secretPageOf,
  staffPageOf,
  type HeroFigure,
} from "./pages";
import { ArtProgress, readSizes } from "./artProgress";
import { halfFrames, halfPicture } from "./halfPages";
import { fetchAhead, loadPage, pageFiles } from "./pageLoader";
import {
  COMPRESSED,
  addCompressedPage,
  compressedFiles,
  loadingScreen,
  takeOriginals,
} from "./compressed";
import { startClass, startHealers, wantsOnline } from "./start";
import { holidayFrames } from "./surprise";
import { TOUCH } from "./touch";
import { VIEW_SCALE } from "./view";

/** The room, whose tiles every floor needs. */
export const ATLAS = "atlas";
/** Small plants and critters, which lie in a layer of their own. */
export const LIVING = "living";
/** All that is loaded at the start: the build lists them (vite.config.ts). */
const CORE = (
  document.querySelector<HTMLMetaElement>('meta[name="atlas-pages"]')?.content ??
  ["atlas", "living", ...HEROES].join(" ")
).split(" ");
/** The weapons and armour there are; a hero without any is drawn as the figure alone. */
const GEAR: readonly string[] = (
  document.querySelector<HTMLMetaElement>('meta[name="gear-pages"]')?.content ?? ""
).split(" ");
/**
 * Who is there at the start: in local play one's own class and the Clerics who come along. Online the
 * server says who plays, and their pictures are loaded with the floor.
 */
const PARTY: readonly HeroFigure[] = wantsOnline()
  ? []
  : HEROES.filter((figure) => {
      const own = Object.entries(HeroClass).find(([, value]) => value === startClass())?.[0];
      return figure === own?.toLowerCase() || (figure === "cleric" && startHealers() > 0);
    });
const isOf = (figures: readonly string[], page: string): boolean =>
  figures.some((figure) => page === figure || page.startsWith(`${figure}_`));
/** Loaded before there is a game. A phone never begins on the surface. */
const START = [
  ...CORE.filter((page) => !isOf(HEROES, page) || isOf(PARTY, page)),
  ...(TOUCH ? [] : [FIRST_PAGE]),
];
/** A phone has room for the pages of one floor only, compressed or not. */
const ROOMY = COMPRESSED && !TOUCH;
/** Every sprite is rendered on a square canvas with its ground point at this place. */
const ORIGIN = { x: 0.5, y: 204 / 320 };
/** The canvas a size of 1 stands for. Figures and tiles are rendered on one twice as large. */
const CANVAS = 320;
/** And that of the heroes, whatever size their pages are shown at. */
const HERO_CANVAS = 640;
/** Tiles were rendered for this view scale. */
const RENDERED_SCALE = 2;
const SPRITE_SCALE = VIEW_SCALE / RENDERED_SCALE;
/**
 * How dark a figure can get, whatever the lights: heroes must be found beyond the own hero's
 * light, and fiends keep a cold cast that the warm stone does not have. Applied by the patched
 * light shader (scenery.ts) through the second tint, which the normal tint mode leaves unused.
 */
export const HERO_GLOW = 0x77747c;
export const FIEND_GLOW = 0x4c6066;

export function preloadArt(
  load: Phaser.Loader.LoaderPlugin,
  /** How much is here, from 0 to 1. */
  told: (share: number) => void,
): void {
  const sizes = document.querySelector<HTMLMetaElement>('meta[name="art-sizes"]')?.content ?? "";
  const progress = new ArtProgress(readSizes(sizes));
  const url = (file: Phaser.Loader.File): string => String(file.url);
  load.on(
    Phaser.Loader.Events.ADD,
    (_key: string, _type: string, _loader: unknown, file: Phaser.Loader.File) =>
      progress.add(url(file)),
  );
  load.on(Phaser.Loader.Events.FILE_PROGRESS, (file: Phaser.Loader.File) => {
    progress.got(url(file), file.bytesLoaded);
    told(progress.share);
  });
  load.on(Phaser.Loader.Events.FILE_LOAD, (file: Phaser.Loader.File) => {
    progress.done(url(file));
    told(progress.share);
  });
  for (const key of START) {
    if (!COMPRESSED) {
      load.atlas({ key, ...pageFiles(key) });
      if (TOUCH) load.json(`${key}.frames`, pageFiles(key).atlasURL);
      continue;
    }
    const files = compressedFiles(key);
    load.binary(`${key}.bc7`, files.color);
    load.binary(`${key}_n.bc7`, files.normal);
    load.json(`${key}.frames`, pageFiles(key).atlasURL);
  }
  // Forgotten after a while, so that it is asked for again.
  load.on(Phaser.Loader.Events.FILE_LOAD_ERROR, ({ key }: Phaser.Loader.File) => {
    setTimeout(() => asked.delete(key), RETRY_MS);
  });
}

/** On a phone that does not know the compressed copies: half the size for the original page. */
function shrink({ textures }: Phaser.Scene, key: string, frames: object): void {
  const { source, dataSource } = textures.get(key);
  const [color, normal] = [source[0], dataSource[0]].map((part) =>
    halfPicture(part!.image as HTMLImageElement),
  );
  textures.remove(key);
  textures.addAtlas(key, color as unknown as HTMLImageElement, halfFrames(frames), normal);
}

/** The compressed pages loaded at the start become textures here, before anything shows them. */
export function addStartPages(scene: Phaser.Scene): void {
  const { binary, json } = scene.cache;
  if (!COMPRESSED) {
    if (TOUCH) for (const key of START) shrink(scene, key, json.get(`${key}.frames`) as object);
    return;
  }
  try {
    for (const key of START) {
      addCompressedPage(
        scene.textures,
        key,
        binary.get(`${key}.bc7`) as ArrayBuffer,
        binary.get(`${key}_n.bc7`) as ArrayBuffer,
        json.get(`${key}.frames`) as object,
      );
      // The graphics card has them now.
      binary.remove(`${key}.bc7`);
      binary.remove(`${key}_n.bc7`);
    }
  } catch (error) {
    console.warn("compressed pages not loaded", error);
    takeOriginals();
  }
}

const FIGURES = {
  [HeroClass.Warrior]: "warrior",
  [HeroClass.Cleric]: "cleric",
  [HeroClass.Ranger]: "ranger",
  [HeroClass.Battlemage]: "battlemage",
  [HeroClass.Rogue]: "rogue",
} as const satisfies Record<HeroClassValue, HeroFigure>;
/** Until a page that did not arrive is tried again. */
const RETRY_MS = 3000;

/** Pages that come and go, as far as they are loaded or on their way. */
const asked = new Set<string>(START.filter((page) => page === FIRST_PAGE || isOf(HEROES, page)));
/** The figures of those who play now. */
let party: readonly HeroFigure[] = PARTY;

/** Of those the ones at half their size: another floor or party may want the same page in full. */
const halved = new Set<string>();
/** The size each page was last asked for in: half or not. */
const sizes = new Map<string, boolean>();
/** The same of the pages that are there: another size may still be on its way. */
const shown = new Map<string, boolean>();
/** The last request for each page, by its `wanted`. */
const latest = new Map<string, () => boolean>();

/** A weapon, armour or figure that nobody has worn for this long gives its memory back. */
const UNWORN_MS = 10_000;
/** When each page of a hero was last drawn. */
const wornAt = new Map<string, number>();
const isWorn = (page: string): boolean =>
  performance.now() - (wornAt.get(page) ?? -Infinity) < UNWORN_MS;

/** All that is drawn of a floor and its fiends is in graphics memory. */
export const hasFloor = (scene: Phaser.Scene, level: number): boolean =>
  floorPages(level).every((page) => hasPage(scene, page));

export const hasPage = (scene: Phaser.Scene, key: string): boolean => scene.textures.exists(key);

/**
 * Where a picture of the room is: on the place's own page if that is there and has it, so that as
 * much as possible is drawn from one page, or else on the one that every floor uses.
 */
export const pageOf = (
  scene: Phaser.Scene,
  own: readonly string[],
  frame: string,
): string | undefined =>
  [...own, ATLAS].find((key) => hasPage(scene, key) && scene.textures.get(key).has(frame));

/** How many pages are on their way. */
let loading = 0;

/** Pages whose files the browser has in its cache, as far as this game has put them there. */
const fetched = new Set<string>();
let fetching: AbortController | undefined;

/** Also while files are only fetched ahead; one that fails is tried again and again. */
export const artIsLoading = (): boolean => loading > 0 || fetching !== undefined;

/** Fetches the files of one more page of the floors beside this one, if none is on its way. */
function fetchNear(level: number): void {
  const page = nearPages(level, ROOMY).find((key) => !fetched.has(key));
  if (fetching || !page) return;
  const stop = new AbortController();
  fetching = stop;
  fetchAhead(page, stop.signal)
    .then(() => {
      if (!stop.signal.aborted) fetched.add(page);
      fetching = undefined;
    })
    .catch(() => {
      // Tried again after a while; the floor that needs it loads it anyway and says so.
      setTimeout(() => (fetching = undefined), stop.signal.aborted ? 0 : RETRY_MS);
    });
}

/** `anew`: a page that is there is shown until the other size of it has come. */
function request(scene: Phaser.Scene, pages: readonly string[], anew = false): void {
  for (const page of pages) {
    if (asked.has(page) && !anew) continue;
    asked.add(page);
    loading++;
    const half = halved.has(page);
    sizes.set(page, half);
    const wanted = (): boolean => asked.has(page) && halved.has(page) === half;
    latest.set(page, wanted);
    // A page that came when nobody wanted it is not there: it has to be asked for again, and one that
    // is there is still of the size it was.
    const settle = (): void => {
      if (latest.get(page) !== wanted) return;
      if (hasPage(scene, page)) sizes.set(page, shown.get(page) ?? false);
      else {
        asked.delete(page);
        sizes.delete(page);
      }
    };
    loadPage(scene, page, wanted, half, anew)
      .then(() => {
        fetched.add(page);
        if (wanted()) shown.set(page, half);
        settle();
      })
      .catch((error: unknown) => {
        console.warn("page of the atlas not loaded", error);
        setTimeout(settle, RETRY_MS);
      })
      .finally(() => loading--);
  }
}

/**
 * The page of a holiday's surprise: undefined until it is there. With another one, or none, the
 * last one gives its memory back, so nothing may show it any more.
 */
export function holidayPage(scene: Phaser.Scene, holiday: Holiday | undefined): string | undefined {
  const page = holiday && `${HOLIDAY_PAGE}${holiday}`;
  only(scene, HOLIDAY_PAGE, [page]);
  return page && pageWith(scene, [page], holidayFrames(holiday)[0]!);
}

/** Of the pages whose names begin like this these stay; nothing may show the others any more. */
function only(scene: Phaser.Scene, kind: string, pages: readonly (string | undefined)[]): void {
  for (const old of asked) {
    if (!old.startsWith(kind) || pages.includes(old)) continue;
    asked.delete(old);
    if (hasPage(scene, old)) scene.textures.remove(old);
  }
}

/** Gives back the page of another place's secrets, which nothing may show any more. */
export const leaveSecrets = (scene: Phaser.Scene, level: number): void =>
  only(scene, SECRET_PAGE, [secretPageOf(level)]);

/** The page of this floor's secret, once it is there. */
export function secretPage(scene: Phaser.Scene, level: number): string | undefined {
  const page = secretPageOf(level);
  if (page && !hasPage(scene, page)) request(scene, [page]);
  return page && hasPage(scene, page) ? page : undefined;
}

/** The page of the chests with a name on them, once it is there. */
export function chestPage(scene: Phaser.Scene, level: number): string | undefined {
  const page = namedPageOf(level);
  if (page && !hasPage(scene, page)) request(scene, [page]);
  return page && hasPage(scene, page) ? page : undefined;
}

/** Gives back that of another place, which nothing may show any more. */
export const leaveChests = (scene: Phaser.Scene, level: number): void =>
  only(scene, NAMED_PAGE, [namedPageOf(level)]);

/** The page of the quests, once it is there; it stays for the runs to come. */
export function questPage(scene: Phaser.Scene, wanted: boolean): string | undefined {
  if (wanted && !hasPage(scene, QUEST_PAGE)) request(scene, [QUEST_PAGE]);
  return hasPage(scene, QUEST_PAGE) ? QUEST_PAGE : undefined;
}

/** The page of what the King's Staff has on this floor, once it is there. */
export function staffPage(scene: Phaser.Scene, level: number, wanted: boolean): string | undefined {
  const page = wanted ? staffPageOf(level) : undefined;
  if (page && !hasPage(scene, page)) request(scene, [page]);
  return page && hasPage(scene, page) ? page : undefined;
}

/** Gives back that of another floor, once nothing shows it any more. */
export const leaveStaff = (scene: Phaser.Scene, level: number, wanted: boolean): void =>
  only(scene, STAFF_PAGE, [wanted ? staffPageOf(level) : undefined]);

/** The page of the shrines, once it is there; it stays, for nearly every floor has some. */
export function shrinePage(scene: Phaser.Scene): string | undefined {
  if (!hasPage(scene, SHRINE_PAGE)) request(scene, [SHRINE_PAGE]);
  return hasPage(scene, SHRINE_PAGE) ? SHRINE_PAGE : undefined;
}

/** The page of the small things, once it is there; it stays, for every floor has them. */
export function smallsPage(scene: Phaser.Scene): string | undefined {
  if (!hasPage(scene, SMALLS_PAGE)) request(scene, [SMALLS_PAGE]);
  return hasPage(scene, SMALLS_PAGE) ? SMALLS_PAGE : undefined;
}

/** The page of the Supper bell, once it is there. */
export function bellPage(scene: Phaser.Scene): string | undefined {
  if (!hasPage(scene, BELL_PAGE)) request(scene, [BELL_PAGE]);
  return hasPage(scene, BELL_PAGE) ? BELL_PAGE : undefined;
}

/** Gives it back, once nothing shows it any more. */
export const leaveBell = (scene: Phaser.Scene): void => only(scene, BELL_PAGE, []);

/** The page of what this boss throws, once it is there. */
export function throwsPage(scene: Phaser.Scene, boss: number | undefined): string | undefined {
  const page = THROWS_PAGES[boss ?? -1];
  if (!page) return undefined;
  if (!hasPage(scene, page)) request(scene, [page]);
  return hasPage(scene, page) ? page : undefined;
}

/** Gives back all of them but these, once nothing shows them any more. */
export const leaveThrows = (scene: Phaser.Scene, pages: readonly string[]): void =>
  only(scene, THROWS_PAGE, pages);

/** That of the floorkeeper, once it is there; it stays, for it is small. */
export function keeperPage(scene: Phaser.Scene): string | undefined {
  if (!hasPage(scene, KEEPER_PAGE)) request(scene, [KEEPER_PAGE]);
  return hasPage(scene, KEEPER_PAGE) ? KEEPER_PAGE : undefined;
}

/** The page of the host's ghost, once it is there; it stays, for it is small. */
export function hostPage(scene: Phaser.Scene): string | undefined {
  if (!hasPage(scene, HOST_PAGE)) request(scene, [HOST_PAGE]);
  return hasPage(scene, HOST_PAGE) ? HOST_PAGE : undefined;
}

/** Where a picture is among pages, which are loaded if need be; undefined until all are there. */
export function pageWith(
  scene: Phaser.Scene,
  pages: readonly string[],
  frame: string,
): string | undefined {
  if (pages.every((key) => hasPage(scene, key))) {
    return pages.find((key) => scene.textures.get(key).has(frame));
  }
  request(scene, pages);
  return undefined;
}

/** A floor's own pages come first; one by one its neighbours' follow, this long after each other. */
const NEXT_PAGE_MS = 1500;
let neighbours: ReturnType<typeof setInterval> | undefined;

/**
 * Loads what a floor needs, then quietly what the next one and the one before need: compressed
 * pages for good, but of the last hall and of all original ones only the files, into the browser's
 * cache. All else
 * gives its graphics memory back: other floors, and after a while heroes nobody plays any more. Nothing
 * may show those.
 */
export function loadFloor(
  scene: Phaser.Scene,
  level: number,
  classes: readonly HeroClassValue[],
): void {
  party = [...new Set(classes.map((heroClass) => FIGURES[heroClass]))];
  const floors: readonly string[] = keptPages(level, ROOMY);
  const drop = (old: string): void => {
    // One still on its way is dropped when it arrives.
    asked.delete(old);
    if (hasPage(scene, old)) scene.textures.remove(old);
  };
  const dropUnworn = (): void => {
    for (const old of asked) {
      if (isOf(HEROES, old) && !party.includes(old as HeroFigure) && !isWorn(old)) drop(old);
    }
  };
  const half = halvedPages(level, COMPRESSED);
  for (const old of asked) {
    if (isOf(HEROES, old)) continue;
    const stays =
      (floors.includes(old) && half.includes(old) === halved.has(old)) ||
      [QUEST_PAGE, HOST_PAGE, SHRINE_PAGE, BELL_PAGE, SMALLS_PAGE, KEEPER_PAGE].includes(old) ||
      // These see to themselves: what shows them lets go of them first.
      old.startsWith(STAFF_PAGE) ||
      old.startsWith(HOLIDAY_PAGE) ||
      old.startsWith(SECRET_PAGE) ||
      old.startsWith(NAMED_PAGE) ||
      old.startsWith(THROWS_PAGE);
    if (!stays) drop(old);
  }
  for (const page of [...halved]) if (!isOf(HEROES, page)) halved.delete(page);
  for (const page of half) halved.add(page);
  halveHeroes(scene);
  dropUnworn();
  const own = [...floorPages(level), ...party];
  // What this floor needs goes first.
  fetching?.abort();
  request(scene, own);
  loadingScreen(
    scene,
    level,
    () => own.every((key) => hasPage(scene, key)),
    // A floor's stone is on the first of its pages.
    () =>
      floorPages(level)
        .slice(0, 1)
        .every((key) => hasPage(scene, key)),
  );
  // Then the small things, so that no fight starts with the drawn ones (smalls.ts).
  if (!loading) request(scene, [SMALLS_PAGE]);
  clearInterval(neighbours);
  // Goes on all the time: a page that did not arrive is asked for again here.
  neighbours = setInterval(() => {
    dropUnworn();
    if (loading) return;
    const page = [SMALLS_PAGE, ...floors, ...party].find((key) => !asked.has(key));
    if (page) request(scene, [page]);
    else fetchNear(level);
  }, NEXT_PAGE_MS);
}

/**
 * The pages of the heroes in the size that this party has room for. One of the other size stays until
 * that has come, so that nobody is gone meanwhile.
 */
function halveHeroes(scene: Phaser.Scene): void {
  const smaller = halvedHeroes(party, COMPRESSED || TOUCH);
  const changed: string[] = [];
  for (const figure of HEROES) {
    const half = smaller.includes(figure);
    for (const page of heroPages(figure)) {
      if (half) halved.add(page);
      else halved.delete(page);
      const other = half !== (sizes.get(page) ?? false);
      if (other && asked.has(page) && party.includes(figure)) changed.push(page);
    }
  }
  request(scene, changed, true);
}

/** To be told all the time who plays: somebody may join, leave or change class on any floor. */
export function keepParty(scene: Phaser.Scene, classes: readonly HeroClassValue[]): void {
  const now = new Set(classes.map((heroClass) => FIGURES[heroClass]));
  if (now.size === party.length && party.every((figure) => now.has(figure))) return;
  party = [...now];
  halveHeroes(scene);
}

export interface HeroArt {
  figure: HeroFigure;
  page: string;
  /** Pixels along the canvas its frames were rendered on. */
  canvas: number;
}

/**
 * The figure of a class; another one stands in while its page is loading, and undefined while there is
 * none at all.
 */
export function heroArt(scene: Phaser.Scene, heroClass: HeroClassValue): HeroArt | undefined {
  const own = FIGURES[heroClass];
  if (!hasPage(scene, own)) request(scene, [own]);
  const figure = [own, ...HEROES].find((page) => hasPage(scene, page));
  if (!figure) return undefined;
  wornAt.set(figure, performance.now());
  // All are rendered on the same canvas; what is shown may be half of it (halfPages.ts).
  return { figure, page: figure, canvas: HERO_CANVAS };
}

/**
 * The page of a hero's weapon ("w") or added armour ("a"). It is loaded when somebody first wears
 * it; until then the next plainer one that is there is shown, or nothing.
 */
export function wornPage(
  scene: Phaser.Scene,
  figure: HeroFigure,
  part: "w" | "a",
  look: number,
): string | undefined {
  const wanted = gearPage(figure, part, look);
  const own = wanted && GEAR.includes(wanted) ? wanted : undefined;
  if (own && !hasPage(scene, own)) request(scene, [own]);
  if (own) wornAt.set(own, performance.now());
  for (let lower = look; lower >= 0; lower--) {
    const page = gearPage(figure, part, lower);
    if (!page || !hasPage(scene, page)) continue;
    wornAt.set(page, performance.now());
    return page;
  }
  return undefined;
}

/** Draws an image at its size in the room, whatever canvas its present frame was rendered on. */
export function fit(image: Phaser.GameObjects.Image, size = 1): Phaser.GameObjects.Image {
  return image.setScale((SPRITE_SCALE * size * CANVAS) / image.frame.realWidth);
}

export function sprite(
  scene: Phaser.Scene,
  frame: string,
  x = 0,
  y = 0,
  page = ATLAS,
): Phaser.GameObjects.Image {
  return fit(scene.add.image(x, y, page, frame).setOrigin(ORIGIN.x, ORIGIN.y));
}
