import type Phaser from "phaser";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { HallState } from "@couch-crawl/protocol";
import type { Room } from "@couch-crawl/sim";
import { HallRenderer } from "../src/hallView";
import { toScreen } from "../src/view";

const put = vi.fn();
let there = true;
vi.mock("phaser", () => ({ default: { Math: { Vector2: class {} } } }));
const shades: number[][] = [];
vi.mock("../src/art", () => {
  const shade = {
    setDepth: () => shade,
    setVisible: () => shade,
    setPosition: (...to: number[]) => (shades.push(to), shade),
  };
  return { sprite: () => shade, fit: () => shade };
});
vi.mock("../src/smalls", () => ({
  Smalls: class {
    get ready(): boolean {
      return there;
    }
    put = put;
    done(): void {}
  },
}));

const circles: number[][] = [];
const flames: number[][] = [];
const graphics: unknown = new Proxy(
  {},
  {
    get:
      (_, name) =>
      (...to: number[]) => {
        if (name === "fillCircle") circles.push(to);
        if (name === "fillTriangle") flames.push(to);
        return graphics;
      },
  },
);
const scene = {
  add: { graphics: () => graphics },
  textures: { exists: () => false },
} as unknown as Phaser.Scene;
const room = { arena: { x: 0, y: 0 } } as unknown as Room;
const hall = (more: Partial<HallState>): HallState =>
  ({ puzzle: 0, plates: [], embers: [], hands: [], until: 5, ...more }) as unknown as HallState;
const hero = { slot: 2, x: 300, y: 100 };

describe("the embers of the King's hall", () => {
  beforeEach(() => {
    put.mockClear();
    circles.length = 0;
    flames.length = 0;
    shades.length = 0;
    there = true;
  });

  it("are coals, one where each lies and one in the hands of whoever carries it", () => {
    const view = new HallRenderer(scene, () => true);
    view.draw(room, hall({ embers: [[7, 50, 60]], hands: [2] }), [hero], undefined, 0);
    const [lying, held] = [toScreen(50, 60), toScreen(hero.x, hero.y)];
    expect(put.mock.calls.map((c) => c.slice(1, 3))).toEqual([
      [lying.x, lying.y],
      [held.x, expect.any(Number)],
    ]);
    // Only the one on the floor has a shadow there.
    expect(shades).toEqual([[lying.x, lying.y]]);
    const over = held.y - put.mock.calls[1]![2];
    expect(over).toBeGreaterThan(20);
    expect(over).toBeLessThan(50);
  });

  it("burn below the chin of whoever carries one", () => {
    const view = new HallRenderer(scene, () => true);
    for (let time = 0; time < 2000; time += 16)
      view.draw(room, hall({ hands: [2] }), [hero], undefined, time);
    const feet = toScreen(hero.x, hero.y).y;
    // The sixth number is how high the tip is; a hero is about 105 high.
    expect(Math.max(...flames.map((flame) => feet - flame[5]!))).toBeLessThan(74);
  });

  it("ask for names over them, only while there are any", () => {
    const view = new HallRenderer(scene, () => true);
    view.draw(room, hall({ hands: [2] }), [hero], undefined, 0);
    expect(view.embersShown).toBe(true);
    view.draw(room, hall({}), [hero], undefined, 0);
    expect(view.embersShown).toBe(false);
    view.draw(room, hall({ embers: [[7, 50, 60]] }), [hero], undefined, 0);
    view.draw(room, undefined, [hero], undefined, 0);
    expect(view.embersShown).toBe(false);
  });

  it("are drawn until their picture is there", () => {
    there = false;
    const view = new HallRenderer(scene, () => true);
    view.draw(room, hall({ hands: [2] }), [hero], undefined, 0);
    expect(put).not.toHaveBeenCalled();
    expect(circles).toHaveLength(3);
  });
});
