import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { MAX_PLAYERS } from "@couch-crawl/protocol";
import { EBB_STEP_TICKS, SHRINE_TICKS, Shrine } from "@couch-crawl/sim";
import {
  AURA_REACH,
  EbbClock,
  OTHER_SPARKS,
  OWN_SPARKS,
  SHRINE_LOOKS,
  SHRINE_SPARKS,
  auraState,
  ebbLeft,
  pulse,
  sparksOf,
} from "../src/shrineLooks";
import { isEbbing } from "../src/shrineText";

const TYPES = Object.values(Shrine).filter((type) => type !== Shrine.None);
const TIMES = Array.from({ length: 400 }, (_, i) => i * 0.0731);

/** In degrees round the colour circle. */
function hue(color: number): number {
  const [r, g, b] = [color >> 16, (color >> 8) & 255, color & 255];
  const most = Math.max(r!, g!, b!);
  const range = most - Math.min(r!, g!, b!);
  const sixth =
    most === r ? (g! - b!) / range : most === g ? 2 + (b! - r!) / range : 4 + (r! - g!) / range;
  return (sixth * 60 + 360) % 360;
}
const apart = (a: number, b: number): number => 180 - Math.abs(Math.abs(hue(a) - hue(b)) - 180);

describe("the look of a shrine's boon", () => {
  it("has a look of its own for every type", () => {
    expect(Object.keys(SHRINE_LOOKS).map(Number)).toEqual([...TYPES].sort());
    const kinds = TYPES.map((type) =>
      [...new Set(TIMES.flatMap((t) => sparksOf(type, t, OWN_SPARKS, 1).map((s) => s.frame)))]
        .sort()
        .join(),
    );
    expect(new Set(kinds).size).toBe(TYPES.length);
  });

  it("keeps away from the red of the warnings and the green of healing", () => {
    const source = readFileSync(new URL("../src/enemyView.ts", import.meta.url), "utf8");
    const warning = Number(/const WARNING = (0x[0-9a-f]{6});/.exec(source)![1]);
    for (const type of TYPES) {
      expect(apart(SHRINE_LOOKS[type]!.tint, warning), `type ${type}`).toBeGreaterThan(40);
      expect(apart(SHRINE_LOOKS[type]!.tint, 0xa8d050), `type ${type}`).toBeGreaterThan(30);
    }
  });

  it("stays round the feet and never shows more particles than it may", () => {
    const most = (MAX_PLAYERS - 1) * OTHER_SPARKS + OWN_SPARKS;
    expect(most).toBe(46);
    for (const type of TYPES) {
      for (const t of TIMES) {
        const sparks = sparksOf(type, t, SHRINE_SPARKS, 3);
        expect(sparks).toHaveLength(SHRINE_SPARKS);
        for (const { x, y, size, alpha } of sparks) {
          expect(Math.abs(x)).toBeLessThanOrEqual(AURA_REACH + 8);
          expect(y).toBeLessThanOrEqual(AURA_REACH / 2);
          expect(y).toBeGreaterThanOrEqual(-AURA_REACH / 2 - 85);
          expect(size).toBeGreaterThanOrEqual(0);
          expect(alpha).toBeGreaterThanOrEqual(0);
          expect(alpha).toBeLessThanOrEqual(1);
        }
      }
    }
  });

  it("moves without jumps and follows from the time alone", () => {
    for (const type of TYPES) {
      expect(sparksOf(type, 12.3, 4, 2)).toEqual(sparksOf(type, 12.3, 4, 2));
      for (const t of TIMES) {
        const [now, next] = [t, t + 0.004].map((at) => sparksOf(type, at, 6, 5));
        now!.forEach((spark, i) => {
          const then = next![i]!;
          // Only what cannot be seen may be somewhere else at once.
          if (Math.min(spark.alpha, then.alpha) < 0.1) return;
          expect(Math.hypot(spark.x - then.x, spark.y - then.y)).toBeLessThan(6);
        });
      }
    }
  });

  it("beats between 0 and 1", () => {
    for (const t of TIMES) {
      expect(pulse(t, 1.4)).toBeGreaterThanOrEqual(0);
      expect(pulse(t, 1.4)).toBeLessThanOrEqual(1);
    }
    expect(pulse(0, 2)).toBeCloseTo(0);
    expect(pulse(0.7, 2)).toBeCloseTo(1);
  });
});

describe("an aura that runs out", () => {
  it("gets smaller, fainter and thinner over the last 15 seconds", () => {
    expect(ebbLeft(SHRINE_TICKS)).toBe(4);
    // At a moment without flicker, so that only the time left counts.
    const states = [4, 3, 2, 1, 0].map((ebb) => auraState(ebb, 0, true));
    expect(states[0]!.size).toBe(states[1]!.size);
    for (let i = 2; i < states.length; i++) {
      expect(states[i]!.size).toBeLessThan(states[i - 1]!.size);
      expect(states[i]!.alpha).toBeLessThan(states[i - 1]!.alpha);
      expect(states[i]!.sparks).toBeLessThan(states[i - 1]!.sparks);
    }
    expect(isEbbing(Shrine.Hare, 3 * EBB_STEP_TICKS + 1)).toBe(false);
    expect(isEbbing(Shrine.Hare, 3 * EBB_STEP_TICKS)).toBe(true);
    expect(isEbbing(Shrine.None, 0)).toBe(false);
  });

  it("is stronger for the own hero, and has half the particles on a slow computer", () => {
    expect(auraState(4, 0, true).sparks).toBe(OWN_SPARKS);
    expect(auraState(4, 0, false).sparks).toBe(OTHER_SPARKS);
    expect(auraState(4, 0, true).alpha).toBeGreaterThan(auraState(4, 0, false).alpha);
    expect(auraState(4, 0, true, 0.5).sparks).toBe(OWN_SPARKS / 2);
    expect(auraState(4, 0, false, 0.5).sparks).toBe(OTHER_SPARKS / 2);
  });

  it("does not flicker for who wants less motion", () => {
    const alphas = (calm: boolean) =>
      new Set(TIMES.map((t) => auraState(1, t, true, 1, calm).alpha)).size;
    expect(alphas(true)).toBe(1);
    expect(alphas(false)).toBeGreaterThan(1);
  });

  it("runs down evenly between the steps that are told, and waits at the next", () => {
    const clock = new EbbClock();
    expect(clock.left(2, Shrine.Hare, 4, 0)).toBe(4);
    expect(clock.left(2, Shrine.Hare, 4, 100)).toBe(4);
    expect(clock.left(2, Shrine.Hare, 3, 101)).toBe(3);
    expect(clock.left(2, Shrine.Hare, 3, 103.5)).toBeCloseTo(2.5);
    expect(clock.left(2, Shrine.Hare, 3, 120)).toBe(2);
    expect(clock.left(2, Shrine.Hare, 2, 121)).toBe(2);
    // Another shrine, another hero: from the start.
    expect(clock.left(2, Shrine.Knack, 4, 122)).toBe(4);
    expect(clock.left(3, Shrine.Hare, 1, 122)).toBe(1);
  });
});
