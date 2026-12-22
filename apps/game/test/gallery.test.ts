import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  bounds,
  frameAt,
  groupFigures,
  listAtlas,
  soundFamilies,
  type AtlasFrame,
} from "../src/gallery/listing";

const frame = (x = 0, y = 0): AtlasFrame => ({
  frame: { x: 0, y: 0, w: 10, h: 20 },
  spriteSourceSize: { x, y, w: 10, h: 20 },
});

describe("gallery listing", () => {
  const listed = listAtlas(
    new Map<string, Record<string, AtlasFrame>>([
      ["hero", { hero_run_0_01: frame(), hero_run_0_00: frame(), hero_run_0_00_c: frame(1, 2) }],
      ["boss", { boss_die_1_00: frame() }],
      ["boss2", { boss_die_1_01: frame() }],
      ["hall", { rock1: frame(), rock0: frame(), flame0: frame(), pillar: frame() }],
    ]),
  );

  it("puts figures together across pages, with their colour layers", () => {
    const [hero, boss] = listed.figures;
    expect(hero!.dyed).toBe(true);
    expect(hero!.clips[0]!.directions[0]).toHaveLength(2);
    expect(hero!.clips[0]!.directions[0]![0]!.cloth?.at).toMatchObject({ x: 1, y: 2 });
    expect(boss!.clips[0]!.directions[0]!.map((picture) => picture.page)).toEqual([
      "boss",
      "boss2",
    ]);
  });

  it("groups still pictures by name, and knows which move", () => {
    expect(listed.places).toHaveLength(1);
    expect(listed.places[0]!.pieces.map((p) => [p.name, p.pictures.length, p.moving])).toEqual([
      ["flame", 1, true],
      ["pillar", 1, false],
      ["rock", 2, false],
    ]);
  });

  it("sorts figures into heroes, fiends and bosses", () => {
    const groups = groupFigures(listed.figures, ["boss"], []);
    expect(groups.heroes.map((f) => f.name)).toEqual(["hero"]);
    expect(groups.bosses.map((f) => f.name)).toEqual(["boss"]);
    expect(groups.fiends).toEqual([]);
  });

  it("finds the canvas that holds all frames", () => {
    const pictures = [frame(5, 5), frame(20, 0)].map((f) => ({ ...f, page: "a" }));
    expect(bounds(pictures)).toEqual({ x: 5, y: 0, w: 25, h: 25 });
  });

  it("loops a walk and rests on the end of a fall", () => {
    expect(frameAt("walk", 8, 850)).toBe(0);
    expect(frameAt("die", 4, 160 * 6)).toBe(3);
    expect(frameAt("die", 4, 160 * 8)).toBe(0);
  });

  it("takes numbered files for variants of one sound", () => {
    expect(soundFamilies(["b-2", "a-b-1", "b-1"])).toEqual([
      { family: "a-b", files: ["a-b-1"] },
      { family: "b", files: ["b-1", "b-2"] },
    ]);
  });

  it("lists every frame of the atlas that is checked in", () => {
    const folder = new URL("../public/assets/atlas/", import.meta.url);
    const pages = new Map(
      readdirSync(folder)
        .filter((file) => file.endsWith(".json"))
        .map((file) => {
          const json = JSON.parse(readFileSync(new URL(file, folder), "utf8"));
          return [file, json.frames as Record<string, AtlasFrame>] as const;
        }),
    );
    const { figures, places } = listAtlas(pages);
    let listed = 0;
    for (const figure of figures) {
      for (const picture of figure.clips.flatMap((clip) => clip.directions.flat())) {
        listed += picture.cloth ? 2 : 1;
      }
    }
    for (const place of places) for (const piece of place.pieces) listed += piece.pictures.length;
    const total = [...pages.values()].reduce((sum, frames) => sum + Object.keys(frames).length, 0);
    expect(listed).toBe(total);
  });
});
