import { describe, expect, it } from "vitest";
import {
  BOSSES,
  EnemyState,
  FINAL_FLOOR,
  RunResult,
  bossFactor,
  interventionTarget,
  intervene,
  step,
  type World,
} from "../src/index";
import { bossWorld } from "./bossBots";

const run = (world: World, ticks: number): void => {
  for (let t = 0; t < ticks; t++) step(world, new Map());
};
const boss = (world: World) => world.enemies.find((e) => e.id === world.bosses[0]?.id)!;
/** Everybody into the arena, so that it wakes. */
function wake(world: World): void {
  const { x, y } = world.room.arena!;
  for (const hero of world.heroes) if (hero) Object.assign(hero, { x, y: y + 200 });
  run(world, 2);
}

describe("divine intervention", () => {
  it("weakens an awake boss by a quarter of its full strength, at most twice", () => {
    const world = bossWorld(3, 4);
    wake(world);
    const full = Math.round(BOSSES[10]!.health * bossFactor(4));
    expect(boss(world).maxHealth).toBe(full);
    boss(world).health = full / 2;
    expect(intervene(world)).toMatchObject({ boss: 1, type: 10, left: 1 });
    expect(boss(world)).toMatchObject({
      maxHealth: full * 0.75,
      health: Math.round(full * 0.375),
      power: 75,
    });
    expect(intervene(world)).toMatchObject({ left: 0 });
    expect(boss(world)).toMatchObject({
      maxHealth: full / 2,
      health: Math.round(full / 4),
      power: 50,
    });
    expect(intervene(world)).toBeUndefined();
    expect(boss(world).maxHealth).toBe(full / 2);
  });

  it("cannot kill a boss", () => {
    const world = bossWorld(3, 2);
    wake(world);
    boss(world).health = 1;
    intervene(world);
    intervene(world);
    expect(boss(world).health).toBe(1);
    run(world, 2);
    expect(world.bossesBeaten).toBe(0);
  });

  it("counts for a boss still ahead, also when the party has grown", () => {
    const world = bossWorld(3, 4);
    expect(world.bosses).toEqual([]);
    // Still on the stairs: it sleeps.
    for (const hero of world.heroes) if (hero) Object.assign(hero, world.room.up);
    intervene(world);
    run(world, 1);
    expect(boss(world)).toMatchObject({ state: EnemyState.Asleep, power: 75 });
    wake(world);
    expect(boss(world).maxHealth).toBe(Math.round(BOSSES[10]!.health * bossFactor(4) * 0.75));
    expect(boss(world).health).toBe(boss(world).maxHealth);
  });

  it("makes what the boss throws hurt less", () => {
    const power = (times: number): number => {
      const world = bossWorld(3, 4);
      for (let i = 0; i < times; i++) intervene(world);
      wake(world);
      for (let t = 0; t < 600 && world.shots.length === 0; t++) step(world, new Map());
      return world.shots[0]!.power;
    };
    expect(power(2)).toBeCloseTo(power(0) / 2, -0.5);
  });

  it("keeps the thirds of the King's shield", () => {
    const world = bossWorld(FINAL_FLOOR, 3);
    wake(world);
    const king = boss(world);
    // In a window, near the end of its third.
    world.bosses[0]!.hall!.window = 100;
    king.least = Math.round((king.maxHealth * 2) / 3);
    king.health = king.least + 1;
    intervene(world);
    expect(king.least).toBe(Math.round((king.maxHealth * 2) / 3));
    expect(king.health).toBeGreaterThan(king.least);
    expect(world.bosses[0]!.hall!.thirds).toBe(3);
  });

  it("aims at the boss of the place, and at none that is beaten or in a run that is over", () => {
    const world = bossWorld(3, 2);
    world.deepest = 5;
    world.bossesBeaten = 1;
    expect(interventionTarget(world)).toMatchObject({ boss: 2, type: 11, left: 2 });
    world.bossesBeaten = 2;
    expect(interventionTarget(world)).toBeUndefined();
    world.bossesBeaten = 1;
    world.result = RunResult.Wiped;
    expect(intervene(world)).toBeUndefined();
  });
});
