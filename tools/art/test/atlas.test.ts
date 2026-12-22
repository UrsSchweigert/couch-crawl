/// <reference types="node" />
/**
 * The packed atlas pages (tools/blender/pack.py) against the manifest: every frame is there,
 * inside its sheet, clear of its neighbours, and what is loaded at once stays small enough for an
 * office laptop (docs/specs/limits.md, "Atlas pages").
 */
import { readFileSync, statSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CLIPS, type Figure } from "../../../apps/game/src/anim";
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
/** Always loaded: `atlas` holds the room, the Warrior and the crypt's fiends, `heroes` the rest. */
const CORE = ["atlas", "heroes"];
/** Loaded when the party gets there, one at a time: a place's own sprites and its boss. */
const PLACES = ["crypt", "moss", "ice", "final"];
const PAGES = [...CORE, ...PLACES];
const frames: Record<string, Frame> = Object.assign({}, ...PAGES.map(read));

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

describe("the atlas", () => {
  it("has normal maps of the same size as its pages, none larger than 4096 either way", () => {
    for (const page of PAGES) {
      const [width, height] = webpSize(`${page}.webp`);
      expect(webpSize(`${page}_n.webp`), page).toEqual([width, height]);
      expect(Math.max(width, height), page).toBeLessThanOrEqual(4096);
    }
  });

  const download = (page: string): number =>
    [`${page}.webp`, `${page}_n.webp`, `${page}.json`]
      .map((name) => statSync(asset(name)).size)
      .reduce((a, b) => a + b);
  const memory = (page: string): number => {
    const [width, height] = webpSize(`${page}.webp`);
    return width * height * 8;
  };
  const sum = (values: number[]): number => values.reduce((a, b) => a + b, 0);

  it("downloads in under 8 MB at the start, and under 6 MB more for each place", () => {
    expect(sum(CORE.map(download))).toBeLessThan(8 * 2 ** 20);
    for (const page of PLACES) expect(download(page), page).toBeLessThan(6 * 2 ** 20);
  });

  it("takes under 256 MiB of graphics memory with one place loaded", () => {
    const most = sum(CORE.map(memory)) + Math.max(...PLACES.map(memory));
    expect(most).toBeLessThan(256 * 2 ** 20);
  });

  it("holds each frame on one page only", () => {
    const names = PAGES.flatMap((page) => Object.keys(read(page)));
    expect(names.length).toBe(new Set(names).size);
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
        expect(sourceSize, name).toEqual({ w: style.canvas, h: style.canvas });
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
        .filter(([, { spriteSourceSize: s }]) => {
          return s.x <= 0 || s.y <= 0 || s.x + s.w >= style.canvas || s.y + s.h >= style.canvas;
        })
        .map(([name]) => name),
    );
    expect(cut).toEqual([]);
  });
});
