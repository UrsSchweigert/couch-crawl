import { afterEach, describe, expect, it } from "vitest";
import { speak } from "../src/language";
import {
  PROLOGUE,
  Prologue,
  READ_MS,
  REST_MS,
  SCROLL_MS,
  prologueWords,
  scrolled,
  type PrologueSight,
  type PrologueState,
} from "../src/prologueText";
import { MAX_FRAME_MS } from "../src/story";

afterEach(() => speak("en"));

const yard: PrologueState = {
  run: 7,
  level: 0,
  lobby: false,
  begins: true,
  covered: false,
  calm: false,
  waits: false,
};
const below: PrologueState = { ...yard, level: 1, begins: false };

function intro(kept = "") {
  const store = { kept };
  const prologue = new Prologue(kept, (now) => (store.kept = now));
  /** In frames that all count in full. */
  const run = (ms: number, state = yard): PrologueSight | undefined => {
    let sight: PrologueSight | undefined;
    for (let t = 0; t < ms; t += MAX_FRAME_MS) sight = prologue.frame(state, MAX_FRAME_MS);
    return sight;
  };
  return { prologue, store, run };
}

describe("the intro", () => {
  it("scrolls once where a run begins, rests on the last line, and goes by itself", () => {
    const { prologue, run } = intro();
    expect(prologue.frame(undefined, 16)).toBeUndefined();
    expect(prologue.open).toBe(false);
    expect(prologue.frame(yard, 0)).toEqual({
      ...{ still: false, share: 0, opacity: 1, done: false },
    });
    expect(run(SCROLL_MS / 2)!.share).toBeCloseTo(0.5);
    expect(run(SCROLL_MS / 2)).toMatchObject({ share: 1, opacity: 1 });
    expect(run(REST_MS - 500)!.opacity).toBeCloseTo(0.5);
    expect(run(500)).toBeUndefined();
    expect([prologue.open, prologue.told]).toEqual([false, true]);
    expect(run(1000)).toBeUndefined();
  });

  it("is over with one press, and has not told the story then", () => {
    const { prologue, run } = intro();
    run(3000);
    expect(prologue.close()).toBe(true);
    expect([prologue.open, prologue.told]).toEqual([false, false]);
    expect(run(1000)).toBeUndefined();
    // The key that closes it is for others then.
    expect(prologue.close()).toBe(false);
  });

  it("does not come again in the same run, also after a reload, but does in the next", () => {
    const first = intro();
    first.run(1000);
    first.prologue.close();
    first.run(100, below);
    expect(first.run(100)).toBeUndefined();
    const reloaded = intro(first.store.kept);
    expect([reloaded.run(1000), reloaded.prologue.told]).toEqual([undefined, false]);
    expect(reloaded.run(100, { ...yard, run: 8 })).toBeDefined();
  });

  it("remembers over a reload that it was read", () => {
    const first = intro();
    first.run(SCROLL_MS + REST_MS);
    const reloaded = intro(first.store.kept);
    reloaded.run(100);
    expect(reloaded.prologue.told).toBe(true);
    reloaded.prologue.frame({ ...yard, run: 8 }, 16);
    expect(reloaded.prologue.told).toBe(false);
  });

  it("goes on while the lead starts the run, and does not begin anew", () => {
    const { prologue, run } = intro();
    run(10_000, { ...yard, lobby: true });
    expect(prologue.frame({ ...yard, run: 8 }, 0)!.share).toBeCloseTo(0.25);
    run(SCROLL_MS + REST_MS, { ...yard, run: 8 });
    expect([prologue.open, prologue.told]).toEqual([false, true]);
    // Read in the lobby, it counts for the run that is started.
    const other = intro();
    other.run(SCROLL_MS + REST_MS, { ...yard, lobby: true });
    expect(other.run(100, { ...yard, run: 8 })).toBeUndefined();
    expect(other.prologue.told).toBe(true);
    expect(intro(other.store.kept).run(100, { ...yard, run: 8 })).toBeUndefined();
  });

  it("is gone when the party goes down", () => {
    const { prologue, run } = intro();
    run(1000);
    expect(run(100, below)).toBeUndefined();
    expect([prologue.open, prologue.told]).toEqual([false, false]);
    expect(run(100)).toBeUndefined();
  });

  it("does not come to who joins further down, or goes on with a saved run", () => {
    expect(intro().run(1000, { ...below, level: 4 })).toBeUndefined();
    const { prologue, run } = intro();
    prologue.resume();
    expect(run(1000)).toBeUndefined();
    expect(run(100, { ...yard, run: 8 })).toBeDefined();
  });

  it("stands still in time while it is covered, and loses little to a slow frame", () => {
    const { prologue, run } = intro();
    run(4000);
    expect(run(60_000, { ...yard, covered: true })).toBeUndefined();
    expect(prologue.open).toBe(true);
    expect(prologue.frame(yard, 0)!.share).toBeCloseTo(0.1);
    expect(prologue.frame(yard, 20_000)!.share).toBeLessThan(0.11);
  });

  it("does not move where less motion is wished, and stays until it is closed", () => {
    const { prologue, run } = intro();
    const calm = { ...yard, calm: true };
    expect(run(10 * SCROLL_MS, calm)).toEqual({
      ...{ still: true, share: 0, opacity: 1, done: true },
    });
    expect(prologue.close()).toBe(true);
    expect([prologue.told, run(100, calm)]).toEqual([true, undefined]);
  });

  it("was not read by who closes the still page at once", () => {
    for (const [ms, told] of [
      [1000, false],
      [READ_MS, true],
    ] as const) {
      const { prologue, run } = intro();
      run(ms, { ...yard, calm: true });
      prologue.close();
      expect(prologue.told).toBe(told);
    }
  });

  it("waits at its end for a press where the game waits for it", () => {
    const { prologue, run } = intro();
    const phone = { ...yard, waits: true };
    expect(run(SCROLL_MS - 1000, phone)).toMatchObject({ done: false });
    expect(run(10 * SCROLL_MS, phone)).toEqual({ still: false, share: 1, opacity: 1, done: true });
    expect([prologue.close(), prologue.told]).toEqual([true, true]);
  });

  it("is not closed while something covers it, and comes back after that", () => {
    const { prologue, run } = intro();
    run(1000, { ...yard, covered: true });
    expect([prologue.open, prologue.shown, prologue.close()]).toEqual([true, false, false]);
    expect(run(1000)).toBeDefined();
    expect([prologue.shown, prologue.close(), prologue.shown]).toEqual([true, true, false]);
  });

  it("can be had again on any floor, and stands still then", () => {
    const { prologue, run } = intro();
    run(100, { ...below, level: 4 });
    prologue.again();
    expect(run(2 * SCROLL_MS, { ...below, level: 4 })).toMatchObject({ still: true });
    expect(prologue.close()).toBe(true);
    expect(run(100, { ...below, level: 4 })).toBeUndefined();
  });
});

describe("the words of the intro", () => {
  it("can be read while they scroll, in both languages", () => {
    for (const language of ["en", "de"] as const) {
      speak(language);
      const { title, lines } = prologueWords();
      expect(lines).toHaveLength(PROLOGUE.lines.length);
      const words = [title, ...lines].join(" ").split(" ").length;
      // About 40 seconds at 175 words a minute, which also leaves time to who reads it in a second language.
      expect(words, language).toBeLessThanOrEqual((SCROLL_MS / 60_000) * 175);
      expect(words, language).toBeGreaterThan(80);
    }
  });

  it("begin in view, go up evenly, and end with the last line in the middle", () => {
    for (const [height, last] of [
      [300, 900],
      [600, 400],
      [900, 300],
    ] as const) {
      const at = (share: number): number => scrolled(share, height, last);
      expect(at(0)).toBeGreaterThan(0);
      expect(at(0)).toBeLessThan(0.7 * height);
      expect(at(0) - at(0.5)).toBeCloseTo(at(0.5) - at(1));
      expect(at(0)).toBeGreaterThan(at(1));
      expect(at(1) + last).toBeGreaterThan(0.3 * height);
      expect(at(1) + last).toBeLessThan(0.6 * height);
    }
  });
});
