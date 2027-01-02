import { describe, expect, it } from "vitest";
import { HeroClass } from "@couch-crawl/protocol";
import { EnemyState, EnemyType, FINAL_FLOOR } from "@couch-crawl/sim";
import {
  CALM_MS,
  MAX_FRAME_MS,
  Story,
  captionMs,
  underAttack,
  type StoryState,
} from "../src/story";
import { SKILL_TEXT, STEP_TEXT, STORY, TIP_TEXT, campLine, type Line } from "../src/storyText";

const state = (change: Partial<StoryState> = {}): StoryState => ({
  run: 7,
  level: 0,
  lobby: false,
  practising: true,
  covered: false,
  atKeeper: false,
  enemies: [],
  exitOpen: false,
  favoured: false,
  news: false,
  attacked: () => false,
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

  it("do not tell in short what the intro has told, and go on with the places", () => {
    const story = new Story();
    // It comes while the intro covers it, which then is read to its end.
    expect(story.frame(state({ covered: true }), 16)).toBeUndefined();
    const told = state({ told: true, practising: false });
    expect(story.frame(told, 16)).toBeUndefined();
    expect(long(story, told)).toBeUndefined();
    expect(story.frame({ ...told, level: 1 }, 16)).toBe(STORY.placeCrypt);
    // On a phone a run begins on floor 1.
    expect(new Story().frame({ ...told, level: 1 }, 16)).toBeUndefined();
    // The next run is another one.
    expect(story.frame(state({ run: 8 }), 16)).toBe(STORY.yard1);
  });

  it("welcome who joins further down, without the yard", () => {
    const story = new Story();
    const deep = state({ level: 4, practising: false });
    expect(story.frame(deep, 16)).toBe(STORY.late);
    expect(long(story, deep)).toBeUndefined();
    expect(story.frame(deep, 16)).toBeUndefined();
    expect(story.frame({ ...deep, level: 1 }, 16)).toBeUndefined();
  });

  it("welcome nobody who goes on with a saved run, but do in the next one", () => {
    const story = new Story();
    story.resume();
    const deep = state({ level: 4, practising: false });
    expect(long(story, deep)).toBeUndefined();
    // What comes next is said as ever.
    expect(story.frame({ ...deep, level: 7 }, 16)).toBe(STORY.placeIce);
    expect(story.frame({ ...deep, run: 8 }, 16)).toBe(STORY.late);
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

  it("of Old Clapper are others once he has his favour", () => {
    const story = new Story();
    const at = (boss: number): StoryState =>
      state({ level: 3, favoured: true, enemies: [{ type: EnemyType.Clapper, state: boss }] });
    story.frame(at(EnemyState.Asleep), 16);
    story.close();
    expect(story.frame(at(EnemyState.Recover), 16)).toBe(STORY.clapperSock);
    story.close();
    // Not a second entrance, whatever is done meanwhile.
    expect(story.frame({ ...at(EnemyState.Walk), favoured: false }, 16)).toBeUndefined();
  });

  it.each([
    [6, EnemyType.Morel, STORY.morelSoup, STORY.morelDown],
    [9, EnemyType.Hog, STORY.hogRibbon, STORY.hogRibbonDown],
    [10, EnemyType.King, STORY.kingCard, undefined],
  ])("of the boss on floor %i are others too", (level, type, wakes, falls) => {
    const story = new Story();
    const at = (boss: number, exitOpen = false): StoryState =>
      state({ level, favoured: true, enemies: [{ type, state: boss }], exitOpen });
    story.frame(at(EnemyState.Asleep), 16);
    story.close();
    expect(story.frame(at(EnemyState.Recover), 16)).toBe(wakes);
    story.close();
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

  it("wait for who stands by the floorkeeper, with their time, and go on after that", () => {
    const story = new Story();
    expect(story.frame(state(), 16)).toBe(STORY.yard1);
    expect(long(story, state({ atKeeper: true }))).toBeUndefined();
    expect(story.frame(state(), 16)).toBe(STORY.yard1);
  });

  it("of a boss come also there, and are not lost when the party goes down", () => {
    const story = new Story();
    const at = (boss: number, exitOpen = false): StoryState =>
      state({
        ...{ level: 3, atKeeper: true, exitOpen },
        enemies: [{ type: EnemyType.Clapper, state: boss }],
      });
    story.frame(at(EnemyState.Asleep), 16);
    expect(story.frame(at(EnemyState.Recover), 16)).toBe(STORY.clapper);
    expect(story.frame(at(EnemyState.Dying, true), 16)).toBe(STORY.clapperDown);
    expect(long(story, at(EnemyState.Dying, true))).toBeUndefined();
  });

  it("say nothing about open stairs without a boss", () => {
    const story = new Story();
    long(story, state({ level: 3 }));
    story.close();
    expect(story.frame(state({ level: 3, exitOpen: true }), 16)).toBeUndefined();
  });
});

describe("the caption of a place", () => {
  const known = (change: Partial<StoryState> = {}): StoryState =>
    state({ practising: false, ...change });
  /** A story that has been read as far as this floor, in this browser tab. */
  function on(level: number, kept?: string, keep?: (kept: string) => void): Story {
    const story = new Story(kept, keep);
    long(story, known({ level }));
    return story;
  }

  it.each([
    [1, STORY.placeCrypt],
    [4, STORY.placeMoss],
    [7, STORY.placeIce],
  ])("comes once on arriving at floor %i, and goes by itself", (level, place) => {
    const story = new Story();
    long(story, known());
    long(story, known());
    if (level > 1) long(story, known({ level: level - 1 }));
    expect(story.frame(known({ level }), 16)).toBe(place);
    expect(long(story, known({ level }))).toBeUndefined();
    // Up and down again.
    expect(long(story, known({ level: level - 1 }))).toBeUndefined();
    expect(story.frame(known({ level }), 16)).toBeUndefined();
    expect(story.frame(known({ level: level + 1 }), 16)).toBeUndefined();
    expect(story.frame(known({ level }), 16)).toBeUndefined();
  });

  it("waits until the hero has left the floorkeeper", () => {
    const story = on(3);
    expect(long(story, known({ level: 4, atKeeper: true }))).toBeUndefined();
    expect(story.frame(known({ level: 4 }), 16)).toBe(STORY.placeMoss);
  });

  it("comes on no other floor", () => {
    const story = on(1);
    for (const level of [2, 3, 5, 6, 8, 9, 10])
      expect(story.frame(known({ level }), 16)).toBeUndefined();
  });

  it("comes again in a new run", () => {
    const story = on(3);
    expect(story.frame(known({ level: 4 }), 16)).toBe(STORY.placeMoss);
    long(story, known({ run: 8 }));
    long(story, known({ run: 8, level: 3 }));
    expect(story.frame(known({ run: 8, level: 4 }), 16)).toBe(STORY.placeMoss);
  });

  it("lets the second line of the yard go first", () => {
    const story = new Story();
    long(story, state());
    expect(story.frame(state({ level: 1 }), 16)).toBeUndefined();
    expect(story.frame(known({ level: 1 }), 16)).toBe(STORY.yard2);
    story.close();
    expect(story.frame(known({ level: 1 }), 16)).toBe(STORY.placeCrypt);
  });

  it("does not hide the second line of the yard in a fight", () => {
    const story = new Story();
    long(story, state());
    story.frame(state({ level: 1 }), 16);
    const fight = known({ level: 1, attacked: () => true });
    expect(story.frame(fight, 16)).toBe(STORY.yard2);
    expect(story.frame(fight, 16)).toBe(STORY.yard2);
    expect(long(story, fight)).toBeUndefined();
  });

  it("waits for the camp and for a line about the quests", () => {
    const story = on(3);
    expect(long(story, known({ level: 4, covered: true }))).toBeUndefined();
    expect(long(story, known({ level: 4, news: true }))).toBeUndefined();
    expect(story.frame(known({ level: 4 }), 16)).toBe(STORY.placeMoss);
    // What is said later does not take it away.
    expect(story.frame(known({ level: 4, news: true }), 16)).toBe(STORY.placeMoss);
  });

  it("is dropped when the party goes on before there was time for it", () => {
    const story = on(3);
    expect(story.frame(known({ level: 4, covered: true }), 16)).toBeUndefined();
    expect(story.frame(known({ level: 5 }), 16)).toBeUndefined();
    expect(story.frame(known({ level: 4 }), 16)).toBeUndefined();
    expect(story.frame(known({ level: 3 }), 16)).toBeUndefined();
    expect(story.frame(known({ level: 4 }), 16)).toBeUndefined();
  });

  it("makes way for a fight and keeps its time", () => {
    const story = on(3);
    const calm = known({ level: 4 });
    const fight = known({ level: 4, attacked: () => true });
    expect(long(story, fight)).toBeUndefined();
    let waited = 0;
    while (!story.frame(calm, MAX_FRAME_MS)) waited += MAX_FRAME_MS;
    expect(waited).toBeLessThan(CALM_MS);
    expect(waited).toBeGreaterThan(CALM_MS / 2);
    expect(long(story, fight)).toBeUndefined();
    for (let ms = 0; ms < CALM_MS; ms += MAX_FRAME_MS) story.frame(calm, MAX_FRAME_MS);
    let read = 0;
    while (story.frame(calm, MAX_FRAME_MS)) read += MAX_FRAME_MS;
    expect(read).toBeGreaterThan(captionMs(STORY.placeMoss.text) - 500);
    expect(read).toBeLessThanOrEqual(captionMs(STORY.placeMoss.text));
  });

  it("does not hide the lines of a boss in its fight", () => {
    const story = on(2);
    const at = (boss: number): StoryState =>
      known({
        level: 3,
        enemies: [{ type: EnemyType.Clapper, state: boss }],
        attacked: () => true,
      });
    story.frame(at(EnemyState.Asleep), 16);
    expect(story.frame(at(EnemyState.Walk), 16)).toBe(STORY.clapper);
  });

  it("is not for those who join there, but for them too further down", () => {
    const story = new Story();
    expect(story.frame(known({ level: 4 }), 16)).toBe(STORY.late);
    expect(long(story, known({ level: 4 }))).toBeUndefined();
    // From below it is no arrival at a new place.
    long(story, known({ level: 5 }));
    expect(story.frame(known({ level: 4 }), 16)).toBeUndefined();
    long(story, known({ level: 6 }));
    expect(story.frame(known({ level: 7 }), 16)).toBe(STORY.placeIce);
  });

  it("does not come again after a reload, but in the next run", () => {
    let kept = "";
    const keep = (now: string): void => void (kept = now);
    const story = on(3, kept, keep);
    expect(story.frame(known({ level: 4 }), 16)).toBe(STORY.placeMoss);
    const again = on(4, kept, keep);
    long(again, known({ level: 3 }));
    expect(again.frame(known({ level: 4 }), 16)).toBeUndefined();
    long(again, known({ level: 6 }));
    expect(again.frame(known({ level: 7 }), 16)).toBe(STORY.placeIce);
    const third = on(3, kept, keep);
    expect(third.frame(known({ level: 4 }), 16)).toBeUndefined();
    long(third, known({ run: 9, level: 3 }));
    expect(third.frame(known({ run: 9, level: 4 }), 16)).toBe(STORY.placeMoss);
  });

  it("counts only fiends that are near and about", () => {
    const own = { x: 100, y: 100 };
    const at = (x: number, state: number): boolean => underAttack(own, [{ x, y: 100, state }]);
    expect(underAttack(own, [])).toBe(false);
    expect(at(300, EnemyState.Walk)).toBe(true);
    expect(at(900, EnemyState.Walk)).toBe(false);
    expect(at(120, EnemyState.Dying)).toBe(false);
    expect(at(120, EnemyState.Asleep)).toBe(false);
  });
});
