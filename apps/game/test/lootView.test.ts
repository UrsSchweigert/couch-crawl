import type Phaser from "phaser";
import { describe, expect, it, vi } from "vitest";
import type { Room } from "@couch-crawl/sim";
import { LootView } from "../src/lootView";

const put = vi.fn();
let there = true;
const chest = {};
const stand = vi.fn();
const image: Record<string, unknown> = {};
const tints: unknown[] = [];
for (const name of ["Frame", "Position", "Depth", "Visible"]) image[`set${name}`] = () => image;
image["setTint"] = (tint: unknown) => (tints.push(tint), image);

vi.mock("phaser", () => ({ default: {} }));
vi.mock("../src/decor", () => ({}));
vi.mock("../src/secretLooks", () => ({}));
vi.mock("../src/scenery", () => ({ LITTER_DEPTH: -9 }));
vi.mock("../src/places", () => ({ placeLook: () => ({ page: "crypt", trap: {} }) }));
vi.mock("../src/art", () => ({ hasPage: () => true, sprite: () => image }));
vi.mock("../src/smalls", () => ({
  chestFrame: () => "strongbox",
  Smalls: class {
    get ready(): boolean {
      return there;
    }
    put = put;
    constructor(...[, , , made]: [unknown, unknown, unknown, (image: unknown) => void]) {
      made(chest);
    }
    done(): void {}
  },
}));

const pips: { color: number; x: number }[] = [];
let color = 0;
const graphics: Record<string, unknown> = {
  setDepth: () => graphics,
  clear: () => (pips.length = 0),
  fillStyle: (to: number) => (color = to),
  fillCircle: (x: number) => pips.push({ color, x }),
};
const scene = { add: { graphics: () => graphics } } as unknown as Phaser.Scene;
const room = { walls: [], containers: [], traps: [], level: 2 } as unknown as Room;
const GEAR = 2;

const show = (rarity: number | undefined, kind = GEAR): void => {
  const view = new LootView(scene, () => true, false, stand);
  const drops = [{ x: 100, y: 100, kind, rarity }];
  view.view(room, { broken: new Set(), traps: new Map(), drops }, 0);
};

describe("gear on the ground", () => {
  it("has as many pips as its rarity counts, all of the same gold on a dark rim", () => {
    const used = new Set<string>();
    for (let rarity = 1; rarity <= 5; rarity++) {
      show(rarity);
      const colors = [...new Set(pips.map((pip) => pip.color))];
      used.add(colors.join());
      expect(colors).toHaveLength(2);
      for (const each of colors)
        expect(pips.filter((pip) => pip.color === each)).toHaveLength(rarity);
    }
    expect(used).toEqual(new Set([`${0x1c120a},${0xffc83d}`]));
  });

  it("lies in the same chest whatever its rarity", () => {
    put.mockClear();
    for (let rarity = 1; rarity <= 5; rarity++) show(rarity);
    expect(new Set(put.mock.calls.map((call) => JSON.stringify(call))).size).toBe(1);
    expect(put.mock.calls[0]![3]).not.toHaveProperty("tint");
  });

  it("gives a chest the shadows of what stands on the floor", () => {
    stand.mockClear();
    show(3);
    expect(stand).toHaveBeenCalledTimes(1);
    expect(stand).toHaveBeenCalledWith(chest, true, expect.any(Number));
  });

  it("has no colour before the chest is there either, and nothing else has pips", () => {
    there = false;
    show(5);
    show(undefined, 0);
    expect(tints).toEqual([]);
    expect(pips).toEqual([]);
    there = true;
  });
});
