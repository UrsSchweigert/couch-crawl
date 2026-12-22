import { Button } from "@couch-crawl/protocol";
import { describe, expect, it } from "vitest";
import {
  ARENA,
  AUTO_POTION_AT,
  POTION_COOLDOWN,
  REST_RANGE,
  addEnemy,
  addHero,
  createWorld,
  dummyEnemy,
  step,
  type DifficultyValue,
  type HeroInput,
  type World,
} from "../src/index";

function setup(health: number, difficulty?: DifficultyValue) {
  const world = createWorld(5, ARENA, difficulty);
  const hero = world.heroes[addHero(world)]!;
  Object.assign(hero, { x: 100, y: 270, health });
  return { world, hero };
}

function run(world: World, ticks: number, buttons = 0): void {
  const input: HeroInput = { stickX: 0, stickY: 0, buttons };
  for (let i = 0; i < ticks; i++) step(world, new Map([[0, input]]));
}

describe("relaxed difficulty", () => {
  it("is the default", () => {
    expect(createWorld(1).difficulty).toBe("relaxed");
  });

  it.each([
    ["relaxed", 97],
    ["normal", 94],
  ] as const)("a Mudling swipe on %s leaves %i health", (difficulty, left) => {
    const { world, hero } = setup(100, difficulty);
    addEnemy(world, 1, hero.x + 28, hero.y);
    run(world, 110);
    expect(hero.health).toBe(left);
  });

  it("gives 5 health a second out of combat, up to full", () => {
    const { world, hero } = setup(50);
    run(world, 60);
    expect(hero.health).toBe(55);
    run(world, 900);
    expect(hero.health).toBe(100);
  });

  it("gives nothing with a living enemy within range, and again once it is dead", () => {
    const { world, hero } = setup(50);
    const enemy = dummyEnemy(1, hero.x + REST_RANGE, hero.y);
    world.enemies.push(enemy);
    run(world, 120);
    expect(hero.health).toBe(50);
    enemy.health = 0;
    run(world, 60);
    expect(hero.health).toBe(55);
  });

  it("drinks the potion at the threshold, once per cooldown", () => {
    const { world, hero } = setup(AUTO_POTION_AT + 1);
    world.enemies.push(dummyEnemy(1, hero.x + 200, hero.y));
    run(world, 1);
    expect(hero.health).toBe(AUTO_POTION_AT + 1);
    hero.health = AUTO_POTION_AT;
    run(world, 1);
    expect([hero.health, hero.potionCooldown]).toEqual([75, POTION_COOLDOWN]);
    hero.health = 10;
    run(world, 1);
    expect(hero.health).toBe(10);
  });

  it("neither heals nor revives a downed hero", () => {
    const { world, hero } = setup(0);
    run(world, 600, Button.Potion);
    expect([hero.health, hero.potionCooldown]).toEqual([0, 0]);
  });

  it("does none of it on normal", () => {
    const { world, hero } = setup(AUTO_POTION_AT, "normal");
    run(world, 600);
    expect([hero.health, hero.potionCooldown]).toEqual([AUTO_POTION_AT, 0]);
  });
});
