import { Button, HeroClass, type HeroClassValue } from "@couch-crawl/protocol";
import { describe, expect, it } from "vitest";
import {
  ARENA,
  AUTO_POTION_PERCENT,
  CLASSES,
  MEND_HEAL,
  POTION_COOLDOWN,
  POTION_HEAL,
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

const { Warrior, Cleric, Ranger } = HeroClass;

function setup(health: number, heroClass: HeroClassValue = Warrior, difficulty?: DifficultyValue) {
  const world = createWorld(5, ARENA, difficulty);
  const hero = world.heroes[addHero(world, 0, heroClass)]!;
  Object.assign(hero, { x: 100, y: 270, health });
  return { world, hero };
}

function run(world: World, ticks: number, buttons = 0): void {
  const input: HeroInput = { stickX: 0, stickY: 0, buttons };
  for (let i = 0; i < ticks; i++) step(world, new Map([[0, input]]));
}

describe("recovery by class", () => {
  it.each(["relaxed", "normal"] as const)(
    "comes back to the Cleric by itself: %s",
    (difficulty) => {
      const { restTicks, fightTicks, maxHealth } = CLASSES[Cleric];
      // Well above the potion, and for less than it takes to be whole again.
      const health = Math.ceil(maxHealth * 0.5);
      const { world, hero } = setup(health, Cleric, difficulty);
      run(world, 120);
      expect(hero.health).toBe(health + 120 / restTicks);
      const enemy = dummyEnemy(1, hero.x + REST_RANGE, hero.y);
      world.enemies.push(enemy);
      hero.health = health;
      run(world, 120);
      expect(hero.health).toBe(health + 120 / fightTicks);
      enemy.health = 0;
      run(world, 3600);
      expect(hero.health).toBe(maxHealth);
    },
  );

  it.each([
    [Warrior, "relaxed"],
    [Warrior, "normal"],
    [Ranger, "relaxed"],
    [Ranger, "normal"],
  ] as const)("gives class %i nothing, at rest or in a fight: %s", (heroClass, difficulty) => {
    const { maxHealth } = CLASSES[heroClass];
    // Just above where the potion drinks itself on relaxed.
    const health = Math.floor((maxHealth * AUTO_POTION_PERCENT) / 100) + 1;
    const { world, hero } = setup(health, heroClass, difficulty);
    run(world, 3600 * 3);
    expect(hero.health).toBe(health);
    world.enemies.push(dummyEnemy(1, hero.x + REST_RANGE, hero.y));
    run(world, 3600);
    expect(hero.health).toBe(health);
  });

  it("leaves the Warrior and the Ranger the potion and the Cleric's Mend", () => {
    for (const heroClass of [Warrior, Ranger]) {
      const { world, hero } = setup(50, heroClass, "normal");
      run(world, 1, Button.Potion);
      expect(hero.health).toBe(50 + POTION_HEAL);
      const healer = world.heroes[addHero(world, 1, Cleric)]!;
      Object.assign(healer, { x: hero.x + 40, y: hero.y });
      hero.health = 50;
      step(world, new Map([[1, { stickX: 0, stickY: 0, buttons: Button.Skill1 }]]));
      expect(hero.health).toBe(50 + MEND_HEAL);
    }
  });
});

describe("relaxed difficulty", () => {
  it("is the default", () => {
    expect(createWorld(1).difficulty).toBe("relaxed");
  });

  it.each(["relaxed", "normal"] as const)(
    "takes three quarters of the damage: %s",
    (difficulty) => {
      const { world, hero } = setup(180, Warrior, difficulty);
      addEnemy(world, 1, hero.x + 28, hero.y);
      run(world, 110);
      expect(hero.health).toBe(difficulty === "relaxed" ? 173 : 171);
    },
  );

  it("drinks the potion at a share of the class's health, once per cooldown", () => {
    const at = (180 * AUTO_POTION_PERCENT) / 100;
    const { world, hero } = setup(at + 1);
    world.enemies.push(dummyEnemy(1, hero.x + 200, hero.y));
    run(world, 1);
    expect(hero.health).toBe(at + 1);
    hero.health = at;
    run(world, 1);
    expect([hero.health, hero.potionCooldown]).toEqual([at + 40, POTION_COOLDOWN]);
    hero.health = 10;
    run(world, 1);
    expect(hero.health).toBe(10);
  });

  it("neither heals nor revives a downed hero", () => {
    const { world, hero } = setup(0);
    run(world, 600, Button.Potion);
    expect([hero.health, hero.potionCooldown]).toEqual([0, 0]);
  });

  it("alone has the potion that drinks itself", () => {
    const { world, hero } = setup(20, Warrior, "normal");
    run(world, 59);
    expect(hero.potionCooldown).toBe(0);
  });
});
