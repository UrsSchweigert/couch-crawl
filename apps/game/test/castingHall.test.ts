/** What the page makes out for itself where all four bosses fight at once (docs/specs/foundry.md). */
import { describe, expect, it } from "vitest";
import {
  CASTING_HALL,
  EnemyState,
  EnemyType,
  QUESTS,
  Quest,
  inArena,
  isBoss,
  maxHealth,
  step,
  type World,
} from "@couch-crawl/sim";
import { bossWorld, think } from "../../../packages/sim/test/bossBots";
import { Throwers } from "../src/throwers";
import { LIT_TICKS, TurnWatch } from "../src/turns";

const ORDER = [EnemyType.Clapper, EnemyType.Morel, EnemyType.Hog, EnemyType.King];

/** Heroes who play and are never beaten, so that the fight goes on. */
function play(world: World): void {
  const inputs = world.heroes.flatMap((hero) =>
    hero ? [[hero.slot, think(world, hero)] as const] : [],
  );
  step(world, new Map(inputs));
  for (const hero of world.heroes) if (hero) hero.health = maxHealth(hero);
}
const hall = (seed: number, heroes = 6, ribbon = false): World => {
  const world = bossWorld(CASTING_HALL, heroes, seed, 1 + (seed % 5));
  if (ribbon) {
    world.quests |= 1 << Quest.Race;
    world.questDone[Quest.Race] = (1 << QUESTS[Quest.Race]!.nodes.length) - 1;
  }
  return world;
};
/** As a snapshot shows them. */
const seen = (world: World) => world.enemies.map(({ id, type, state }) => ({ id, type, state }));

describe("who has thrown a circle", () => {
  it.each([
    ["every tick, as in local play", 1],
    ["every third, as in a session", 3],
  ])("is told right of every one, seen %s", (_, every) => {
    const by = new Map<number, number>();
    for (const seed of [1, 2, 3]) {
      const world = hall(seed);
      const throwers = new Throwers();
      for (let t = 1; t <= 4500; t++) {
        play(world);
        if (t % every) continue;
        const shots = world.shots.filter((shot) => !shot.bell);
        const known = throwers.of(shots, seen(world));
        for (const { id, volley } of shots) {
          const boss = ORDER[volley! % ORDER.length]!;
          expect(known.get(id), `seed ${seed}, tick ${t}`).toBe(boss);
          by.set(boss, (by.get(boss) ?? 0) + 1);
        }
      }
    }
    expect([...by.keys()].sort()).toEqual(ORDER);
  });

  it("goes by the size of the circle for whoever has just loaded the page", () => {
    const enemies = ORDER.map((type, id) => ({ id, type, state: EnemyState.Walk }));
    const of = (radius: number) => new Throwers().of([{ id: 9, radius }], enemies).get(9);
    expect([140, 110, 50, 120, 160, 100, 60].map(of)).toEqual([10, 10, 11, 11, 12, 13, 13]);
  });
});

describe("whose turn is next", () => {
  /** Every attack that came with a beat, and for how long the bar of its boss was lit just before. */
  function watch(world: World, ticks: number, every: number, fallen: number[] = []) {
    const turns = new TurnWatch();
    // They all sleep as the party comes in.
    // They are not placed before the first step, so they are given here.
    const asleep = ORDER.map((type, id) => ({ id, type, state: EnemyState.Asleep }));
    turns.next(asleep, ORDER, 0, true);
    const beats: { type: number; lit: number }[] = [];
    let [on, since, wrong] = [undefined as number | undefined, 0, 0];
    for (let t = 1; t <= ticks; t++) {
      const [was, turn] = [world.conductor?.wait, world.conductor?.turn ?? 0];
      const steps = world.bosses.map(({ step }) => step);
      if (t === 900)
        for (const boss of world.enemies)
          if (fallen.includes(boss.type))
            Object.assign(boss, { state: EnemyState.Walk, immune: false, health: 0 });
      play(world);
      const up = world.enemies.filter((e) => isBoss(e.type) && e.health > 0);
      // The clock has gone from a turn to the next, and somebody has begun: that was its attack.
      if (was !== undefined && world.conductor!.turn !== turn && up.length > 1) {
        const at = world.bosses.findIndex(
          ({ step }, i) => step > steps[i]! && (i + 1) % ORDER.length === world.conductor!.turn,
        );
        if (at >= 0) beats.push({ type: ORDER[at]!, lit: on === ORDER[at] ? t - since : 0 });
      }
      if (t % every) continue;
      const { arena } = world.room;
      const stands =
        world.shots.some((shot) => shot.bell) ||
        !world.heroes.some((h) => h && h.health > 0 && inArena(arena!, h));
      const next = turns.next(seen(world), ORDER, t, stands);
      if (next !== on) {
        // Lit, and then no attack of its own.
        if (on !== undefined && beats.at(-1)?.type !== on) wrong++;
        [on, since] = [next, t];
      }
    }
    return { beats, wrong };
  }

  it.each([
    ["every tick, as in local play", 1, 0],
    ["every third, as in a session", 3, 0],
    ["with a Hog who has his ribbon back", 3, 1],
  ])("is lit half a second before, seen %s", (_, every, favours) => {
    const all = [1, 2, 3, 4].map((seed) => watch(hall(seed, 6, favours === 1), 6000, every));
    const beats = all.flatMap((one) => one.beats);
    expect(beats.length).toBeGreaterThan(100);
    // Between two snapshots the last attack is seen a little late, and so is the light.
    const late = beats.filter(({ lit }) => lit < LIT_TICKS - 2 * (every - 1));
    const wrong = all.reduce((sum, one) => sum + one.wrong, 0);
    expect(late.length / beats.length, JSON.stringify(late)).toBeLessThan(0.05);
    expect(wrong / beats.length).toBeLessThan(0.05);
    expect(LIT_TICKS).toBe(30);
  });

  it("is lit for the first attack of the fight", () => {
    for (const seed of [1, 2, 3, 4]) {
      expect(watch(hall(seed), 600, 1).beats[0]!.lit).toBeGreaterThanOrEqual(LIT_TICKS);
    }
  });

  // Their rest after a rush is longer than the light: with few standing, one is often still at it.
  it("is not lit for a boss still resting from a rush, with two left", () => {
    const all = [1, 2, 3, 4, 5].map((seed) =>
      watch(hall(seed), 6000, 3, [EnemyType.Clapper, EnemyType.King]),
    );
    const beats = all.reduce((sum, one) => sum + one.beats.length, 0);
    const wrong = all.reduce((sum, one) => sum + one.wrong, 0);
    expect(wrong / beats, `${wrong} of ${beats}`).toBeLessThan(0.05);
  });
});
