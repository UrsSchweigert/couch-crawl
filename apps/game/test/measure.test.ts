import { HeroClass, MAX_PLAYERS } from "@couch-crawl/protocol";
import {
  CASTING_HALL,
  EnemyState,
  MAX_ENEMIES,
  TICK_RATE,
  isBoss,
  isSolidAt,
  step,
} from "@couch-crawl/sim";
import { describe, expect, it } from "vitest";
import {
  AHEAD_MS,
  ASLEEP_MS,
  PART_MS,
  PATIENCE_MS,
  Run,
  SETTLE_MS,
  SessionFrames,
  hallParts,
  keepStanding,
  measuredInputs,
  measuredWorld,
  parts,
} from "../src/measure";

const FRAME = 20;
function pass(run: Run, ms: number, ready = true): void {
  for (let t = 0; t < ms; t += FRAME) run.frame(FRAME, ready);
}

describe("the course of a measurement", () => {
  it("shows floors 1, 7 and 9 with and without lights, in about two minutes", () => {
    const run = new Run(parts());
    expect(run.secondsLeft).toBeGreaterThan(100);
    expect(run.secondsLeft).toBeLessThan(125);
    let guard = 0;
    while (run.part && guard++ < 10_000) run.frame(FRAME, true);
    expect(run.done.map(({ floor, lit }) => `${floor}${lit ? "+" : "-"}`)).toEqual([
      "1+",
      "1-",
      "7+",
      "7-",
      "9+",
      "9-",
    ]);
    for (const { frames } of run.done) expect(frames.count).toBe(PART_MS / FRAME);
    expect(run.share).toBe(1);
    expect(run.secondsLeft).toBe(0);
  });

  it("leaves out the lit parts where there are no lights", () => {
    expect(parts(false).map(({ lit }) => lit)).toEqual([false, false, false]);
  });

  it("measures the hall of all four bosses only when asked to, with and without lights", () => {
    expect(hallParts()).toEqual([
      { floor: CASTING_HALL, lit: true },
      { floor: CASTING_HALL, lit: false },
    ]);
    expect(hallParts(false)).toEqual([{ floor: CASTING_HALL, lit: false }]);
    // What a computer is judged by stays the three floors that everybody plays.
    expect(parts().map(({ floor }) => floor)).not.toContain(CASTING_HALL);
  });

  it("does not count while something loads, nor right after", () => {
    const run = new Run(parts());
    pass(run, SETTLE_MS - FRAME);
    pass(run, 10_000, false);
    pass(run, SETTLE_MS);
    expect(run.share).toBe(0);
    run.frame(FRAME, true);
    expect(run.share).toBeGreaterThan(0);
  });

  it("begins a part again after the window was away or the computer slept", () => {
    const run = new Run(parts());
    pass(run, SETTLE_MS + 2000);
    run.again();
    expect(run.share).toBe(0);
    expect(run.interruptions).toBe(1);
    pass(run, SETTLE_MS + 2000);
    run.frame(60_000, true);
    expect(run.interruptions).toBe(2);
    pass(run, SETTLE_MS + PART_MS);
    expect(run.done[0]!.frames.worst).toBe(FRAME);
  });

  it("begins the fight anew whenever the settling starts afresh", () => {
    const run = new Run(parts());
    pass(run, 5000, false);
    expect(run.starts).toBe(0);
    run.frame(FRAME, true);
    expect(run.starts).toBe(1);
    // Something else came meanwhile.
    run.frame(FRAME, true, true);
    pass(run, SETTLE_MS + 2000);
    expect(run.starts).toBe(2);
    run.again();
    pass(run, SETTLE_MS + 2000);
    expect(run.starts).toBe(3);
    // The same floor with the lights off.
    pass(run, PART_MS);
    expect(run.done).toHaveLength(1);
    expect(run.starts).toBe(4);
  });

  it("waits for art fetched ahead, but not for ever and once a floor", () => {
    const run = new Run(parts());
    let ms = 0;
    for (; run.done.length < 2 && ms < 10 * PATIENCE_MS; ms += FRAME) run.frame(FRAME, true, true);
    expect(run.stuck).toBe(false);
    expect(ms).toBeGreaterThan(AHEAD_MS);
    expect(ms).toBeLessThan(AHEAD_MS + 2 * (SETTLE_MS + PART_MS) + 1000);
  });

  it("gives up when the art does not come", () => {
    const run = new Run(parts());
    pass(run, PATIENCE_MS + FRAME * 2, false);
    expect(run.stuck).toBe(true);
  });
});

describe("frame times in a session", () => {
  const play = (all: SessionFrames, count: number, lit = true) => {
    for (let i = 0; i < count; i++) all.frame(FRAME, true, 7, lit, true);
  };

  it("leaves out the sleep of a computer, and settles again after it", () => {
    const all = new SessionFrames();
    play(all, 400);
    const { frames } = all.stretches[0]!;
    const before = frames.count;
    expect(before).toBeGreaterThan(0);
    expect(all.frame(ASLEEP_MS + 1, true, 7, true, true)).toBeUndefined();
    play(all, SETTLE_MS / FRAME - 1);
    expect(frames.count).toBe(before);
    play(all, 1);
    expect(frames.count).toBe(before + 1);
    expect(frames.worst).toBe(FRAME);
  });

  it("keeps the settings of the picture apart", () => {
    const all = new SessionFrames();
    play(all, 400);
    play(all, 400, false);
    expect(all.stretches.map(({ lit }) => lit)).toEqual([true, false]);
  });
});

describe("the fight that is measured", () => {
  it.each([1, 7, 9])(
    "stays as large as it is on floor %i, and is the same every time",
    (level) => {
      const play = () => {
        const world = measuredWorld(level);
        let blows = 0;
        for (let tick = 0; tick < 20 * TICK_RATE; tick++) {
          const before = world.enemies.reduce((sum, e) => sum + e.health, 0);
          step(world, measuredInputs(world));
          if (world.enemies.reduce((sum, e) => sum + e.health, 0) < before) blows++;
          keepStanding(world);
        }
        return { world, blows };
      };
      const { world, blows } = play();
      expect(world.room.level).toBe(level);
      const heroes = world.heroes.filter((h) => h && h.health > 0);
      expect(heroes).toHaveLength(MAX_PLAYERS);
      expect(new Set(heroes.map((h) => h!.heroClass)).size).toBe(Object.keys(HeroClass).length);
      expect(world.enemies.filter((e) => e.state !== EnemyState.Dying)).toHaveLength(MAX_ENEMIES);
      for (const { x, y } of world.enemies) expect(isSolidAt(world.room, x, y)).toBe(false);
      // Something is hit several times a second, or there would be no effects to draw.
      expect(blows).toBeGreaterThan(60);
      const again = play().world;
      expect(again.enemies.map(({ x, y }) => [x, y])).toEqual(
        world.enemies.map(({ x, y }) => [x, y]),
      );
    },
    30_000,
  );

  it("has all four bosses awake in their hall, who attack all the time, the same every time", () => {
    const play = () => {
      const world = measuredWorld(CASTING_HALL);
      const attacked = new Set<number>();
      let fiends = 0;
      for (let tick = 0; tick < 20 * TICK_RATE; tick++) {
        step(world, measuredInputs(world));
        keepStanding(world);
        for (const { type, state } of world.enemies) {
          if (isBoss(type) && [EnemyState.Cast, EnemyState.Windup].includes(state as never))
            attacked.add(type);
        }
        fiends = Math.max(fiends, world.enemies.filter(({ type }) => !isBoss(type)).length);
      }
      return { world, attacked, fiends };
    };
    const { world, attacked, fiends } = play();
    expect([...attacked].sort()).toEqual([10, 11, 12, 13]);
    expect(world.enemies.filter(({ type }) => isBoss(type))).toHaveLength(4);
    expect(world.heroes.filter((hero) => hero && hero.health > 0)).toHaveLength(MAX_PLAYERS);
    expect(fiends).toBeGreaterThan(0);
    expect(play().world.enemies.map(({ x, y }) => [x, y])).toEqual(
      world.enemies.map(({ x, y }) => [x, y]),
    );
  }, 30_000);
});
