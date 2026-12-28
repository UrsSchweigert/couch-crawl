import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BELL_TICKS } from "@couch-crawl/sim";
import {
  BellWatch,
  DARK_UP,
  EYE_UP,
  GONE_MS,
  HANG_UP,
  STANDS_MS,
  covers,
  fallen,
  hanging,
  runsDown,
} from "../src/bellMotion";
import { EFFECT_AIR_DEPTH, labelDepth } from "../src/depths";
import { BURST_FUSE } from "../src/effectsEvents";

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

  it("lands when it was told to be about to fall, stands and is gone; otherwise it only goes", () => {
    const bell = { id: 4, x: 10, y: 20, fuse: BURST_FUSE };
    const seen = (fuse: number, ...times: number[]) => {
      const watch = new BellWatch();
      expect(watch.next({ ...bell, fuse }, { x: 90, y: 90 }, undefined, 0)).toMatchObject({
        at: { x: 90 },
      });
      return times.map((time) => watch.next(undefined, undefined, undefined, time));
    };
    const [down, up, gone] = seen(BURST_FUSE, 16, 16 + STANDS_MS + 100, 16 + GONE_MS);
    expect(down).toMatchObject({ at: { x: 10, y: 20 }, thin: false, pose: { down: true } });
    expect(up).toMatchObject({ pose: { down: false } });
    expect(gone).toBeUndefined();
    expect(seen(BURST_FUSE + 1, 16)).toEqual([undefined]);
    // As told, however far the drawing has run on by itself.
    const late = new BellWatch();
    late.next({ ...bell, fuse: BURST_FUSE + 2 }, undefined, undefined, 0);
    late.next({ ...bell, fuse: BURST_FUSE + 2 }, undefined, undefined, 60);
    expect(late.next(undefined, undefined, undefined, 70)).toBeUndefined();
    // The next one takes its place at once.
    const watch = new BellWatch();
    watch.next(bell, undefined, undefined, 0);
    expect(
      watch.next({ ...bell, id: 5, fuse: BELL_TICKS }, undefined, undefined, 16),
    ).toMatchObject({
      pose: { over: true, down: false },
    });
  });

  it("goes over the figures again only once its lip is higher than they are", () => {
    for (let ms = 0; ms < GONE_MS; ms += 5) {
      const { over, up } = fallen(ms)!;
      expect(over, `${ms}`).toBe(up - EYE_UP >= 100);
    }
    expect(fallen(STANDS_MS + 200)!.over).toBe(false);
    expect(fallen(GONE_MS - 100)!.over).toBe(true);
  });

  it("knows whom it hides: under it and behind it, but not before it, until it is high up", () => {
    const at = { x: 100, y: 100 };
    const hides = (ms: number, x: number, y: number) => covers(fallen(ms)!, at, { x, y });
    expect(hides(200, 100, 100)).toBe(true);
    expect(hides(200, 70, 70)).toBe(true);
    expect(hides(200, 125, 125)).toBe(false);
    expect(hides(200, 140, 60)).toBe(false);
    // On its way up it goes on hiding whoever stands under it.
    expect(hides(STANDS_MS + 200, 100, 100)).toBe(true);
    expect(hides(GONE_MS - 50, 100, 100)).toBe(false);
  });

  it("lets the own hero be seen through it, from soon after the fall until it is gone", () => {
    const at = { x: 100, y: 100 };
    const thin = (own: { x: number; y: number } | undefined): (boolean | undefined)[] => {
      const watch = new BellWatch();
      watch.next({ ...at, id: 1, fuse: 0 }, undefined, own, 0);
      const times = [0, 100, 150, STANDS_MS, STANDS_MS + 100, GONE_MS - 150, GONE_MS - 1];
      return times.map((time) => watch.next(undefined, undefined, own, time)!.thin);
    };
    expect(thin(at)).toEqual([false, false, true, true, true, true, true]);
    expect(thin({ x: 200, y: 200 })).not.toContain(true);
    expect(thin(undefined)).not.toContain(true);
  });

  it("leaves names and health bars readable, in their order", () => {
    expect(labelDepth(812, false)).toBe(812);
    expect(labelDepth(812, true)).toBeGreaterThan(EFFECT_AIR_DEPTH + 1);
    expect(labelDepth(9000, true)).toBeLessThan(50000);
    expect(labelDepth(812, true)).toBeLessThan(labelDepth(813, true));
  });
});
