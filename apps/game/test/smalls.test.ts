import { readFileSync } from "node:fs";
import type Phaser from "phaser";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SMALLS_PAGE, atlasPages } from "../src/pages";
import { BURRS } from "../src/plightView";
import { Smalls } from "../src/smalls";

const shown: Record<string, unknown>[] = [];
let there = false;
vi.mock("phaser", () => ({ default: {} }));
vi.mock("../src/bellView", () => ({ BellView: class {} }));
vi.mock("../src/ringView", () => ({ RingView: class {} }));
vi.mock("../src/art", () => ({
  smallsPage: () => (there ? "smalls" : undefined),
  fit: (image: Record<string, unknown>, size: number) => Object.assign(image, { scaleX: size }),
  sprite: () => {
    const fake: Record<string, unknown> = {};
    const image: unknown = new Proxy(fake, {
      get: (_, name: string) =>
        name.startsWith("set") ? (...to: unknown[]) => ((fake[name] = to), image) : fake[name],
    });
    shown.push(fake);
    return image;
  },
}));

const frames = Object.keys(
  JSON.parse(readFileSync(new URL("../public/assets/atlas/smalls.json", import.meta.url), "utf8"))
    .frames,
);
const numbered = (name: string, count: number): string[] =>
  Array.from({ length: count }, (_, i) => `${name}${i}`);

describe("the small things", () => {
  beforeEach(() => {
    shown.length = 0;
    there = false;
  });

  it("have a picture each, and none that nothing shows", () => {
    expect(frames.sort()).toEqual([...numbered("burr", BURRS), "deadLamp", "lampHook"].sort());
  });

  it("come after the start, once a floor is there", () => {
    expect(atlasPages([`${SMALLS_PAGE}.json`])).toEqual([]);
  });

  it("show nothing until their page is there, and use their images again after that", () => {
    const smalls = new Smalls({} as Phaser.Scene, () => true);
    smalls.put("burr0", 1, 2, { depth: 3 });
    smalls.done();
    expect(smalls.ready).toBe(false);
    expect(shown).toHaveLength(0);
    there = true;
    expect(smalls.ready).toBe(true);
    for (const count of [2, 1]) {
      for (let i = 0; i < count; i++) smalls.put("burr0", i, 2, { depth: 3, size: 0.5, long: 0.2 });
      smalls.done();
    }
    expect(shown).toHaveLength(2);
    expect(shown.map((image) => image["setVisible"])).toEqual([[true], [false]]);
    expect(shown[0]).toMatchObject({ setPosition: [0, 2], setDepth: [3], scaleX: 0.2 });
  });
});
