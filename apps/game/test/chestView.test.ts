import type Phaser from "phaser";
import type { ChestRow } from "@couch-crawl/protocol";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ChestView, chestMarks } from "../src/chestView";
import { speak } from "../src/language";

vi.mock("phaser", () => ({ default: { Math: { Vector2: class {} } } }));
const left: number[] = [];
vi.mock("../src/art", () => ({
  chestPage: (_: unknown, level: number) => (level <= 9 ? "named-moss" : undefined),
  leaveChests: (_: unknown, level: number) => left.push(level),
  fit: (image: unknown) => image,
  sprite: (scene: { add: { image(): unknown } }) => scene.add.image(),
}));

/** Remembers what each of its setters was given last. */
class Fake {
  visible = true;
  readonly set: Record<string, unknown[]> = {};
}
const fake = (made: Fake[]): Fake => {
  const one = new Fake();
  made.push(one);
  const proxy: Fake = new Proxy(one, {
    get: (of, key: string) =>
      key === "visible"
        ? of.visible
        : (...given: unknown[]) => {
            of.set[key] = given;
            if (key === "setVisible") of.visible = given[0] as boolean;
            return proxy;
          },
  });
  return proxy;
};

let bodies: Fake[];
let names: Fake[];
let shadows: boolean[];
let view: ChestView;
const HERE = { x: 100, y: 100 };
const draw = (chests: ChestRow[], covered = false, level = 5): void =>
  view.draw(chests, level, 1, undefined, HERE, covered);
const label = (i: number): unknown => (names[i]!.visible ? names[i]!.set.setText![0] : undefined);

beforeEach(() => {
  [bodies, names, shadows] = [[], [], []];
  left.length = 0;
  const scene = { add: { image: () => fake(bodies), text: () => fake(names) } };
  view = new ChestView(
    scene as unknown as Phaser.Scene,
    () => true,
    (_, on) => shadows.push(on),
    10,
    (slot) => ["Anna", "Jonas"][slot]!,
  );
});
afterEach(() => speak("en"));

describe("the chests with a name on them", () => {
  it("say whose they are until they are open", () => {
    draw([
      [100, 100, 0, 0],
      [160, 100, 1, 0],
    ]);
    expect([label(0), label(1)]).toEqual(["For Anna", "For you"]);
    expect(bodies[0]!.set.setTexture).toEqual(["named-moss", "namedMoss"]);
    speak("de");
    draw([
      [100, 100, 0, 1],
      [160, 100, 1, 0],
    ]);
    expect([label(0), label(1)]).toEqual([undefined, "Für dich"]);
    expect(bodies[0]!.set.setTexture).toEqual(["named-moss", "namedMossOpen"]);
  });

  it("have a shadow each, and take it along when they go", () => {
    draw([[100, 100, 0, 0]]);
    expect(shadows).toEqual([true]);
    draw([]);
    expect([bodies[0]!.visible, names[0]!.visible, shadows]).toEqual([false, false, [true, false]]);
    draw([]);
    expect(shadows).toHaveLength(2);
    expect(left).toEqual([5, 5, 5]);
  });

  it("are not drawn out of view, nor their names under a window", () => {
    draw([[900, 100, 0, 0]]);
    expect(bodies).toHaveLength(0);
    draw([[100, 100, 0, 0]], true);
    expect([bodies[0]!.visible, names[0]!.visible]).toEqual([true, false]);
  });

  it("mark on the map only what waits for oneself", () => {
    const chests: ChestRow[] = [
      [1, 2, 0, 0],
      [3, 4, 1, 0],
      [5, 6, 1, 1],
    ];
    expect(chestMarks(chests, 1).map(({ x, y }) => [x, y])).toEqual([[3, 4]]);
  });
});
