import {
  Action,
  DYING_TICKS,
  ENEMY_KINDS,
  EnemyState,
  EnemyType,
  SWING,
  TICK_SECONDS,
  fiendsAt,
} from "@couch-crawl/sim";
import { describe, expect, it } from "vitest";
import {
  CLIPS,
  SWING_MS,
  enemyPose,
  facing,
  fiend,
  frameName,
  heroPose,
  heroStride,
  newEnemy,
  newHero,
  voiceOf,
} from "../src/anim";
import { atlasPages, floorPages, gearPage, gearPages, keptPages, nearPages } from "../src/pages";

describe("the pages of the atlas", () => {
  it("are all loaded at the start, but those of a place", () => {
    const files = ["moss.json", "warrior.json", "heroes.json", "atlas.webp", "atlas.json"];
    expect(atlasPages(files)).toEqual(["atlas", "heroes", "warrior"]);
  });
});

describe("the pages kept on a floor", () => {
  it("are those of three floors while they are compressed", () => {
    expect(keptPages(7, true)).toEqual(
      expect.arrayContaining([6, 7, 8].flatMap((level) => [...floorPages(level)])),
    );
    expect(keptPages(7, true)).toHaveLength(10);
    expect(keptPages(0, true)).toEqual(["surface", "village", "crypt", "mudling"]);
    // The village is large, and only seen from the yard.
    expect(keptPages(1, true)).toEqual(expect.arrayContaining(["surface"]));
    for (let level = 1; level <= 10; level++) {
      expect(keptPages(level, true)).not.toContain("village");
    }
  });

  it("are only its own of the original ones", () => {
    for (let level = 0; level <= 10; level++) {
      expect(keptPages(level, false)).toEqual(floorPages(level));
    }
    expect(keptPages(7, false)).toEqual(["ice", "frostling"]);
  });

  it("leave the rest of the floors beside it to be fetched ahead, the next one's first", () => {
    expect(nearPages(0, false)).toEqual(["crypt", "mudling"]);
    expect(nearPages(7, false)[0]).toBe("rimespitter");
    expect(nearPages(7, false)).toContain("moss");
    // Of nine floors: the last hall is the exception below.
    for (let level = 0; level <= 8; level++) {
      const village = level === 1 ? ["village"] : [];
      expect(nearPages(level, true)).toEqual(village);
      const both = [...keptPages(level, false), ...nearPages(level, false)];
      expect(both.sort()).toEqual([...keptPages(level, true), ...village].sort());
    }
  });
});

describe("the pages of the last hall", () => {
  const hall = floorPages(10);

  it("are not in graphics memory before the party is there, but their files are fetched", () => {
    const kept = keptPages(9, true);
    expect([...kept].sort()).toEqual([...new Set([...floorPages(8), ...floorPages(9)])].sort());
    expect(kept.filter((page) => hall.includes(page))).toEqual([]);
    expect(nearPages(9, true)).toEqual(hall);
    expect(nearPages(9, false)).toEqual(expect.arrayContaining([...hall]));
  });

  it("are not kept for all four bosses below, who are loaded on arrival", () => {
    const four = floorPages(13);
    expect(four).toEqual(
      expect.arrayContaining(["casting", "finalboss", "clapper", "morel", "hog"]),
    );
    for (const compressed of [true, false]) {
      expect(keptPages(13, compressed)).toEqual(four);
      expect(nearPages(13, compressed)).toEqual([]);
    }
  });

  it("are alone there: nobody goes back up", () => {
    for (const compressed of [true, false]) {
      expect(keptPages(10, compressed)).toEqual(hall);
      expect(nearPages(10, compressed)).toEqual([]);
    }
  });
});

describe("the pages of the Old Foundry", () => {
  const down = (from: number): readonly string[] =>
    [...new Set(floorPages(from))].filter((page) => !keptPages(from - 1, true).includes(page));

  it("are both floors' together, loaded on arrival, and of nothing else", () => {
    const both = new Set([...floorPages(11), ...floorPages(12)]);
    for (const level of [11, 12]) {
      expect(new Set(keptPages(level, true))).toEqual(both);
      expect(keptPages(level, false)).toEqual(floorPages(level));
    }
    expect(down(12)).toEqual([]);
    expect(down(11)).toEqual(floorPages(11));
  });

  it("have the files of the hall below fetched on the last of them, and never those above", () => {
    expect(nearPages(11, true)).toEqual([]);
    expect(new Set([...nearPages(12, true), ...keptPages(12, true)])).toEqual(
      new Set([...floorPages(11), ...floorPages(12), ...floorPages(13)]),
    );
  });

  it("show every known fiend there in its coat", () => {
    for (const level of [11, 12]) {
      for (const type of ([1, 2, 3] as const).flatMap((base) => fiendsAt(level, base)))
        expect(fiend(type, level)).toMatch(/^hot/);
      expect(floorPages(level).filter((page) => page === "frostling")).toEqual([]);
    }
    expect(fiend(EnemyType.Frostling, 7)).toBe("frostling");
  });
});

describe("the pages of weapons and armour", () => {
  it("are loaded at the start for the plain weapon only", () => {
    const files = ["warrior.json", "warrior_w0.json", "warrior_w1.json", "warrior_a1.json"];
    expect(atlasPages(files)).toEqual(["warrior", "warrior_w0"]);
    expect(atlasPages(["village.json", "hostghost.json", "surface.json", "shrines.json"])).toEqual(
      [],
    );
    expect(atlasPages(["bell.json"])).toEqual([]);
    expect(atlasPages(["secrets-crypt.json", "secrets-ice.json"])).toEqual([]);
    expect(atlasPages(["named-crypt.json", "named-ice.json"])).toEqual([]);
    expect(gearPages(files)).toEqual(["warrior_w0", "warrior_w1", "warrior_a1"]);
  });

  it("are one for each look, and none for plain armour", () => {
    expect(gearPage("cleric", "w", 0)).toBe("cleric_w0");
    expect(gearPage("cleric", "a", 2)).toBe("cleric_a2");
    expect(gearPage("cleric", "a", 0)).toBeUndefined();
  });
});

describe("sprite directions", () => {
  it("face the way somebody aims on screen", () => {
    expect(facing(0, 1)).toBe(0);
    expect(facing(1, 0)).toBe(2);
    expect(facing(0, -1)).toBe(4);
    expect(facing(-1, 0)).toBe(6);
    expect(facing(-1, 1)).toBe(7);
  });

  it("name their frames as the atlas does", () => {
    expect(frameName("warrior", { clip: "run", direction: 3, index: 5 })).toBe("warrior_run_3_05");
  });
});

const still = { slot: 0, x: 100, y: 100, action: 0, health: 100, aim: 2 };

describe("the Warrior's picture", () => {
  it("idles while standing and runs where it goes, not where it aims", () => {
    const memory = newHero(100, 100);
    expect(heroPose(memory, still, 1000)).toMatchObject({ clip: "idle", direction: 2 });
    const run = heroPose(memory, { ...still, x: 103, heading: 7 }, 1016);
    expect(run).toMatchObject({ clip: "run", direction: 7 });
    // A frame that repeats the position is still running, the same way.
    expect(heroPose(memory, { ...still, x: 103 }, 1033)).toMatchObject({
      clip: "run",
      direction: 7,
    });
    expect(heroPose(memory, { ...still, x: 103 }, 1300).clip).toBe("idle");
  });

  it("steps with the distance covered", () => {
    const memory = newHero(0, 0);
    const frames = new Set<number>();
    for (let i = 1; i <= 30; i++) {
      frames.add(heroPose(memory, { ...still, x: i * 3, y: 0, heading: 1 }, i * 16).index);
    }
    expect(frames.size).toBe(CLIPS.warrior.run);
  });

  it("takes shorter steps when rendered on the large canvas", () => {
    expect([heroStride(320), heroStride(640)]).toEqual([60, 45]);
    const walked = (canvas: number): number => {
      const memory = newHero(0, 0);
      const hero = { ...still, x: 30, y: 0 };
      return heroPose(memory, hero, 16, "ranger", heroStride(canvas)).index;
    };
    expect([walked(320), walked(640)]).toEqual([4, 5]);
  });

  it("pulls back for a blink, strikes, and ends a Swing before the next one", () => {
    const memory = newHero(100, 100);
    const swing = { ...still, action: Action.Swing };
    const at = (t: number, hero = still) => heroPose(memory, hero, 1000 + t);
    expect(at(0, swing)).toMatchObject({ clip: "swing", index: 0, direction: 2 });
    expect(at(40, swing).index).toBe(1);
    expect(at(150, swing).index).toBe(4);
    // The simulation's action is over after 200 ms; the follow-through is not.
    expect(at(230)).toMatchObject({ clip: "swing", index: 5 });
    expect(at(SWING_MS - 1)).toMatchObject({ clip: "swing", index: CLIPS.warrior.swing - 1 });
    expect(at(SWING_MS).clip).toBe("idle");
    expect(SWING_MS).toBeLessThan(SWING.cooldown * TICK_SECONDS * 1000);
  });

  it("breaks off the recovery, but not the blow, to walk on", () => {
    const memory = newHero(100, 100);
    heroPose(memory, { ...still, action: Action.Swing }, 1000);
    const step = (x: number, t: number) => heroPose(memory, { ...still, x }, 1000 + t).clip;
    expect(step(103, 150)).toBe("swing");
    expect(step(106, 260)).toBe("run");
  });

  it("turns once round for the sweep", () => {
    const memory = newHero(100, 100);
    const sweep = { ...still, action: Action.BigSweep };
    const seen = new Set<number>();
    for (let t = 0; t < 200; t += 8) seen.add(heroPose(memory, sweep, 1000 + t).direction);
    expect(seen.size).toBe(8);
  });

  it("falls once and stays down", () => {
    const memory = newHero(100, 100);
    const down = { ...still, health: 0 };
    expect(heroPose(memory, down, 1000)).toMatchObject({ clip: "down", index: 0 });
    expect(heroPose(memory, down, 9000).index).toBe(CLIPS.warrior.down - 1);
    expect(heroPose(memory, still, 9016).clip).toBe("idle");
  });
});

describe("a fiend's picture", () => {
  const at = (type: number, state: number) => ({ type, x: 0, y: 0, state });
  const mudling = EnemyType.Mudling;
  const windup = ENEMY_KINDS[1].windup;

  it("raises early, holds, and strikes on the hit", () => {
    const memory = newEnemy(0, 0);
    const pose = (state: number, tick: number) =>
      enemyPose(memory, at(mudling, state), 0, tick, tick * 16);
    expect(pose(EnemyState.Windup, 0)).toMatchObject({ clip: "attack", index: 0 });
    expect(pose(EnemyState.Windup, windup / 2).index).toBe(2);
    expect(pose(EnemyState.Windup, windup - 1).index).toBe(3);
    expect(pose(EnemyState.Recover, windup)).toMatchObject({ clip: "attack", index: 4 });
    expect(pose(EnemyState.Recover, windup + 40)).toMatchObject({ clip: "walk", index: 0 });
  });

  it("does not strike when the windup was cut short", () => {
    const memory = newEnemy(0, 0);
    enemyPose(memory, at(mudling, EnemyState.Windup), 0, 0, 0);
    expect(enemyPose(memory, at(mudling, EnemyState.Recover), 0, 5, 80).clip).toBe("walk");
  });

  it("is its own, with the voice of the one it fights like", () => {
    const own = [4, 5, 6, 7, 8, 9].map(fiend);
    expect(own).toEqual([
      "bramblet",
      "bogbelly",
      "stumphorn",
      "frostling",
      "rimespitter",
      "snowroller",
    ]);
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9].map(voiceOf)).toEqual([1, 2, 3, 1, 2, 3, 1, 2, 3]);
    // Its frames are counted like those of the one that stands in until its page is loaded.
    for (const type of [4, 5, 6, 7, 8, 9]) {
      expect(CLIPS[fiend(type)!]).toEqual(CLIPS[fiend(voiceOf(type))!]);
    }
    expect(fiend(EnemyType.Morel)).toBe("puffcap");
  });

  it("charges and then stands dazed", () => {
    const memory = newEnemy(0, 0);
    const rock = EnemyType.Boulderback;
    expect(enemyPose(memory, at(rock, EnemyState.Charge), 0, 0, 0).clip).toBe("charge");
    expect(enemyPose(memory, at(rock, EnemyState.Recover), 0, 30, 500).index).toBe(4);
    expect(enemyPose(memory, at(rock, EnemyState.Recover), 0, 80, 1300).index).toBeGreaterThan(5);
  });

  it("dies through all its frames in the time it has", () => {
    const memory = newEnemy(0, 0);
    const dying = at(mudling, EnemyState.Dying);
    expect(enemyPose(memory, dying, 0, 100, 0)).toMatchObject({ clip: "die", index: 0 });
    expect(enemyPose(memory, dying, 0, 100 + DYING_TICKS, 300).index).toBe(3);
  });
});
