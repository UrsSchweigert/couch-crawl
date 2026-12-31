import { describe, expect, it } from "vitest";
import { ALL_BOSSES, ALL_SECRETS, COMPANY_TICKS, EnemyState, Puzzle } from "@couch-crawl/sim";
import { BOSS_LOOKS, bossPose } from "../src/bossArt";
import { BEGINS_TICKS, FightStart, LoneWatch, bossPanel, hallPanel } from "../src/bossText";
import { mercyLine } from "../src/mercyView";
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

describe("the line where several bosses fight together", () => {
  const { Walk, Dying } = EnemyState;
  const clapper = { type: 10, health: 0.9, state: Walk as number };
  const hog = { type: 12, health: 0.4, state: Walk as number };
  const line = (enemies: (typeof clapper)[], played?: typeof hall) =>
    bossPanel(enemies, played, 0, ALL_SECRETS);

  it("is that of the King's puzzle as long as he stands, wherever he is in the list", () => {
    expect(line([clapper, hog, king], hall)).toMatchObject({
      ...{ name: "The Lantern King", health: 0.5, shielded: true },
      line: "Stand on all glowing plates at the same time (3 of 10)",
    });
  });

  it("never gives his puzzle or his shield to another", () => {
    for (const played of [hall, undefined]) {
      expect(line([clapper, hog, { ...king, state: Dying }], played)).toEqual({
        ...{ name: "Old Clapper", health: 0.9, shielded: false, line: "" },
      });
    }
  });

  it("goes on with the next while one falls", () => {
    expect(line([{ ...clapper, state: Dying }, hog])?.name).toBe("The Hoarfrost Hog");
    expect(line([{ ...clapper, state: Dying }])).toBeUndefined();
  });

  it("calls nobody alone there", () => {
    const arena = { x: 0, y: 0, half: 290, bosses: [10, 12] };
    const one = { x: 0, y: 0, health: 100 };
    expect(new LoneWatch().alone([{ ...clapper, id: 1 }], [one], arena, 5)).toBe(false);
  });

  it("says that an intervention weakens all of them", () => {
    expect(mercyLine(ALL_BOSSES)).toBe(
      "Divine intervention! All four bosses lose 25% of their full strength.",
    );
    expect(mercyLine(10)).toBe("Divine intervention! Old Clapper loses 25% of its full strength.");
  });
});

describe("the four bars of the hall where all bosses fight", () => {
  const { Walk, Asleep, Dying } = EnemyState;
  const order = [10, 11, 12, 13];
  const four = [
    { type: 13, health: 0.5, state: Walk as number },
    { type: 10, health: 0.9, state: Walk as number },
    { type: 11, health: 0.7, state: Walk as number },
    { type: 12, health: 0.4, state: Walk as number },
  ];
  const panel = (enemies: typeof four, played?: typeof hall, next?: number) =>
    hallPanel(enemies, order, played, 100, next);

  it("stand in the order of their turns, whatever the order of the fiends", () => {
    const bars = panel(four, hall)!.bars;
    expect(bars.map(({ name, health }) => [name, health])).toEqual([
      ["Old Clapper", 0.9],
      ["Mother Morel", 0.7],
      ["Hoarfrost Hog", 0.4],
      ["Lantern King", 0.5],
    ]);
    expect(bars.map(({ shielded }) => shielded)).toEqual([false, false, false, true]);
  });

  it("light the one whose turn is next, and none that has fallen", () => {
    const lit = (enemies: typeof four, next?: number) =>
      panel(enemies, hall, next)!.bars.flatMap((bar) => (bar.next ? [bar.type] : []));
    expect(lit(four, 12)).toEqual([12]);
    expect(lit(four)).toEqual([]);
    expect(lit(four.slice(0, 3), 12)).toEqual([]);
  });

  it("keep the place of one that has fallen, dying or gone", () => {
    for (const enemies of [
      four.slice(0, 3),
      four.map((e) => (e.type === 12 ? { ...e, state: Dying } : e)),
    ]) {
      const bars = panel(enemies, hall)!.bars;
      expect(bars).toHaveLength(4);
      expect(bars[2]).toMatchObject({ type: 12, fallen: true, health: 0 });
      expect(bars.filter(({ fallen }) => fallen)).toHaveLength(1);
    }
  });

  it("are not there before the fight, nor after it", () => {
    expect(panel(four.map((e) => ({ ...e, state: Asleep })))).toBeUndefined();
    expect(panel([], hall)).toBeUndefined();
  });

  it("say of whom the line speaks, and nothing once the King has fallen", () => {
    expect(panel(four, hall)?.line).toBe("Stand on all glowing plates at the same time (3 of 10)");
    expect(panel(four, { ...hall, puzzle: Puzzle.Hammer })?.line).toBe(
      "Lure the King's hammer onto the glowing plates, then run (3 of 10)",
    );
    const broken = panel(four, { ...hall, until: 700 });
    expect(broken?.line).toBe("The King's shield is broken: hit him! (10 s)");
    expect(broken?.bars[3]?.shielded).toBe(false);
    expect(panel(four.slice(1), hall)?.line).toBe("");
  });
});

describe("whether a boss has one hero alone before it", () => {
  const arena = { x: 0, y: 0, half: 290, bosses: [10] };
  const clapper = { id: 5, type: 10, state: EnemyState.Walk as number };
  const [near, far] = [
    { x: 50, y: 0, health: 100 },
    { x: 900, y: 0, health: 100 },
  ];

  it("goes by who has been in the arena together, and gives a lost player time", () => {
    const watch = new LoneWatch();
    const alone = (heroes: (typeof near)[], tick: number, state = clapper.state): boolean =>
      watch.alone([{ ...clapper, state }], heroes, arena, tick);
    expect(alone([near], 1, EnemyState.Asleep)).toBe(false);
    expect(alone([near], 2)).toBe(true);
    expect(alone([near, far], 3)).toBe(true);
    expect(alone([near, near], 4)).toBe(false);
    // Down or outside is still company.
    expect(alone([near, { ...far, health: 0 }], 5)).toBe(false);
    expect(alone([near], 4 + COMPANY_TICKS)).toBe(false);
    expect(alone([near], 5 + COMPANY_TICKS)).toBe(true);
    expect(alone([near, near], 6 + COMPANY_TICKS)).toBe(false);
    // The next fight begins anew.
    expect(alone([near, near], 7 + COMPANY_TICKS, EnemyState.Asleep)).toBe(false);
    expect(alone([near], 8 + COMPANY_TICKS)).toBe(true);
  });
});

describe("the words before a boss", () => {
  const asleep = (type: number, found: number) =>
    bossPanel([{ type, health: 1, state: EnemyState.Asleep }], undefined, 0, found, true);

  it("say how tough the missing secrets make it", () => {
    expect(asleep(10, 0)).toMatchObject({
      name: "Old Clapper x1.75",
      line: "0 of 3 secrets found here. Old Clapper is 1.75 times as tough. Missed ones can still be fetched.",
    });
    expect(asleep(10, 0b1)?.line).toBe(
      "1 of 3 secrets found: Old Clapper is weaker, but still 1.5 times as tough. Missed ones can still be fetched.",
    );
    expect(asleep(13, 0b1)?.line).toBe(
      "1 of 9 secrets found: The Lantern King is weaker, but still 3 times as tough.",
    );
    expect(asleep(13, 0)?.line).toContain("0 of 9 secrets found. The Lantern King is 3.25 times");
    // Nobody can go back for them from the last hall.
    expect(asleep(13, 0)?.line).not.toContain("fetched");
    expect(asleep(13, ALL_SECRETS)?.line).toBe(
      "All 9 secrets found: The Lantern King is as weak as can be",
    );
    expect(asleep(10, 0b111)).toMatchObject({
      name: "Old Clapper",
      line: "All 3 secrets found: Old Clapper is as weak as can be",
    });
  });

  it("say as the fight begins that the secrets found were worth it", () => {
    const awake = { type: 10, health: 1, state: EnemyState.Walk };
    const line = (found: number, begins: boolean) =>
      bossPanel([awake], undefined, 0, found, true, false, begins)?.line;
    expect(line(0b11, true)).toBe("2 of 3 secrets found: Old Clapper is weaker");
    expect(line(0b111, true)).toBe("All 3 secrets found: Old Clapper is as weak as can be");
    // Those of another place are not for him.
    expect([line(0b111000, true), line(0, true), line(0b11, false)]).toEqual(["", "", ""]);
    // The King's puzzle has to be read at once.
    expect(bossPanel([king], hall, 0, ALL_SECRETS, true, false, true)?.line).toContain("plates");
  });

  it("know when a fight has just begun", () => {
    const start = new FightStart();
    const boss = (state: number, id = 5) => [{ id, type: 10, state }];
    expect(start.begins(boss(EnemyState.Asleep), 1000)).toBe(false);
    expect(start.begins(boss(EnemyState.Walk), 1010)).toBe(true);
    expect(start.begins(boss(EnemyState.Walk), 1009 + BEGINS_TICKS)).toBe(true);
    expect(start.begins(boss(EnemyState.Walk), 1010 + BEGINS_TICKS)).toBe(false);
    // The boss once more, after the party has been back at the checkpoint.
    expect(start.begins(boss(EnemyState.Asleep), 5000)).toBe(false);
    expect(start.begins(boss(EnemyState.Walk), 5010)).toBe(true);
    expect(start.begins([], 5020)).toBe(false);
  });

  it("stand in the count too", () => {
    expect(countLine(0b1, 1, 0)).toBe("Secrets found: 1 of 9 · Old Clapper x1.5 · King x3");
    expect(countLine(0, 13, 4)).toBe("Secrets found: 0 of 9");
    expect(countLine(0, 10, 3)).toBe("Secrets found: 0 of 9 · King x3.25");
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
