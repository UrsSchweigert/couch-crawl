import { HOLIDAYS, type Holiday } from "@couch-crawl/protocol";
import { FINAL_FLOOR, type Point, type Room, generateFloor, isSolidAt } from "@couch-crawl/sim";
import { describe, expect, it } from "vitest";
import { type Decoration, decorations, fires } from "../src/decor";
import { living } from "../src/living";
import { Greeter, type Surprise, SURPRISES, holidayFrames, surprise } from "../src/surprise";

const SEEDS = Array.from({ length: 5 }, (_, i) => i * 7919 + 1);
const LEVELS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const WAYS: Holiday[] = ["christmas", "diwali", "valentine", "pride"];

function floor(seed: number, level: number) {
  const room = generateFloor(seed, level);
  const lights = fires(room);
  const things = decorations(room, lights);
  const plants = living(room, lights, things).sprouts;
  return { room, lights, things, plants };
}
const on = (seed: number, level: number, holiday: Holiday): Surprise | undefined => {
  const { room, lights, things, plants } = floor(seed, level);
  return surprise(room, holiday, lights, things, plants);
};
const apart = (a: Point, others: readonly Point[]): number =>
  Math.min(Infinity, ...others.map((b) => Math.hypot(a.x - b.x, a.y - b.y)));
const inArena = ({ arena }: Room, at: Point): boolean =>
  !!arena && Math.max(Math.abs(at.x - arena.x), Math.abs(at.y - arena.y)) <= arena.half;

describe("holiday surprises", () => {
  it("are in the same place for everybody, and elsewhere on another floor", () => {
    expect(on(7, 1, "christmas")).toEqual(on(7, 1, "christmas"));
    expect(on(8, 1, "christmas")).not.toEqual(on(7, 1, "christmas"));
  });

  it("are not in the yard, but in the last hall too", () => {
    expect(LEVELS.at(-1)).toBe(FINAL_FLOOR);
    expect(on(7, 0, "christmas")).toBeUndefined();
    expect(on(7, FINAL_FLOOR, "christmas")).toBeDefined();
  });

  it("are once on every floor below ground, clear of all that matters", () => {
    const without: string[] = [];
    for (const seed of SEEDS) {
      for (const level of LEVELS) {
        const { room, lights, things, plants } = floor(seed, level);
        const stairs = [room.exit, room.up].filter((at) => at !== undefined);
        for (const holiday of WAYS) {
          const name = `${holiday} on floor ${level} of ${seed}`;
          const found = surprise(room, holiday, lights, things, plants);
          if (!found) {
            without.push(name);
            continue;
          }
          const { front } = found;
          expect(isSolidAt(room, front.x, front.y), name).toBe(false);
          expect(apart(front, [...room.containers, ...room.traps]), name).toBeGreaterThan(55);
          expect(apart(front, room.doors), name).toBeGreaterThan(75);
          expect(apart(front, stairs), name).toBeGreaterThan(95);
          expect(inArena(room, front), name).toBe(false);
        }
      }
    }
    expect(without).toEqual([]);
  }, 600_000);

  it("hang in place of a banner at Pride where there is one", () => {
    const bannered = (things: readonly Decoration[], at: Surprise): boolean =>
      things.some((d) => d.cell === at.cell && d.frame.startsWith("banner"));
    let replaced = 0;
    for (const seed of SEEDS) {
      const { room, lights, things } = floor(seed, 1);
      const found = surprise(room, "pride", lights, things)!;
      expect(found.cell).toBeDefined();
      if (bannered(things, found)) replaced++;
    }
    expect(replaced).toBeGreaterThan(SEEDS.length / 2);
  });

  it("greet every hero who walks up, those who come together once", () => {
    const greeter = new Greeter();
    const at = { x: 0, y: 0 };
    const hero = (slot: number, x: number) => ({ slot, x, y: 0 });
    expect(greeter.greets(at, [hero(0, 200), hero(1, 300)], 0)).toBe(false);
    expect(greeter.greets(at, [hero(0, 50), hero(1, 300)], 100)).toBe(true);
    expect(greeter.greets(at, [hero(0, 40), hero(1, 60)], 200)).toBe(false);
    // One who stands there does not keep the next from being greeted.
    expect(greeter.greets(at, [hero(0, 40), hero(1, 40), hero(2, 50)], 5000)).toBe(true);
    expect(greeter.greets(at, [hero(0, 100)], 9000)).toBe(false);
    expect(greeter.greets(at, [hero(0, 50)], 9100)).toBe(false);
    expect(greeter.greets(at, [hero(0, 200)], 9200)).toBe(false);
    expect(greeter.greets(at, [hero(0, 50)], 12000)).toBe(true);
  });

  it("have a look with a colour to sparkle in, and their frames", () => {
    expect(Object.keys(SURPRISES)).toEqual([...HOLIDAYS]);
    // One floor for all of them: building it anew for each timed out on a busy machine.
    const { room, lights, things, plants } = floor(7, 1);
    for (const holiday of HOLIDAYS) {
      expect(SURPRISES[holiday].sparks.length).toBeGreaterThan(1);
      const found = surprise(room, holiday, lights, things, plants)!;
      expect(holidayFrames(holiday)).toContain(found.frame);
    }
  });
});
