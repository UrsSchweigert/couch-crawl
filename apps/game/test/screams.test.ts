import { describe, expect, it } from "vitest";
import { EnemyType } from "@couch-crawl/sim";
import { FIRST_SCREAM_MS, NEXT_SCREAM_MS, Screams, weakened } from "../src/screams";
import { CLIP_FAMILIES, clipFamily, isBossFamily, screamsOn } from "../src/soundClips";

const { Clapper, Morel, Hog, King } = EnemyType;

/** All screams with their times, looking 60 times a second. */
function heard(
  screams: Screams,
  run: number,
  found: number,
  beaten: number,
  from: number,
  ms = 9000,
) {
  const all: [number, number][] = [];
  for (let now = from; now < from + ms; now += 1000 / 60) {
    const boss = screams.next(run, found, beaten, now);
    if (boss !== undefined) all.push([boss, now - from]);
  }
  return all;
}

describe("the screams of the bosses", () => {
  it("come from the boss of the place and then from the last one", () => {
    expect(weakened(0b1, 0)).toEqual([Clapper, King]);
    expect(weakened(0b1000, 1)).toEqual([Morel, King]);
    expect(weakened(0b100000000, 2)).toEqual([Hog, King]);
    expect(weakened(0, 0)).toEqual([]);
  });

  it("leave out a boss that has fallen", () => {
    expect(weakened(0b1, 1)).toEqual([King]);
  });

  it("follow one after the other, once", () => {
    const screams = new Screams();
    screams.next(5, 0, 0, 0);
    const all = heard(screams, 5, 0b1, 0, 1000);
    expect(all.map(([boss]) => boss)).toEqual([Clapper, King]);
    expect(all[0]![1]).toBeGreaterThanOrEqual(FIRST_SCREAM_MS);
    expect(all[1]![1] - all[0]![1]).toBeGreaterThan(NEXT_SCREAM_MS - 50);
    expect(heard(screams, 5, 0b1, 0, 20_000)).toEqual([]);
  });

  it("do not overlap when the game was not drawn for a while", () => {
    const screams = new Screams();
    screams.next(5, 0, 0, 0);
    expect(screams.next(5, 0b1, 0, 100)).toBeUndefined();
    // Both long overdue: one now, the other after it.
    expect(screams.next(5, 0b1, 0, 60_000)).toBe(Clapper);
    expect(screams.next(5, 0b1, 0, 60_016)).toBeUndefined();
    expect(screams.next(5, 0b1, 0, 60_000 + NEXT_SCREAM_MS)).toBe(King);
  });

  it("wait for each other when two secrets are found at nearly the same time", () => {
    const screams = new Screams();
    screams.next(5, 0, 0, 0);
    screams.next(5, 0b1, 0, 100);
    const all = heard(screams, 5, 0b11, 0, 200, 12_000);
    expect(all.map(([boss]) => boss)).toEqual([Clapper, King, Clapper, King]);
    for (let i = 1; i < all.length; i++) {
      expect(all[i]![1] - all[i - 1]![1]).toBeGreaterThan(NEXT_SCREAM_MS - 50);
    }
  });

  it("are not heard by one who joins later, or when an earlier run is taken up again", () => {
    const screams = new Screams();
    expect(heard(screams, 5, 0b111, 0, 0)).toEqual([]);
    expect(heard(screams, 6, 0b1, 0, 10_000)).toEqual([]);
    expect(heard(screams, 5, 0b111, 0, 20_000)).toEqual([]);
  });

  it("have a clip each, loaded on the floors where they can be heard", () => {
    const families = [Clapper, Morel, Hog, King].map((boss) => clipFamily("scream", boss)!);
    expect(new Set(families).size).toBe(4);
    for (const family of families) {
      expect(CLIP_FAMILIES[family].variants).toBe(1);
      expect(isBossFamily(family)).toBe(true);
    }
    expect(screamsOn(1)).toEqual(["clapper-scream", "finalboss-scream"]);
    expect(screamsOn(5)).toEqual(["morel-scream", "finalboss-scream"]);
    expect(screamsOn(9)).toEqual(["hog-scream", "finalboss-scream"]);
    expect(screamsOn(0)).toEqual([]);
    expect(screamsOn(10)).toEqual([]);
    expect(clipFamily("scream", EnemyType.Mudling)).toBeUndefined();
  });
});
