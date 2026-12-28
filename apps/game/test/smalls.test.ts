import { readFileSync } from "node:fs";
import type Phaser from "phaser";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NET_RADIUS } from "../src/missiles";
import { SMALLS_PAGE, atlasPages } from "../src/pages";
import { BURRS } from "../src/plightView";
import { Smalls, chestFrame, spatFrame } from "../src/smalls";
import { toScreen } from "../src/view";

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

const page = JSON.parse(
  readFileSync(new URL("../public/assets/atlas/smalls.json", import.meta.url), "utf8"),
) as { frames: Record<string, { sourceSize: { w: number }; spriteSourceSize: { w: number } }> };
const frames = Object.keys(page.frames);
const numbered = (name: string, count: number): string[] =>
  Array.from({ length: count }, (_, i) => `${name}${i}`);

describe("the small things", () => {
  beforeEach(() => {
    shown.length = 0;
    there = false;
  });

  it("have a picture each, and none that nothing shows", () => {
    expect(frames.sort()).toEqual(
      [
        ...numbered("burr", BURRS),
        "arrow",
        "arrowFeathers",
        ...numbered("coal", 2),
        "deadLamp",
        "lampHook",
        ...["Crypt", "Moss", "Ice"].flatMap((place) => numbered(`spat${place}`, 4)),
        "net",
        "strongbox",
        "strongboxIce",
        "strongboxMoss",
      ].sort(),
    );
  });

  it("draw the net as wide as it holds: its hooks reach over the rim, by less than an eighth", () => {
    const { sourceSize, spriteSourceSize } = page.frames["net"]!;
    const wide = (spriteSourceSize.w / sourceSize.w) * 320; // at size 1, on the canvas of a sprite
    const rim = toScreen(NET_RADIUS, 0).x * Math.SQRT2; // half as wide on the screen
    expect(wide / 2 / rim).toBeGreaterThan(1);
    expect(wide / 2 / rim).toBeLessThan(1.125);
  });

  it("have a spat thing for every place, and for a place nobody drew one for", () => {
    for (const place of [0, 1, 2, 3])
      for (let step = 0; step < 9; step++) expect(frames).toContain(spatFrame(place, step));
    expect(spatFrame(1, 5)).toBe("spatMoss1");
  });

  it("have a chest for every floor, as it looks there", () => {
    expect([1, 4, 7, 10].map(chestFrame)).toEqual([
      "strongbox",
      "strongboxMoss",
      "strongboxIce",
      "strongbox",
    ]);
    for (let level = 0; level <= 10; level++) expect(frames).toContain(chestFrame(level));
  });

  it("come after the start, once a floor is there", () => {
    expect(atlasPages([`${SMALLS_PAGE}.json`])).toEqual([]);
  });

  it("show nothing until their page is there, and use their images again after that", () => {
    const made = vi.fn();
    const smalls = new Smalls({} as Phaser.Scene, () => true, 0, made);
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
    // Whoever gives them shadows hears of each once.
    expect(made).toHaveBeenCalledTimes(2);
    expect(shown.map((image) => image["setVisible"])).toEqual([[true], [false]]);
    expect(shown[0]).toMatchObject({ setPosition: [0, 2], setDepth: [3], scaleX: 0.2 });
  });
});
