import { FINAL_FLOOR, type Point, generateFloor, isSolidAt } from "@couch-crawl/sim";
import { describe, expect, it } from "vitest";
import page from "../public/assets/atlas/living.json";
import { type Home, Critter, FLIGHT, HABITS, compass } from "../src/critters";
import { decorations, fires } from "../src/decor";
import { FOG_DRIFT, type Living, flyerAt, fogAt, living } from "../src/living";
import { surfaceDecorations } from "../src/surface";
import { landmarkCells } from "../src/wallShape";

const SEEDS = [1, 7, 42, 4000000000];
const DOWN = [1, 3, 4, 6, 7, 9];

function lifeOf(seed: number, level: number): Living {
  const room = generateFloor(seed, level);
  const lights = fires(room);
  return living(room, lights, level === 0 ? surfaceDecorations(room) : decorations(room, lights));
}
const apart = (a: Point, others: readonly Point[]): number =>
  Math.min(Infinity, ...others.map((b) => Math.hypot(a.x - b.x, a.y - b.y)));

// Builds whole floors over and over: past the default 5 s on a busy machine or in CI.
describe("life on the floors", { timeout: 30_000 }, () => {
  it("is the same for everybody on a floor, and differs between floors", () => {
    expect(lifeOf(7, 1)).toEqual(lifeOf(7, 1));
    expect(lifeOf(8, 1)).not.toEqual(lifeOf(7, 1));
  });

  it("grows nothing out of casks, beds and stalls", () => {
    for (const level of [2, 5, 8]) {
      for (const seed of SEEDS) {
        const room = generateFloor(seed, level);
        const marks = landmarkCells(room);
        const grown = lifeOf(seed, level).sprouts.filter(({ frame }) =>
          /^(roots|frost)[xy]$/.test(frame),
        );
        expect(grown.length).toBeGreaterThan(0);
        // They start a little inside the wall they grow from.
        const wrong = grown.filter(({ x, y }) =>
          marks.has(Math.floor(y / room.tile) * room.columns + Math.floor(x / room.tile)),
        );
        expect(wrong).toEqual([]);
      }
    }
  });

  it("is in every place, each with its own, and in the yard only a little", () => {
    const kinds = (level: number): Set<string> =>
      new Set(lifeOf(7, level).critters.map((c) => c.kind));
    expect(kinds(1)).toEqual(new Set(["rat", "beetle"]));
    expect(kinds(4)).toEqual(new Set(["frog", "beetle"]));
    expect(kinds(7)).toEqual(new Set(["mouse"]));
    for (const level of DOWN) {
      const life = lifeOf(7, level);
      expect(life.sprouts.length).toBeGreaterThan(100);
      expect(life.fog.length).toBeGreaterThan(20);
      expect(life.flyers.length).toBeGreaterThan(20);
    }
    const yard = lifeOf(7, 0);
    expect(new Set(yard.critters.map((c) => c.kind))).toEqual(new Set(["sparrow"]));
    expect(yard.critters.length).toBeLessThan(20);
    expect([yard.sprouts, yard.fog]).toEqual([[], []]);
  });

  it("leaves the last hall clear", () => {
    for (const seed of SEEDS) {
      const none = { sprouts: [], critters: [], fog: [], flyers: [] };
      expect(lifeOf(seed, FINAL_FLOOR)).toEqual(none);
    }
  });

  it("keeps clear of finds, traps, doors, stairs and arenas", () => {
    for (const seed of SEEDS) {
      for (const level of DOWN) {
        const room = generateFloor(seed, level);
        const { sprouts, critters, fog, flyers } = lifeOf(seed, level);
        const stairs = [room.exit, room.up].filter((at) => at !== undefined);
        for (const at of critters) expect(isSolidAt(room, at.x, at.y)).toBe(false);
        // Plants may touch the foot of a wall, on its open side.
        for (const at of sprouts) expect(isSolidAt(room, at.x + 5, at.y + 5)).toBe(false);
        for (const at of [...sprouts, ...critters]) {
          expect(apart(at, [...room.containers, ...room.traps])).toBeGreaterThan(30);
          expect(apart(at, [...room.doors, ...stairs])).toBeGreaterThan(38);
        }
        for (const at of flyers) expect(apart(at, room.containers)).toBeGreaterThan(35);
        // Nor does fog drift over the plate of a trap.
        for (const bank of fog) {
          expect(apart(bank, [...room.traps, ...stairs])).toBeGreaterThan(bank.radius + FOG_DRIFT);
        }
        const { arena } = room;
        if (!arena) continue;
        for (const at of [...critters, ...fog]) {
          const off = Math.max(Math.abs(at.x - arena.x), Math.abs(at.y - arena.y));
          expect(off).toBeGreaterThan(arena.half);
        }
      }
    }
  });

  it("only uses pictures that are on its page", () => {
    const names = new Set(DOWN.flatMap((level) => lifeOf(7, level).sprouts.map((s) => s.frame)));
    for (const figure of ["rat", "beetle", "frog", "sparrow"]) {
      for (let d = 0; d < 8; d++) for (const step of [0, 1]) names.add(`${figure}${d}${step}`);
    }
    for (let d = 0; d < 8; d++) names.add(`sparrow${d}2`);
    expect([...names].filter((name) => !(name in page.frames))).toEqual([]);
    expect(Object.keys(page.frames).filter((name) => !names.has(name))).toEqual([]);
  });

  it("flies and drifts close to its place", () => {
    const { flyers, fog } = lifeOf(7, 4);
    for (let t = 0; t < 200; t += 1.7) {
      const at = flyerAt(flyers[0]!, t);
      expect(Math.abs(at.x - flyers[0]!.x)).toBeLessThanOrEqual(flyers[0]!.roam);
      expect(at.z).toBeGreaterThan(0);
      for (const swathe of [0, 1] as const) {
        const bank = fogAt(fog[0]!, swathe, t);
        expect(Math.abs(bank.x - fog[0]!.x)).toBeLessThanOrEqual(FOG_DRIFT);
        expect(bank.density).toBeGreaterThan(0);
        expect(bank.density).toBeLessThanOrEqual(1);
      }
    }
  });
});

describe("critters", () => {
  const home: Home = { x: 200, y: 200, kind: "rat", den: { x: 200, y: 105 }, seed: 5 };
  /** A room from 100 to 300 each way. */
  const blocked = (x: number, y: number): boolean => Math.min(x, y) < 100 || Math.max(x, y) > 300;
  const run = (critter: Critter, seconds: number, heroes: readonly Point[]): number => {
    let startled = 0;
    for (let t = 0; t < seconds; t += 1 / 60) if (critter.step(1 / 60, heroes)) startled++;
    return startled;
  };

  it("potter about near home while nobody comes", () => {
    const rat = new Critter(home, blocked);
    let moved = 0;
    for (let i = 0; i < 1800; i++) {
      rat.step(1 / 60, [{ x: 600, y: 600 }]);
      moved = Math.max(moved, Math.hypot(rat.x - home.x, rat.y - home.y));
      expect(rat.mood).not.toBe("fleeing");
    }
    expect(moved).toBeGreaterThan(8);
    expect(moved).toBeLessThan(45);
  });

  it("scatter once when a hero comes near, away from the hero, and are gone soon", () => {
    for (const kind of ["rat", "mouse", "beetle", "frog", "sparrow"] as const) {
      const critter = new Critter({ ...home, kind }, blocked);
      const hero = { x: 200, y: 200 + HABITS[kind].shy - 5 };
      expect(run(critter, 0.4, [hero]), kind).toBe(1);
      expect(critter.mood).toBe("fleeing");
      expect(Math.hypot(critter.x - hero.x, critter.y - hero.y)).toBeGreaterThan(HABITS[kind].shy);
      run(critter, FLIGHT, [hero]);
      expect([critter.mood, critter.alpha]).toEqual(["gone", 0]);
    }
  });

  it("never run into a wall, whichever way the hero comes from", () => {
    for (let i = 0; i < 12; i++) {
      const frog = new Critter({ ...home, kind: "frog", seed: i }, blocked);
      const hero = { x: 200 + 40 * Math.cos(i), y: 200 + 40 * Math.sin(i) };
      for (let n = 0; n < 120; n++) {
        frog.step(1 / 60, [hero]);
        expect(blocked(frog.x, frog.y)).toBe(false);
      }
    }
  });

  it("come back only when it has been quiet for a while", () => {
    const rat = new Critter(home, blocked);
    const hero = { x: 200, y: 240 };
    run(rat, 30, [hero]);
    expect(rat.mood).toBe("gone");
    run(rat, 1, [{ x: 900, y: 900 }]);
    expect(rat.mood).not.toBe("gone");
    expect(rat.alpha).toBeGreaterThan(0);
  });

  it("are seen from the nearest of eight directions", () => {
    expect([0, Math.PI / 2, -Math.PI / 4, Math.PI, -3.1].map(compass)).toEqual([0, 2, 7, 4, 4]);
  });
});
