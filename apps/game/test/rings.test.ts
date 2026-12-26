import { describe, expect, it } from "vitest";
import { NO_QUESTS, type QuestState } from "@couch-crawl/protocol";
import { Quest, generateFloor, isPair, nodeOf, questSpots } from "@couch-crawl/sim";
import { Unlocked, type QuestSight } from "../src/questText";
import {
  COLUMN_ALPHA,
  COLUMN_MS,
  COLUMN_SPARKS,
  RING_SPARKS,
  RingClock,
  columnAt,
  columnSparks,
  ringSeen,
  dabs,
  ringSparks,
} from "../src/ringLooks";

/** The ring of a quest, and the widest there is: the King's card. */
const RADII = [136, 311];
const band = { radius: 136, from: 0, to: 1, wide: 1, fine: true };
const TIMES = Array.from({ length: 60 }, (_, i) => i * 0.173);

describe("a ring that fills", () => {
  it("reaches as far as the work is", () => {
    expect(dabs({ ...band, full: 0 }, 0)).toEqual([]);
    for (const full of [0.1, 0.5, 0.9, 1]) {
      const last = dabs({ ...band, full }, 1).at(-1)!;
      expect(Math.abs(last.share - full)).toBeLessThan(0.015);
    }
  });

  it("grows without a jump", () => {
    const light = (full: number): number =>
      dabs({ ...band, full }, 0).reduce((sum, { alpha }) => sum + alpha, 0);
    for (let full = 0; full < 1; full += 0.001) {
      const more = light(full + 0.001) - light(full);
      expect(more).toBeGreaterThan(-0.05);
      expect(more).toBeLessThan(0.25);
    }
  });

  it("has no gaps, and costs less with the lights off", () => {
    for (const radius of RADII) {
      const fine = dabs({ ...band, radius, full: 1 }, 0);
      const coarse = dabs({ ...band, radius, full: 1, fine: false }, 0);
      expect(fine.length).toBeLessThan(180);
      expect(coarse.length).toBeLessThan(fine.length * 0.7);
      for (const all of [fine, coarse]) {
        const apart = (Math.PI * 2 * radius) / all.length;
        for (const { size } of all) expect(apart).toBeLessThan(size / 6);
      }
    }
  });

  it("keeps its parts apart", () => {
    const part = dabs({ ...band, from: 0.3, to: 0.45, full: 1 }, 2);
    expect(part[0]!.share).toBeGreaterThan(0.3);
    expect(part.at(-1)!.share).toBeLessThan(0.45);
  });

  it("is thin and of few pieces where a place at the stairs is empty", () => {
    const empty = { ...band, radius: 90.5, full: 1, wide: 0.55, long: 3 };
    const all = dabs(empty, 0);
    expect(all.length).toBeLessThan(36);
    const apart = (Math.PI * 2 * empty.radius) / all.length;
    for (const { size } of all) expect(apart).toBeLessThan((size * empty.long) / 6);
  });

  it("is drawn only where it can be seen", () => {
    const view = { x: 1000, y: 500, width: 1280, height: 720 };
    expect(ringSeen(view, { x: 1600, y: 800 }, 90)).toBe(true);
    // Its middle is outside, its edge is not.
    expect(ringSeen(view, { x: 920, y: 800 }, 90)).toBe(true);
    for (const [x, y] of [
      [800, 800],
      [2500, 800],
      [1600, 300],
      [1600, 1400],
    ] as const)
      expect(ringSeen(view, { x, y }, 90)).toBe(false);
    // A column stands far above its foot.
    expect(ringSeen(view, { x: 1600, y: 1400 }, 90, 480)).toBe(true);
  });

  it("sends up motes from its full part only", () => {
    expect(ringSparks(0, 5, RING_SPARKS)).toEqual([]);
    for (const t of TIMES) {
      const sparks = ringSparks(0.4, t, RING_SPARKS);
      expect(sparks).toHaveLength(RING_SPARKS);
      for (const { share, up, alpha } of sparks) {
        expect(share).toBeGreaterThanOrEqual(0);
        expect(share).toBeLessThanOrEqual(0.4);
        expect(up).toBeLessThan(70);
        expect(alpha).toBeGreaterThanOrEqual(0);
        expect(alpha).toBeLessThanOrEqual(1);
      }
    }
  });
});

describe("work told in tenths", () => {
  /** One hero at a cage, whose 180 ticks come as tenths rounded up. */
  const told = (ms: number): number => Math.ceil(Math.min(ms / 3000, 1) * 10) / 10;

  it("runs on evenly, and stays close to the truth", () => {
    const clock = new RingClock();
    const seen: number[] = [];
    for (let ms = 16; ms <= 3000; ms += 16) {
      seen.push(clock.at("cage", told(ms), 16));
      clock.done();
      expect(Math.abs(seen.at(-1)! - ms / 3000)).toBeLessThan(0.1);
    }
    const steps = seen.slice(1).map((value, i) => value - seen[i]!);
    expect(Math.min(...steps)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...steps)).toBeLessThan(0.012);
  });

  it("runs back when everybody leaves, down to nothing", () => {
    const clock = new RingClock();
    clock.at("cage", 0.5, 400);
    for (let i = 0; i < 100; i++) clock.at("cage", 0, 16);
    expect(clock.at("cage", 0, 16)).toBe(0);
  });

  it("forgets a ring that is gone", () => {
    const clock = new RingClock();
    clock.at("cage", 1, 2000);
    clock.done();
    clock.done();
    expect(clock.at("cage", 0, 16)).toBe(0);
  });
});

describe("the column of light", () => {
  it("comes down, stays a moment and goes", () => {
    expect(columnAt(-1)).toBeUndefined();
    expect(columnAt(COLUMN_MS)).toBeUndefined();
    expect(columnAt(60)!.down).toBeLessThan(0.2);
    expect(columnAt(500)).toMatchObject({ down: 1, alpha: COLUMN_ALPHA });
    expect(columnAt(COLUMN_MS - 50)!.alpha).toBeLessThan(0.02);
  });

  it("never hides what is behind it", () => {
    for (let age = 0; age < COLUMN_MS; age += 20)
      expect(columnAt(age)!.alpha).toBeLessThanOrEqual(COLUMN_ALPHA);
    expect(COLUMN_ALPHA).toBeLessThan(0.8);
  });

  it("stands still where less motion is asked for", () => {
    for (const age of [0, 100, 1000, 2000])
      expect(columnAt(age, true)).toMatchObject({ down: 1, wide: 1, wave: 1 });
  });

  it("keeps its motes inside", () => {
    for (const { x, up } of TIMES.flatMap((t) => columnSparks(t * 200, COLUMN_SPARKS))) {
      expect(Math.abs(x)).toBeLessThanOrEqual(1);
      expect(up).toBeGreaterThanOrEqual(0);
      expect(up).toBeLessThan(1);
    }
  });
});

describe("what has been unlocked", () => {
  const room = generateFloor(42, 2);
  const cage = questSpots(room).find((s) => s.quest === Quest.Fifty && isPair(nodeOf(s)))!;
  const at = (done: number, floor = room, active = 1): QuestSight => {
    const quest: QuestState = { ...NO_QUESTS, active, done: [done, 0, 0, 0, 0, 0] };
    return { room: floor, quest, own: undefined, able: [], places: [], beaten: 0 };
  };
  const open = 1 << cage.node;

  it("is told once, and once for a cage and its winch", () => {
    const unlocked = new Unlocked();
    expect(unlocked.update(at(0))).toEqual([]);
    expect(unlocked.update(at(open))).toEqual([{ ...cage, part: 0 }]);
    expect(unlocked.update(at(open))).toEqual([]);
  });

  it("is nothing after the connection was gone for a while", () => {
    const unlocked = new Unlocked();
    const before = at(0);
    unlocked.update(before);
    unlocked.reset();
    unlocked.reset();
    // Connected again, and the server has yet to say how things are.
    expect(unlocked.update(before)).toEqual([]);
    expect(unlocked.update(at(open))).toEqual([]);
    expect(unlocked.update(at(open | (1 << (cage.node - 1))))).toHaveLength(1);
  });

  it("is nothing for whoever has just come, or changes floors", () => {
    const unlocked = new Unlocked();
    expect(unlocked.update(at(open))).toEqual([]);
    expect(unlocked.update(at(open | 1, generateFloor(41, 1)))).toEqual([]);
    expect(unlocked.moved).toBe(true);
    expect(unlocked.update(at(open | 1))).toEqual([]);
  });
});
