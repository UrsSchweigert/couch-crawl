import { describe, expect, it } from "vitest";
import { HeroClass } from "@couch-crawl/protocol";
import { EnemyState, EnemyType, FINAL_FLOOR } from "@couch-crawl/sim";
import { MAX_FRAME_MS, Story, captionMs, type StoryState } from "../src/story";
import { SKILL_TEXT, STEP_TEXT, STORY, TIP_TEXT, campLine, type Line } from "../src/storyText";

const state = (change: Partial<StoryState> = {}): StoryState => ({
  run: 7,
  level: 0,
  lobby: false,
  practising: true,
  covered: false,
  enemies: [],
  exitOpen: false,
  ...change,
});
/** Longer than any caption stays, in frames that all count in full. */
function long(story: Story, state: StoryState): Line | undefined {
  let line: Line | undefined;
  for (let ms = 0; ms < 11_000; ms += MAX_FRAME_MS) line = story.frame(state, MAX_FRAME_MS);
  return line;
}

describe("the words", () => {
  it("are all there and short enough", () => {
    for (let floor = 2; floor <= FINAL_FLOOR; floor++) expect(campLine(floor)).not.toBe("");
    expect(campLine(1)).toBe("");
    const all = [
      ...Object.values(STORY).map((line) => line.text),
      ...Object.values(STEP_TEXT),
      ...Object.values(TIP_TEXT),
      ...Object.values(HeroClass).flatMap((c) => SKILL_TEXT[c]),
    ];
    for (const text of all) {
      expect(text).not.toBe("");
      expect(text.length).toBeLessThanOrEqual(200);
    }
  });
});

describe("captions", () => {
  it("open the story in the yard, and go on after the practice", () => {
    const story = new Story();
    expect(story.frame(state(), 16)).toBe(STORY.yard1);
    expect(long(story, state())).toBeUndefined();
    expect(story.frame(state({ practising: false }), 16)).toBe(STORY.yard2);
    expect(long(story, state({ practising: false }))).toBeUndefined();
    expect(story.frame(state({ practising: false }), 16)).toBeUndefined();
  });

  it("let the first line be read before the second", () => {
    const story = new Story();
    const known = state({ practising: false });
    expect(story.frame(known, 16)).toBe(STORY.yard1);
    expect(story.frame(known, 16)).toBe(STORY.yard1);
    story.close();
    expect(story.frame(known, 16)).toBe(STORY.yard2);
  });

  it("stay for many frames where each takes seconds", () => {
    const story = new Story();
    let frames = 0;
    while (story.frame(state(), 3000)) frames++;
    expect(frames).toBeGreaterThan(50);
  });

  it("come again in a new run, but not when the lobby ends", () => {
    const story = new Story();
    story.frame(state({ lobby: true }), 16);
    story.close();
    expect(story.frame(state({ run: 8 }), 16)).toBeUndefined();
    expect(story.frame(state({ run: 9 }), 16)).toBe(STORY.yard1);
  });

  it("welcome who joins further down, without the yard", () => {
    const story = new Story();
    const deep = state({ level: 4, practising: false });
    expect(story.frame(deep, 16)).toBe(STORY.late);
    expect(long(story, deep)).toBeUndefined();
    expect(story.frame(deep, 16)).toBeUndefined();
    expect(story.frame({ ...deep, level: 1 }, 16)).toBeUndefined();
  });

  it("wait while something covers them", () => {
    const story = new Story();
    expect(story.frame(state({ covered: true }), 16)).toBeUndefined();
    expect(long(story, state({ covered: true }))).toBeUndefined();
    expect(story.frame(state(), 16)).toBe(STORY.yard1);
    expect(captionMs("x".repeat(20))).toBe(4000);
    expect(captionMs("x".repeat(200))).toBe(10_000);
  });

  it.each([
    [3, EnemyType.Clapper, STORY.clapper, STORY.clapperDown],
    [6, EnemyType.Morel, STORY.morel, STORY.morelDown],
    [9, EnemyType.Hog, STORY.hog, STORY.hogDown],
    [10, EnemyType.King, STORY.king, undefined],
  ])("on floor %i the boss speaks when it wakes and when it falls", (level, type, wakes, falls) => {
    const story = new Story();
    const at = (boss: number, exitOpen = false): StoryState =>
      state({ level, enemies: [{ type, state: boss }], exitOpen });
    story.frame(at(EnemyState.Asleep), 16);
    story.close();
    expect(story.frame(at(EnemyState.Asleep), 16)).toBeUndefined();
    expect(story.frame(at(EnemyState.Recover), 16)).toBe(wakes);
    story.close();
    expect(story.frame(at(EnemyState.Walk), 16)).toBeUndefined();
    expect(story.frame(at(EnemyState.Dying, true), 16)).toBe(falls);
  });

  it("do not announce a boss to somebody who joins in the middle of the fight", () => {
    const story = new Story();
    const fight = state({ level: 3, enemies: [{ type: EnemyType.Clapper, state: 0 }] });
    expect(story.frame(fight, 16)).toBe(STORY.late);
    expect(story.frame(fight, 16)).toBe(STORY.late);
  });

  it("do not take the boss of the last floor, still drawn, for beaten", () => {
    const story = new Story();
    const enemies = [{ type: EnemyType.Clapper, state: EnemyState.Asleep }];
    long(story, state({ level: 3, enemies }));
    expect(story.frame(state({ level: 2, enemies, exitOpen: true }), 16)).toBeUndefined();
    expect(story.frame(state({ level: 3, enemies }), 16)).toBeUndefined();
    expect(story.frame(state({ level: 3, enemies, exitOpen: true }), 16)).toBe(STORY.clapperDown);
  });

  it("say nothing about open stairs without a boss", () => {
    const story = new Story();
    long(story, state({ level: 3 }));
    story.close();
    expect(story.frame(state({ level: 3, exitOpen: true }), 16)).toBeUndefined();
  });
});
