/** Which moments are worth a picture, and which of them stay. */
import { PICTURES_PER_SESSION } from "@couch-crawl/protocol";
import {
  Action,
  EnemyState,
  EnemyType,
  RunResult,
  addHero,
  createWorld,
  dummyEnemy,
  type World,
} from "@couch-crawl/sim";
import { describe, expect, it } from "vitest";
import { Fights, MIN_SCORE, PER_FIGHT, inView, place, sceneScore, type Taken } from "../src/scenes";

const HERE = { x: 400, y: 300 };

function world(heroes = 2): World {
  const made = createWorld(1);
  for (let slot = 0; slot < heroes; slot++) {
    addHero(made, slot, 0);
    Object.assign(made.heroes[slot]!, { x: HERE.x + slot * 20, y: HERE.y });
  }
  return made;
}
const fiends = (count: number, at = HERE) =>
  Array.from({ length: count }, (_, i) => dummyEnemy(i + 1, at.x + 10 * i, at.y + 40));
const score = (of: World): number => sceneScore(of, of.heroes[0]!);

describe("the score of a scene", () => {
  it("is nothing without a fight", () => {
    const quiet = world(10);
    expect(score(quiet)).toBe(0);
    quiet.enemies = fiends(5).map((e) => ({ ...e, state: EnemyState.Asleep }));
    expect(score(quiet)).toBe(0);
  });

  it("goes up with fiends, elites, heroes who strike and what flies", () => {
    const fight = world();
    fight.enemies = fiends(3);
    let last = score(fight);
    const better = (): void => {
      expect(score(fight)).toBeGreaterThan(last);
      last = score(fight);
    };
    fight.enemies = fiends(6);
    better();
    fight.enemies[0]!.elite = true;
    better();
    fight.heroes[1]!.action = Action.BigSweep;
    better();
    fight.bolts = [{ id: 90, x: HERE.x, y: HERE.y } as World["bolts"][number]];
    better();
    // Somebody is down, and is being helped up.
    fight.heroes[1]!.action = Action.None;
    last = score(fight);
    fight.heroes[1]!.health = 0;
    const down = score(fight);
    fight.heroes[1]!.reviveTicks = 10;
    expect(score(fight)).toBeGreaterThan(down);
    better();
  });

  it("has a boss well above a crowd", () => {
    const crowd = world();
    crowd.enemies = fiends(12);
    const boss = world();
    boss.enemies = [{ ...fiends(1)[0]!, type: EnemyType.King, state: EnemyState.Cast }];
    expect(score(boss)).toBeGreaterThan(score(crowd));
    // More than a screen can show in order adds nothing.
    const mob = world();
    mob.enemies = fiends(12).concat(fiends(12));
    expect(score(mob)).toBe(score(crowd));
  });

  it("counts only what this player sees", () => {
    const far = { x: HERE.x + 600, y: HERE.y };
    const fight = world();
    fight.enemies = fiends(8, far);
    expect(inView(HERE, far)).toBe(false);
    expect(score(fight)).toBe(0);
    Object.assign(fight.heroes[1]!, far);
    expect(sceneScore(fight, fight.heroes[1]!)).toBeGreaterThan(0);
  });

  it("is nothing while nothing moves, for who is down or hidden, and once the run is over", () => {
    const changes: ((of: World) => void)[] = [
      (of) => (of.campTicks = 5),
      (of) => (of.introTicks = 5),
      (of) => (of.clearedTicks = 5),
      (of) => (of.result = RunResult.Wiped),
      (of) => (of.heroes[0]!.health = 0),
      (of) => (of.heroes[0]!.stealthTicks = 5),
    ];
    for (const change of changes) {
      const fight = world();
      fight.enemies = fiends(8);
      expect(score(fight)).toBeGreaterThan(0);
      change(fight);
      expect(score(fight), String(change)).toBe(0);
    }
  });
});

describe("the best of a session", () => {
  const taken = (id: string, fight: string, points: number): Taken => ({
    id,
    fight,
    score: points,
  });
  /** Offers the scenes one after the other; returns what is left. */
  function choose(scenes: { fight: string; score: number }[]): Taken[] {
    let kept: Taken[] = [];
    scenes.forEach((scene, i) => {
      const spot = place(kept, scene);
      if (!spot) return;
      kept = [...kept.filter(({ id }) => id !== spot.drop), { id: `${i}`, ...scene }];
    });
    return kept;
  }

  it("are never ten of the same fight", () => {
    const boss = Array.from({ length: 30 }, (_, i) => ({ fight: "boss 3", score: 90 + i * 20 }));
    const others = Array.from({ length: 12 }, (_, i) => ({ fight: `fight ${i}`, score: 40 + i }));
    const kept = choose([...others, ...boss]);
    expect(kept).toHaveLength(PICTURES_PER_SESSION);
    expect(kept.filter(({ fight }) => fight === "boss 3")).toHaveLength(PER_FIGHT);
    expect(new Set(kept.map(({ fight }) => fight)).size).toBe(PICTURES_PER_SESSION - 1);
  });

  it("are the best ones, whatever the order", () => {
    const scenes = Array.from({ length: 40 }, (_, i) => ({
      fight: `fight ${i}`,
      score: 30 + i * 9,
    }));
    const best = scenes.slice(-PICTURES_PER_SESSION).map((s) => s.score);
    const scores = (kept: Taken[]) => kept.map((k) => k.score).sort((a, b) => a - b);
    expect(scores(choose(scenes))).toEqual(best);
    expect(scores(choose([...scenes].reverse()))).toEqual(best);
  });

  it("take no dull scene, and none that is hardly better", () => {
    expect(place([], { fight: "a", score: MIN_SCORE - 1 })).toBe(undefined);
    expect(place([], { fight: "a", score: MIN_SCORE })).toEqual({});
    const two = [taken("1", "a", 50), taken("2", "a", 60)];
    expect(place(two, { fight: "a", score: 55 })).toBe(undefined);
    expect(place(two, { fight: "a", score: 58 })).toEqual({ drop: "1" });
    expect(place(two, { fight: "b", score: 31 })).toEqual({});
  });
});

describe("fights", () => {
  it("are told apart by a rest, a floor or a boss", () => {
    const fights = new Fights();
    const on = world();
    const first = fights.at(on, 40, 0);
    expect(fights.at(on, 0, 5000)).toBe(first);
    expect(fights.at(on, 40, 9000)).toBe(first);
    fights.at(on, 0, 10_000);
    expect(fights.at(on, 40, 25_000)).not.toBe(first);
    const second = fights.at(on, 40, 26_000);
    on.room = { ...on.room, seed: 99 };
    expect(fights.at(on, 40, 27_000)).not.toBe(second);
    // However often the party tries it.
    on.enemies = [{ ...fiends(1)[0]!, type: EnemyType.King }];
    const boss = fights.at(on, 60, 28_000);
    fights.at(on, 0, 30_000);
    expect(fights.at(on, 60, 90_000)).toBe(boss);
  });
});
