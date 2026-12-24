import { describe, expect, it } from "vitest";
import { EnemyState, ALL_SECRETS } from "@couch-crawl/sim";
import { BOSS_LOOKS, bossPose } from "../src/bossArt";
import { bossPanel } from "../src/bossText";
import { countLine } from "../src/secretText";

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
    const alone = bossPanel([awake], undefined, 0, ALL_SECRETS, false, true);
    expect(alone?.line).toContain("takes a team");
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

describe("the words before a boss", () => {
  const asleep = (type: number, found: number) =>
    bossPanel([{ type, health: 1, state: EnemyState.Asleep }], undefined, 0, found, true);

  it("say how tough the missing secrets make it", () => {
    expect(asleep(10, 0)).toMatchObject({
      name: "Old Clapper x2.5",
      line: "0 of 3 secrets found here. Old Clapper is 2.5 times as tough. Missed ones can still be fetched.",
    });
    expect(asleep(10, 0b1)?.line).toContain("1 of 3 secrets found here. Old Clapper is 2 times");
    expect(asleep(13, 0)?.line).toContain("0 of 9 secrets found. The Lantern King is 5.5 times");
    // Nobody can go back for them from the last hall.
    expect(asleep(13, 0)?.line).not.toContain("fetched");
    expect(asleep(13, ALL_SECRETS)).toBeUndefined();
  });

  it("stand in the count too", () => {
    expect(countLine(0b1, 1, 0)).toBe("Secrets found: 1 of 9 · Old Clapper x2 · King x5");
    expect(countLine(0, 10, 3)).toBe("Secrets found: 0 of 9 · King x5.5");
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
