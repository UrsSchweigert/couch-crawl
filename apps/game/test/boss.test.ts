import { describe, expect, it } from "vitest";
import { EnemyState, ALL_SECRETS } from "@couch-crawl/sim";
import { BOSS_LOOKS, bossPose } from "../src/bossArt";
import { bossPanel } from "../src/bossText";

const king = { type: 13, health: 0.5, state: EnemyState.Walk };
const hall = {
  puzzle: 2,
  round: 1,
  until: 0,
  done: 3,
  need: 10,
  plates: [],
  embers: [],
  hands: [],
};

describe("the line in a boss fight", () => {
  it("appears once the boss is awake", () => {
    const clapper = { type: 10, health: 1, state: EnemyState.Asleep };
    expect(bossPanel([clapper], undefined, 0, ALL_SECRETS)).toBeUndefined();
    const awake = { ...clapper, state: EnemyState.Walk };
    expect(bossPanel([awake], undefined, 0, ALL_SECRETS)).toMatchObject({
      name: "Old Clapper",
      line: "",
    });
  });

  it("says what to do, and when to hit", () => {
    expect(bossPanel([king], hall, 0, ALL_SECRETS)).toMatchObject({
      shielded: true,
      line: "Stand on all glowing plates at the same time (3 of 10)",
    });
    expect(bossPanel([king], { ...hall, until: 700 }, 100, ALL_SECRETS)).toMatchObject({
      shielded: false,
      line: "His shield is broken: hit him! (10 s)",
    });
  });
});

describe("a boss's figure", () => {
  it("only ever asks for frames it has", () => {
    for (const [type, { clips }] of Object.entries(BOSS_LOOKS)) {
      for (const state of Object.values(EnemyState)) {
        for (let ticks = 0; ticks < 200; ticks++) {
          const pose = bossPose(Number(type), state, ticks, ticks * 3, 0, ticks * 17);
          expect(pose.index).toBeLessThan(clips[pose.clip] ?? 0);
        }
      }
    }
  });
});
