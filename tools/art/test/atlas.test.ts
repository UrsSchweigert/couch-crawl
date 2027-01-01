/// <reference types="node" />
/**
 * The packed atlas pages (tools/blender/pack.py) against the manifest: every frame is there,
 * inside its sheet, clear of its neighbours, and what is loaded at once stays small enough for an
 * office laptop (docs/specs/limits.md, "Atlas pages").
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CLIPS, type Figure, fiend } from "../../../apps/game/src/anim";
import { BOSS_LOOKS } from "../../../apps/game/src/bossArt";
import {
  BELL_PAGE,
  COAT_PAGES,
  FIGURE_PAGES,
  FLOOR_PAGES,
  GEAR_PAGES,
  HERO_FIGURES,
  HERO_MIB,
  HEROES_MIB,
  HOLIDAY_PAGE,
  HOST_PAGE,
  KEEPER_PAGE,
  PLACE_PAGES,
  PLAIN_PAGES,
  QUEST_PAGE,
  SHRINE_PAGE,
  SMALLS_PAGE,
  THROWS_PAGES,
  namedPageOf,
  secretPageOf,
  staffPageOf,
  VILLAGE_PAGE,
  floorPages,
  halvedHeroes,
  halvedPages,
  keptPages,
  nearPages,
  type HeroFigure,
} from "../../../apps/game/src/pages";
import { villageSize } from "../../../apps/game/src/village";
import { SECRET_THINGS, namedFrame, secretFrame } from "../../../apps/game/src/secretLooks";
import { SHRINE_LOOKS } from "../../../apps/game/src/shrineLooks";
import { staffFrames } from "../../../apps/game/src/staffLooks";
import { ROCKET, holidayFrames } from "../../../apps/game/src/surprise";
import { HOLIDAYS } from "../../../packages/protocol/src/holidays";
import manifest from "../manifest.json";
import style from "../style.json";

interface Frame {
  frame: { x: number; y: number; w: number; h: number };
  spriteSourceSize: { x: number; y: number; w: number; h: number };
  sourceSize: { w: number; h: number };
}

const asset = (name: string): URL =>
  new URL(`../../../apps/game/public/assets/atlas/${name}`, import.meta.url);
const read = (page: string): Record<string, Frame> =>
  (JSON.parse(readFileSync(asset(`${page}.json`), "utf8")) as { frames: Record<string, Frame> })
    .frames;
/**
 * Measured, plus a little; what the floors kept would take as original pages. Compressed: a
 * quarter. It was 600 while floor 10 was kept beside floor 9.
 */
const MOST_MIB = 480;
/** The same for one floor, which is all that is kept of the original pages. */
const MOST_ORIGINAL_MIB = 480;
/**
 * The Casting Hall with all four bosses (docs/specs/foundry.md), which no other floor is kept with.
 * Its limits are its own: of compressed pages a quarter of this is held, of original ones all of it,
 * so there the bosses come at half their size.
 */
const CASTING_HALL = 13;
const MOST_HALL_MIB = 640;
const MOST_ORIGINAL_HALL_MIB = 330;
/**
 * Limits of their own for parties with a Battlemage or a Rogue (owner, 2027-01-01), counted in
 * original pages where only compressed ones are held, a quarter of it: 150 MiB on a floor, 190 in the
 * Casting Hall, and 65 for all weapons and armour at once. All five figures take 276.
 */
const MOST_PARTY_MIB = 600;
const MOST_PARTY_HALL_MIB = 760;
const MOST_PARTY_GEAR_MIB = 270;
const MOST_PARTY_GEAR_MB = 12;
/** Always loaded: `atlas` holds the room, `living` its plants and critters. */
const CORE = ["atlas", "living"];
/** The three classes there were first; no party of theirs takes more than it did then. */
const FIRST: readonly HeroFigure[] = ["warrior", "cleric", "ranger"];
/** Every party that is different to the graphics memory: who plays, not how many of each. */
const PARTIES: HeroFigure[][] = Array.from({ length: 2 ** HERO_FIGURES.length - 1 }, (_, i) =>
  HERO_FIGURES.filter((_hero, bit) => (i + 1) & (1 << bit)),
);
const isFirst = (party: readonly HeroFigure[]): boolean =>
  party.every((figure) => FIRST.includes(figure));
const named = (party: readonly HeroFigure[]): string => party.join(" ");
/** The yard, the ten floors and the two of the Foundry; the Casting Hall has limits of its own. */
const LEVELS = Array.from({ length: 13 }, (_, level) => level);
/** One at a time, and only in its season. */
const HOLIDAY_PAGES = HOLIDAYS.map((holiday) => `${HOLIDAY_PAGE}${holiday}`);
/** One at a time too: that of the floor the party is on. */
const STAFF_PAGES = [...new Set(LEVELS.flatMap((level) => staffPageOf(level) ?? []))];
/** One at a time too: that of the place the party is in. */
const NAMED_PAGES = [...new Set(LEVELS.flatMap((level) => namedPageOf(level) ?? []))];
const SECRET_PAGES = [...new Set(LEVELS.flatMap((level) => secretPageOf(level) ?? []))];
/** Better weapons and armour, loaded once somebody wears them. */
const GEAR = GEAR_PAGES.filter((page) => !PLAIN_PAGES.includes(page));
/** All of them at once, which takes a party that wears every look of every class. */
const MOST_GEAR_MIB = 160;
/** The things of one place's secrets. */
const MOST_SECRETS_MIB = 3;
const PAGES = [
  ...CORE,
  ...HERO_FIGURES,
  ...PLAIN_PAGES,
  ...GEAR,
  ...FLOOR_PAGES,
  ...HOLIDAY_PAGES,
  QUEST_PAGE,
  ...STAFF_PAGES,
  HOST_PAGE,
  KEEPER_PAGE,
  SHRINE_PAGE,
  BELL_PAGE,
  SMALLS_PAGE,
  ...Object.values(THROWS_PAGES as Record<number, string>),
  ...SECRET_PAGES,
  ...NAMED_PAGES,
];
const frames: Record<string, Frame> = Object.assign({}, ...PAGES.map(read));

const SHRINE_FRAMES = Object.values(SHRINE_LOOKS).map(({ frame }) => frame);
const village = read(VILLAGE_PAGE);

/** Width and height from the header of a WebP file. */
function webpSize(name: string): [number, number] {
  const data = readFileSync(asset(name));
  expect(data.toString("latin1", 8, 12)).toBe("WEBP");
  const chunk = data.toString("latin1", 12, 16);
  if (chunk === "VP8X") return [data.readUIntLE(24, 3) + 1, data.readUIntLE(27, 3) + 1];
  if (chunk === "VP8 ") return [data.readUInt16LE(26) & 0x3fff, data.readUInt16LE(28) & 0x3fff];
  const bits = data.readUInt32LE(21);
  return [(bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1];
}

const figures = manifest.assets.flatMap((entry) =>
  "animations" in entry
    ? [{ ...entry, animations: entry.animations as unknown as Record<string, number> }]
    : [],
);

/** What the boss of a floor throws. */
const throws = (level: number): string | undefined =>
  Object.entries(THROWS_PAGES as Record<number, string>).find(([type]) =>
    FIGURE_PAGES[Number(type)]!.some((page) => floorPages(level).includes(page)),
  )?.[1];

/** Landmarks, shrines, secrets, the Supper bell and what bosses throw are rendered less fine than the rest of the room, to spare graphics memory. */
const LANDMARK =
  /^(cask|statue|sheet\d|rug|gardenTree|tableShrooms|pool|bed[xy]\d|iceStack|stall|drift|flags[xy]|wallLamps[xy]|shrine[A-Z]\w+|staff[A-Z]\w+|secret[A-Z]\w+|bell[A-Z]\w+|throw[A-Z]\w+)$/;
const sharpOf = (id: string): number => manifest.assets.find((entry) => entry.id === id)!.sharp!;
/** Everything is rendered `sharp` times as fine but what pack.py draws, which is soft anyway. */
const canvasOf = (name: string): number => {
  if (name in village) return style.canvas * sharpOf("village") * villageSize(name);
  if (name in read(KEEPER_PAGE)) return style.canvas * sharpOf("keeper");
  if (name.startsWith("named")) return style.canvas * sharpOf("named-crypt");
  if (name.startsWith("ghost_")) return style.canvas * sharpOf("hostghost");
  if (name in read(SMALLS_PAGE)) return style.canvas * sharpOf("smalls");
  if (/^(shade|cast|flame\d)$/.test(name)) return style.canvas;
  return style.canvas * sharpOf(LANDMARK.test(name) ? "cellar" : "crypt");
};

describe("the atlas", () => {
  it("has normal maps of half the size of its pages, none larger than 4096 either way", () => {
    for (const page of PAGES) {
      const [width, height] = webpSize(`${page}.webp`);
      expect(webpSize(`${page}_n.webp`), page).toEqual([width / 2, height / 2]);
      expect(Math.max(width, height), page).toBeLessThanOrEqual(4096);
    }
  });

  const download = (page: string): number =>
    [`${page}.webp`, `${page}_n.webp`, `${page}.json`]
      .map((name) => statSync(asset(name)).size)
      .reduce((a, b) => a + b);
  const memory = (page: string): number => {
    const area = (name: string): number => webpSize(name).reduce((a, b) => a * b);
    return 4 * (area(`${page}.webp`) + area(`${page}_n.webp`));
  };
  const sum = (values: number[]): number => values.reduce((a, b) => a + b, 0);
  const plain = (figure: HeroFigure): number => memory(figure) + memory(`${figure}_w0`);
  /** What a party's figures and plain weapons take, as the game shows them. */
  const heroes = (party: readonly HeroFigure[], compressed: boolean): number => {
    const half = halvedHeroes(party, compressed);
    return sum(party.map((figure) => plain(figure) / (half.includes(figure) ? 4 : 1)));
  };

  it("downloads in under 10 MB at the start, and under 7 MB for what a floor adds", () => {
    for (const figure of HERO_FIGURES) {
      // One's own class, and the Clerics who come along; who else joins is loaded later.
      const own = [...new Set([figure, "cleric"])].flatMap((hero) => [hero, `${hero}_w0`]);
      expect(sum([...CORE, "surface", ...own].map(download)), figure).toBeLessThan(10 * 2 ** 20);
    }
    // The village comes after the start, under the loading screen.
    expect(download(VILLAGE_PAGE)).toBeLessThan(2 * 2 ** 20);
    for (const level of LEVELS.slice(1)) {
      const added = floorPages(level).filter((page) => !floorPages(level - 1).includes(page));
      expect(sum(added.map(download)), `floor ${level}`).toBeLessThan(7 * 2 ** 20);
    }
    // All four bosses at once; their files are fetched while the party is on floor 12.
    expect(nearPages(12, true)).toEqual(expect.arrayContaining(["finalboss", "casting"]));
    const hall = floorPages(CASTING_HALL).filter((page) => !floorPages(12).includes(page));
    expect(sum(hall.map(download))).toBeLessThan(17 * 2 ** 20);
  });

  it.each([
    ["the floor before and the next one loaded", true, MOST_MIB],
    ["only the floor itself loaded, as with the original pages", false, MOST_ORIGINAL_MIB],
  ])("keeps to its graphics memory with %s", (_, compressed, most) => {
    const holiday = Math.max(...HOLIDAY_PAGES.map(memory));
    expect(holiday).toBeLessThan(2 * 2 ** 20);
    for (const level of LEVELS) {
      const pages = [...CORE, ...keptPages(level, compressed)];
      const secrets = secretPageOf(level);
      const chest = namedPageOf(level);
      const staff = staffPageOf(level);
      const besides =
        holiday +
        memory(QUEST_PAGE) +
        memory(HOST_PAGE) +
        memory(KEEPER_PAGE) +
        memory(SHRINE_PAGE) +
        memory(SMALLS_PAGE) +
        (staff ? memory(staff) : 0) +
        (floorPages(level).includes("clapper") ? memory(BELL_PAGE) : 0) +
        (throws(level) ? memory(throws(level)!) : 0) +
        (chest ? memory(chest) : 0) +
        (secrets ? memory(secrets) : 0);
      const room = sum(pages.map(memory)) + besides;
      for (const party of PARTIES) {
        const held = room + heroes(party, compressed);
        const limit = compressed && !isFirst(party) ? MOST_PARTY_MIB : most;
        expect(held, `floor ${level}, ${named(party)}`).toBeLessThan(limit * 2 ** 20);
      }
    }
  });

  it.each([
    ["compressed ones", true, MOST_HALL_MIB],
    ["original ones", false, MOST_ORIGINAL_HALL_MIB],
  ])("keeps the hall of all four bosses to a limit of its own, of %s", (_, compressed, most) => {
    const half = halvedPages(CASTING_HALL, compressed);
    const four = [10, 11, 12, 13];
    expect(half).toEqual(compressed ? [] : four.flatMap((type) => FIGURE_PAGES[type]!));
    const pages = [...CORE, ...keptPages(CASTING_HALL, compressed)];
    const besides = [
      ...[QUEST_PAGE, HOST_PAGE, SHRINE_PAGE, SMALLS_PAGE, BELL_PAGE],
      ...four.map((type) => THROWS_PAGES[type]!),
    ];
    const held = sum(
      [...pages, ...besides].map((page) => memory(page) / (half.includes(page) ? 4 : 1)),
    );
    const holiday = Math.max(...HOLIDAY_PAGES.map(memory));
    for (const party of PARTIES) {
      const all = held + holiday + heroes(party, compressed);
      const limit = compressed && !isFirst(party) ? MOST_PARTY_HALL_MIB : most;
      expect(all / 2 ** 20, named(party)).toBeLessThan(limit);
    }
    // Only there: nobody else's bosses are less sharp.
    for (const level of LEVELS) expect(halvedPages(level, compressed)).toEqual([]);
  });

  it("has the floorkeeper's page small, for he is on nearly every floor", () => {
    expect(Object.keys(read(KEEPER_PAGE))).toEqual(["keeper0", "keeper1", "keeper2", "keeper3"]);
    expect(memory(KEEPER_PAGE)).toBeLessThan(0.5 * 2 ** 20);
    expect(download(KEEPER_PAGE)).toBeLessThan(60_000);
  });

  it("does not hold the last hall's pages before the party is there", () => {
    const most = (level: number): number =>
      (sum([...CORE, ...keptPages(level, true)].map(memory)) + heroes(FIRST, true)) / 2 ** 20;
    // 594 each when the hall was loaded ahead.
    expect(Math.ceil(most(9))).toBe(462);
    expect(Math.ceil(most(10))).toBe(310);
    // Nor the Casting Hall's on the floors above it.
    const hall = floorPages(CASTING_HALL).filter((page) => !floorPages(12).includes(page));
    expect(keptPages(12, true).filter((page) => hall.includes(page))).toEqual([]);
  });

  it("has a page for every fiend and boss, each with only its own frames", () => {
    for (const [type, pages] of Object.entries(FIGURE_PAGES)) {
      const names = pages.flatMap((page) => Object.keys(read(page)));
      const figure = BOSS_LOOKS[Number(type)]?.figure ?? fiend(Number(type));
      expect(
        names.filter((name) => !name.startsWith(`${figure}_`)),
        type,
      ).toEqual([]);
    }
  });

  it("has the fiends of the Foundry as the same films in a coat of their own", () => {
    for (const page of COAT_PAGES) {
      const plain = page.replace(/^hot/, "");
      const film = (of: string): string[] =>
        Object.keys(read(of)).map((name) => name.slice(name.indexOf("_")));
      expect(film(page).sort(), page).toEqual(film(plain).sort());
      expect(Object.keys(read(page)).every((name) => name.startsWith(`${page}_`))).toBe(true);
    }
    // Floors 1 to 10 load nothing of them, nor of the Foundry's stone.
    const old = LEVELS.slice(0, 11).flatMap((level) => [
      ...keptPages(level, true),
      ...nearPages(level, true),
    ]);
    const below: readonly string[] = [...COAT_PAGES, "foundry", "casting"];
    expect(old.filter((page) => below.includes(page))).toEqual([]);
  });

  it("is all there, with no page that nothing uses", () => {
    const files = readdirSync(asset("")).filter((name) => name.endsWith(".json"));
    expect(files.sort()).toEqual(PAGES.map((page) => `${page}.json`).sort());
    expect(new Set([...LEVELS, CASTING_HALL].flatMap(floorPages))).toEqual(new Set(FLOOR_PAGES));
  });

  it("has a small page for every holiday, with the frames of its surprise", () => {
    for (const holiday of HOLIDAYS) {
      const page = `${HOLIDAY_PAGE}${holiday}`;
      const extra = holiday === "newyear" ? [ROCKET] : [];
      expect(Object.keys(read(page)).sort()).toEqual([...holidayFrames(holiday), ...extra].sort());
      expect(download(page), page).toBeLessThan(60 * 2 ** 10);
    }
  });

  it("has every shrine waiting, its light alone, and spent", () => {
    const names = SHRINE_FRAMES.flatMap((frame) => ["", "Glow", "Spent"].map((end) => frame + end));
    expect(Object.keys(read(SHRINE_PAGE)).sort()).toEqual(names.sort());
    expect(memory(SHRINE_PAGE)).toBeLessThan(1.5 * 2 ** 20);
    expect(download(SHRINE_PAGE)).toBeLessThan(200 * 2 ** 10);
  });

  it("has what each boss throws on a small page", () => {
    for (const page of Object.values(THROWS_PAGES as Record<number, string>)) {
      expect(memory(page), page).toBeLessThan(2 * 2 ** 20);
      expect(download(page), page).toBeLessThan(100 * 2 ** 10);
    }
  });

  it("has the small things of every floor on a small page", () => {
    expect(memory(SMALLS_PAGE)).toBeLessThan(1.5 * 2 ** 20);
    expect(download(SMALLS_PAGE)).toBeLessThan(120 * 2 ** 10);
  });

  it("has the Supper bell on a small page", () => {
    expect(memory(BELL_PAGE)).toBeLessThan(1.5 * 2 ** 20);
    expect(download(BELL_PAGE)).toBeLessThan(100 * 2 ** 10);
  });

  it("has every thing of the King's Staff, to be done and done, on the floors that have them", () => {
    expect(STAFF_PAGES).toHaveLength(9);
    STAFF_PAGES.forEach((page, i) => {
      expect(Object.keys(read(page)).sort()).toEqual(staffFrames(i + 1).sort());
      expect(memory(page), page).toBeLessThan(2 * 2 ** 20);
      expect(download(page), page).toBeLessThan(120 * 2 ** 10);
    });
    expect(LEVELS.filter((level) => !staffPageOf(level))).toEqual([10, 11, 12]);
  });

  it("has everything of every kind of secret in the look of each place", () => {
    expect(SECRET_PAGES).toHaveLength(3);
    SECRET_PAGES.forEach((page, place) => {
      const names = SECRET_THINGS.map((thing) => secretFrame(1 + 3 * place, thing));
      expect(Object.keys(read(page)).sort()).toEqual(names.sort());
      expect(memory(page), page).toBeLessThan(MOST_SECRETS_MIB * 2 ** 20);
      expect(download(page), page).toBeLessThan(300 * 2 ** 10);
    });
  });

  it("has the chest with a name on it, shut and open, in the look of each place", () => {
    expect(NAMED_PAGES).toHaveLength(3);
    NAMED_PAGES.forEach((page, place) => {
      const names = [false, true].map((open) => namedFrame(1 + 3 * place, open));
      expect(Object.keys(read(page)).sort()).toEqual(names);
      expect(memory(page), page).toBeLessThan(0.4 * 2 ** 20);
      expect(download(page), page).toBeLessThan(40_000);
    });
  });

  it("holds each frame on one page only", () => {
    // But for the places: they have the same stone in their own colours, and copies of what
    // stands between their walls.
    const places: readonly string[] = PLACE_PAGES;
    const names = PAGES.flatMap((page) => (places.includes(page) ? [] : Object.keys(read(page))));
    expect(names.length).toBe(new Set(names).size);
  });

  it("has the same floors, walls and pillar on the page of each place", () => {
    const pieces = (page: string): string[] =>
      Object.keys(read(page)).filter((name) => /^(floor|wall[xy\d]|jamb|pillar)/.test(name));
    expect(pieces("crypt")).toHaveLength(75);
    for (const page of PLACE_PAGES) {
      // The Casting Hall is one open room: it has no pillar.
      const all = pieces("crypt").filter((name) => page !== "casting" || name !== "pillar");
      expect(pieces(page), page).toEqual(all);
    }
    // Of which four stand in the yard.
    expect(pieces("atlas")).toEqual(["pillar"]);
  });

  it("copies to a place's page what often stands between its walls", () => {
    for (const page of PLACE_PAGES) {
      const has = (name: string): boolean => name in read(page);
      // Below the King the melt gives the light: no torches, nor chains. The hall has no doors either.
      const often =
        page === "foundry"
          ? ["door0", "barrel", "crate", "flame0"]
          : page === "casting"
            ? ["castFontLit", "castFontUnlit", "flame0"]
            : ["door0", "torchx", "chainsy"];
      expect(often.every(has), page).toBe(true);
    }
  });

  it("holds every frame of every figure in the manifest, and cloth for the heroes", () => {
    const missing: string[] = [];
    for (const figure of figures) {
      for (const [clip, count] of Object.entries(figure.animations)) {
        for (let d = 0; d < figure.directions!; d++) {
          for (let i = 0; i < count; i++) {
            const name = `${figure.id}_${clip}_${d}_${String(i).padStart(2, "0")}`;
            if (!(name in frames)) missing.push(name);
            if (figure.kind === "character" && !(`${name}_c` in frames)) missing.push(`${name}_c`);
          }
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("shows a party at half size whose figures would be too much as original pages", () => {
    for (const figure of HERO_FIGURES) {
      expect(HERO_MIB[figure], figure).toBeCloseTo(plain(figure) / 2 ** 20, 0);
    }
    for (const party of PARTIES) {
      expect(halvedHeroes(party, true), named(party)).toEqual([]);
      const all = sum(party.map((figure) => HERO_MIB[figure]));
      expect(halvedHeroes(party, false), named(party)).toEqual(all > HEROES_MIB ? party : []);
      if (party.length > 3) expect(all, named(party)).toBeGreaterThan(HEROES_MIB);
    }
    // Nothing changes for those who were there first.
    expect(halvedHeroes(FIRST, false)).toEqual([]);
  });

  it("adds little for better weapons and armour, even if a party wears all of them at once", () => {
    const worn = (party: readonly HeroFigure[]): string[] =>
      GEAR.filter((page) => party.some((figure) => page.startsWith(`${figure}_`)));
    for (const party of PARTIES) {
      const pages = worn(party);
      const half = halvedHeroes(party, false).length > 0;
      const original = sum(pages.map(memory)) / (half ? 4 : 1);
      expect(original, named(party)).toBeLessThan(MOST_GEAR_MIB * 2 ** 20);
      const [most, mb] = isFirst(party)
        ? [MOST_GEAR_MIB, 8]
        : [MOST_PARTY_GEAR_MIB, MOST_PARTY_GEAR_MB];
      expect(sum(pages.map(memory)), named(party)).toBeLessThan(most * 2 ** 20);
      expect(sum(pages.map(download)), named(party)).toBeLessThan(mb * 2 ** 20);
    }
  });

  it("holds every frame of a hero's weapons and armour", () => {
    for (const { id, kind, layers = [] } of figures) {
      const pages = layers.map((layer) => `${id}_${layer}`);
      if (kind === "character") {
        expect(pages, id).toEqual(GEAR_PAGES.filter((page) => page.startsWith(id)));
      }
      const poses = Object.keys(read(id)).filter((name) => !name.endsWith("_c"));
      for (const page of pages) {
        const names = poses.map((name) => name.replace(id, page));
        expect(Object.keys(read(page)).sort(), page).toEqual(names.sort());
      }
    }
  });

  it("is what the game counts on", () => {
    const listed = Object.fromEntries(figures.map((f) => [f.id, f.animations]));
    for (const id of Object.keys(CLIPS) as Figure[]) expect(listed[id], id).toEqual(CLIPS[id]);
    // Every hero has the Warrior's clips, so one posing function serves them all.
    for (const hero of figures.filter((f) => f.kind === "character")) {
      expect(hero.animations, hero.id).toEqual(CLIPS.warrior);
    }
  });

  it("keeps every frame on its sheet, on its canvas and clear of the others", () => {
    for (const page of PAGES) {
      const [width, height] = webpSize(`${page}.webp`);
      const boxes = Object.entries(read(page));
      for (const [name, { frame, spriteSourceSize: cut, sourceSize }] of boxes) {
        const canvas = canvasOf(name);
        expect(sourceSize, name).toEqual({ w: canvas, h: canvas });
        expect(frame.x >= 0 && frame.x + frame.w <= width, name).toBe(true);
        expect(frame.y >= 0 && frame.y + frame.h <= height, name).toBe(true);
        expect(cut.x + cut.w <= sourceSize.w && cut.y + cut.h <= sourceSize.h, name).toBe(true);
      }
      const sorted = boxes.sort((a, b) => a[1].frame.y - b[1].frame.y);
      const overlapping: string[] = [];
      sorted.forEach(([name, { frame: a }], i) => {
        for (let j = i + 1; j < sorted.length; j++) {
          const [other, { frame: b }] = sorted[j]!;
          if (b.y >= a.y + a.h) break;
          if (a.x < b.x + b.w && b.x < a.x + a.w) overlapping.push(`${name} ${other}`);
        }
      });
      expect(overlapping, page).toEqual([]);
    }
  });

  it("does not cut off a figure at the edge of its canvas", () => {
    const cut = figures.flatMap((figure) =>
      Object.entries(frames)
        .filter(([name]) => name.startsWith(`${figure.id}_`))
        .filter(([name, { spriteSourceSize: s }]) => {
          const canvas = canvasOf(name);
          return s.x <= 0 || s.y <= 0 || s.x + s.w >= canvas || s.y + s.h >= canvas;
        })
        .map(([name]) => name),
    );
    expect(cut).toEqual([]);
  });
});
