import { HeroClass, MAX_PLAYERS } from "@couch-crawl/protocol";
import { EnemyState, MAX_ENEMIES, TICK_RATE, isSolidAt, step } from "@couch-crawl/sim";
import { describe, expect, it } from "vitest";
import {
  PART_MS,
  PATIENCE_MS,
  Run,
  SETTLE_MS,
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

  it("gives up when the art does not come", () => {
    const run = new Run(parts());
    pass(run, PATIENCE_MS + FRAME * 2, false);
    expect(run.stuck).toBe(true);
  });
});

describe("the fight that is measured", () => {
  it.each([1, 7, 9])("stays as large as it is on floor %i, and is the same every time", (level) => {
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
  });
});
