import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BELL_TICKS } from "@couch-crawl/sim";
import {
  DARK_UP,
  EYE_UP,
  GONE_MS,
  HANG_UP,
  STANDS_MS,
  fallen,
  hanging,
  runsDown,
} from "../src/bellMotion";

const { frames } = JSON.parse(
  readFileSync(new URL("../public/assets/atlas/bell.json", import.meta.url), "utf8"),
) as { frames: Record<string, unknown> };
/** Every quarter of a tick from its coming to its fall. */
const LEFT = Array.from({ length: BELL_TICKS * 4 + 1 }, (_, i) => BELL_TICKS - i / 4);
const degrees = (left: number): number => {
  const { frame, turn } = hanging(left);
  return (Number(frame.at(-1)) - 2) * 16 - (turn * 180) / Math.PI;
};

describe("the Supper bell", () => {
  it("has a picture for all it does, and does something for every picture", () => {
    const used = new Set([
      "bellChain",
      ...LEFT.map((left) => hanging(left).frame),
      ...Array.from({ length: GONE_MS }, (_, ms) => fallen(ms)!.frame),
    ]);
    expect([...used].sort()).toEqual(Object.keys(frames).sort());
  });

  it("swings without a jump, wider and faster towards the end", () => {
    const swing = LEFT.map(degrees);
    for (let i = 1; i < swing.length; i++) {
      expect(Math.abs(swing[i]! - swing[i - 1]!), `${LEFT[i]} left`).toBeLessThan(2);
    }
    const widest = (from: number, to: number): number =>
      Math.max(...LEFT.filter((l) => l <= from && l > to).map((l) => Math.abs(degrees(l))));
    expect(widest(180, 120)).toBeLessThan(widest(90, 30));
    expect(Math.max(...LEFT.map((l) => Math.abs(hanging(l).turn)))).toBeLessThan(0.15);
  });

  it("hangs over the hero until the last ticks, then comes down to the floor exactly in time", () => {
    expect(hanging(BELL_TICKS)).toMatchObject({ alpha: 0 });
    expect(hanging(BELL_TICKS - 15)).toMatchObject({ alpha: 1, up: HANG_UP });
    for (const left of LEFT.filter((l) => l < 165 && l > 11)) {
      expect(hanging(left).up, `${left} left`).toBeGreaterThanOrEqual(HANG_UP);
    }
    const last = LEFT.filter((l) => l <= 11).map((l) => hanging(l).up);
    expect(last).toEqual([...last].sort((a, b) => b - a));
    expect(last.at(-1)).toBeCloseTo(EYE_UP);
    expect(degrees(5)).toBeCloseTo(0);
  });

  it("stands for a moment, goes up into the dark and is gone", () => {
    expect(fallen(0)).toMatchObject({ down: true, up: EYE_UP, alpha: 1 });
    expect(fallen(STANDS_MS)!.up).toBeCloseTo(EYE_UP);
    const end = fallen(GONE_MS - 0.001)!;
    expect(end.up).toBeCloseTo(DARK_UP, 1);
    expect(end.alpha).toBeCloseTo(0, 1);
    expect(fallen(GONE_MS)).toBeUndefined();
  });

  it("neither swings nor rocks for who wants less motion", () => {
    for (const left of LEFT) expect(Math.abs(hanging(left, true).turn)).toBe(0);
    for (let ms = 0; ms < GONE_MS; ms += 10) expect(Math.abs(fallen(ms, true)!.turn)).toBe(0);
  });

  it("runs down evenly between what is told, and waits in a pause", () => {
    expect(runsDown(undefined, 180, 16)).toBe(180);
    expect(runsDown(100, 100, 50 / 3)).toBeCloseTo(99);
    // Told late: it goes on, but not far.
    expect(runsDown(97, 100, 1000)).toBe(96);
    expect(runsDown(100, 90, 10)).toBe(91);
    expect(runsDown(1, 0, 1000)).toBe(0);
  });
});
