/** What the gallery shows, worked out from the names of files and frames. No DOM, tested in Node. */

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A frame as the atlas JSON has it: trimmed out of a larger canvas. */
export interface AtlasFrame {
  frame: Rect;
  spriteSourceSize: Rect;
}

export interface Picture extends AtlasFrame {
  page: string;
  /** The layer that takes the player's colour. */
  cloth?: Rect & { at: Rect };
}

export interface Clip {
  name: string;
  /** `directions[d][i]` is frame i seen in direction d. */
  directions: Picture[][];
}

export interface Figure {
  name: string;
  clips: Clip[];
  dyed: boolean;
}

export interface Piece {
  name: string;
  /** Its variants, or its frames if `moving`. */
  pictures: Picture[];
  moving: boolean;
}

export interface Place {
  page: string;
  pieces: Piece[];
}

/** Still pictures whose numbers are the steps of a movement, not variants. */
export const MOVING: readonly string[] = ["flame", "door", "hanukkah"];

const FIGURE_FRAME = /^([a-z0-9]+)_([a-zA-Z]+)_(\d)_(\d\d)$/;

/** The order a figure's clips are shown in; others follow. */
const CLIP_ORDER = ["idle", "walk", "run", "swing", "attack", "charge", "shielded", "die", "down"];
const clipRank = (clip: string): number => (CLIP_ORDER.indexOf(clip) + 100) % 100;

/** Figures and still pieces of all pages; a figure may be spread over several. */
export function listAtlas(pages: ReadonlyMap<string, Readonly<Record<string, AtlasFrame>>>): {
  figures: Figure[];
  places: Place[];
} {
  const figures = new Map<string, Map<string, Picture[][]>>();
  const dyed = new Set<string>();
  const places: Place[] = [];
  // The four places have pieces of the same names, so a name alone does not say which is meant.
  const all: [string, Picture][] = [];
  const named = new Map<string, Picture>();
  for (const [page, frames] of pages) {
    for (const [name, { frame, spriteSourceSize }] of Object.entries(frames)) {
      const picture: Picture = { page, frame, spriteSourceSize };
      all.push([name, picture]);
      named.set(name, picture);
    }
  }
  const stills = new Map<string, Map<string, [number, Picture][]>>();
  for (const [name, picture] of all) {
    if (name.endsWith("_c") && named.has(name.slice(0, -2))) continue;
    const cloth = named.get(`${name}_c`);
    if (cloth) picture.cloth = { ...cloth.frame, at: cloth.spriteSourceSize };
    const match = FIGURE_FRAME.exec(name);
    if (match) {
      const [, figure, clip, direction, index] = match as unknown as string[];
      const clips = figures.get(figure!) ?? new Map<string, Picture[][]>();
      figures.set(figure!, clips);
      const directions = clips.get(clip!) ?? [];
      clips.set(clip!, directions);
      (directions[Number(direction)] ??= [])[Number(index)] = picture;
      if (cloth) dyed.add(figure!);
    } else {
      const [, stem, number] = /^(.*?)(\d*)$/.exec(name)!;
      // The two digits of a floor or wall piece are a kind and a variant: keep them in order.
      const pieces = stills.get(picture.page) ?? new Map<string, [number, Picture][]>();
      stills.set(picture.page, pieces);
      const key = stem || name;
      pieces.set(key, [...(pieces.get(key) ?? []), [Number(number), picture]]);
    }
  }
  for (const [page, pieces] of stills) {
    places.push({
      page,
      pieces: [...pieces]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([name, pictures]) => ({
          name,
          pictures: pictures.sort(([a], [b]) => a - b).map(([, picture]) => picture),
          moving: MOVING.includes(name),
        })),
    });
  }
  return {
    figures: [...figures].map(([name, clips]) => ({
      name,
      dyed: dyed.has(name),
      // A missing frame or direction must not stop the rest from showing.
      clips: [...clips]
        .sort(([a], [b]) => clipRank(a) - clipRank(b) || a.localeCompare(b))
        .map(([clip, directions]) => ({
          name: clip,
          directions: [...directions].filter(Boolean).map((frames) => frames.filter(Boolean)),
        })),
    })),
    places: places.sort((a, b) => a.page.localeCompare(b.page)),
  };
}

/** Heroes wear the player's colour, bosses are known to the game, all others are fiends. */
export function groupFigures(
  figures: readonly Figure[],
  bosses: readonly string[],
  order: readonly string[],
): { heroes: Figure[]; fiends: Figure[]; bosses: Figure[] } {
  const rank = (figure: Figure) => {
    const at = order.indexOf(figure.name);
    return at < 0 ? order.length : at;
  };
  const sorted = [...figures].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
  return {
    heroes: sorted.filter((figure) => figure.dyed),
    fiends: sorted.filter((figure) => !figure.dyed && !bosses.includes(figure.name)),
    bosses: sorted.filter((figure) => !figure.dyed && bosses.includes(figure.name)),
  };
}

/** The smallest part of the frames' common canvas that holds all of them. */
export function bounds(pictures: readonly Picture[]): Rect {
  let [left, top, right, bottom] = [Infinity, Infinity, 0, 0];
  for (const { spriteSourceSize: at } of pictures) {
    left = Math.min(left, at.x);
    top = Math.min(top, at.y);
    right = Math.max(right, at.x + at.w);
    bottom = Math.max(bottom, at.y + at.h);
  }
  return pictures.length
    ? { x: left, y: top, w: right - left, h: bottom - top }
    : { x: 0, y: 0, w: 0, h: 0 };
}

/** Milliseconds a frame of a clip stands in the gallery, about as in the game. */
export const frameMs = (clip: string): number =>
  clip === "idle" || clip === "shielded"
    ? 220
    : clip === "run" || clip === "walk"
      ? 100
      : clip === "swing"
        ? 70
        : 160;

/** Clips that end rest on their last frame for a while before starting over. */
export function frameAt(clip: string, count: number, time: number): number {
  const rest = clip === "die" || clip === "down" || clip === "swing" || clip === "door" ? 4 : 0;
  return Math.min(Math.floor(time / frameMs(clip)) % (count + rest), count - 1);
}

/** `name-1`, `name-2` ... are the variants of one sound. */
export function soundFamilies(files: readonly string[]): { family: string; files: string[] }[] {
  const families = new Map<string, string[]>();
  for (const file of files) {
    const family = file.replace(/-\d+$/, "");
    families.set(family, [...(families.get(family) ?? []), file]);
  }
  return [...families]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([family, names]) => ({
      family,
      files: names.sort((a, b) => a.localeCompare(b, "en", { numeric: true })),
    }));
}
