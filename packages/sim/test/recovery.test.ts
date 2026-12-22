import { Button, HeroClass, type HeroClassValue } from "@couch-crawl/protocol";
import { describe, expect, it } from "vitest";
import {
  ARENA,
  AUTO_POTION_PERCENT,
  CLASSES,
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
  it.each([Warrior, Cleric, Ranger])("of class %i at rest and in a fight", (heroClass) => {
    const { restTicks, fightTicks, maxHealth } = CLASSES[heroClass];
    // Well above the potion, and for less than it takes to be whole again.
    const health = Math.ceil(maxHealth * 0.5);
    const { world, hero } = setup(health, heroClass, "normal");
    run(world, 120);
    expect(hero.health).toBe(health + 120 / restTicks);
    const enemy = dummyEnemy(1, hero.x + REST_RANGE, hero.y);
    world.enemies.push(enemy);
    hero.health = health;
    run(world, 120);
    expect(hero.health).toBe(health + (fightTicks ? 120 / fightTicks : 0));
    enemy.health = 0;
    run(world, 3600 * 3);
    expect(hero.health).toBe(maxHealth);
  });

  it("is slow for the Warrior, quick for the Cleric, and in between for the Ranger", () => {
    const rest = (c: HeroClassValue): number => CLASSES[c].restTicks;
    const most = (c: HeroClassValue): number => CLASSES[c].maxHealth;
    expect(rest(Cleric)).toBeLessThan(rest(Ranger));
    expect(rest(Ranger)).toBeLessThan(rest(Warrior));
    expect(most(Cleric)).toBeLessThan(most(Ranger));
    expect(most(Ranger)).toBeLessThan(most(Warrior));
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
