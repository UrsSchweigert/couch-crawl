import { Button } from "@couch-crawl/protocol";
import { describe, expect, it } from "vitest";
import { HERO_SPEED, TICK_RATE } from "../src/constants";
import {
  Action,
  addHero,
  ARENA,
  createWorld,
  damageHero,
  dummyEnemy,
  hashWorld,
  step,
  type HeroInput,
  type World,
} from "../src/index";

const hold = (buttons = 0, stickX = 0): HeroInput => ({
  stickX,
  stickY: 0,
  buttons,
  aimX: 1,
  aimY: 0,
});

function setup() {
  const world = createWorld(1, ARENA, "normal");
  addHero(world, 0);
  const hero = world.heroes[0]!;
  Object.assign(hero, { x: 200, y: 200 });
  const target = (dx: number, dy = 0, health = 1000) => {
    const t = dummyEnemy(world.enemies.length + 1, 200 + dx, 200 + dy, health);
    world.enemies.push(t);
    return t;
  };
  return { world, hero, target };
}

function run(world: World, input: HeroInput, ticks: number): void {
  for (let t = 0; t < ticks; t++) step(world, new Map([[0, input]]));
}

describe("Warrior", () => {
  it("swings every 30 ticks while held, at what is ahead", () => {
    const { world, target } = setup();
    const ahead = target(50);
    const also = target(40, 20);
    const behind = target(-50);
    run(world, hold(Button.Attack), 120);
    expect(ahead.health).toBe(1000 - 48);
    expect(also.health).toBe(1000 - 48);
    expect(behind.health).toBe(1000);
  });

  it("swings once per press, also one that comes early, and not after release", () => {
    const { world, target } = setup();
    const ahead = target(50);
    run(world, hold(Button.Attack), 4);
    run(world, hold(0), 100);
    expect(ahead.health).toBe(1000 - 12);
    run(world, hold(Button.Attack), 1);
    for (let i = 0; i < 3; i++) {
      run(world, hold(0), 1);
      run(world, hold(Button.Attack), 1);
    }
    run(world, hold(0), 200);
    expect(ahead.health).toBe(1000 - 36);
    run(world, hold(Button.Attack), 40);
    run(world, hold(0), 100);
    expect(ahead.health).toBe(1000 - 60);
  });

  it("gains Grit once per swing that hits, up to 100", () => {
    const { world, hero, target } = setup();
    target(50);
    target(50, 10);
    hero.resource = 10;
    run(world, hold(Button.Attack), 1);
    expect(hero.resource).toBe(18);
    hero.resource = 99;
    run(world, hold(Button.Attack), 30);
    expect(hero.resource).toBe(100);
  });

  it("casts each skill once per press, with its cost and cooldown", () => {
    const { world, hero, target } = setup();
    const behind = target(-60);
    run(world, hold(Button.Skill1), 1);
    expect([behind.health, hero.resource, hero.skillCooldown[0]]).toEqual([970, 65, 240]);
    run(world, hold(Button.Skill1), 300);
    expect(behind.health).toBe(970);

    const ahead = target(80);
    run(world, hold(Button.Skill2), 1);
    expect(ahead.health).toBe(990);
    expect(ahead.x).toBe(376);
    expect(hero.skillCooldown[1]).toBe(360);
  });

  it("keeps a push inside the arena", () => {
    const { world, hero, target } = setup();
    hero.x = 900;
    const near = target(0);
    near.x = 940;
    run(world, hold(Button.Skill2), 1);
    expect(near.x).toBe(960 - 12);
  });

  it("remembers a press up to 19 ticks before the cooldown ends", () => {
    for (const [left, fires] of [
      [19, true],
      [20, false],
    ] as const) {
      const { world, hero, target } = setup();
      const t = target(50);
      // One more, because the timers count down before the press is seen.
      hero.skillCooldown[0] = left + 1;
      run(world, hold(Button.Skill1), 1);
      run(world, hold(), 30);
      expect(t.health < 1000).toBe(fires);
    }
  });

  it("dodges 96 in 12 ticks, is safe for 18 and waits 60", () => {
    const { world, hero } = setup();
    run(world, hold(Button.Dodge, 1), 1);
    run(world, hold(), 11);
    expect(hero.x).toBeCloseTo(296);
    run(world, hold(), 6);
    damageHero(hero, 10);
    expect(hero.health).toBe(180);
    run(world, hold(), 1);
    damageHero(hero, 10);
    expect(hero.health).toBe(170);
    const x = hero.x;
    run(world, hold(Button.Dodge, 1), 1);
    expect(hero.x).toBeCloseTo(x + HERO_SPEED / TICK_RATE);
    run(world, hold(), 41);
    run(world, hold(Button.Dodge, 1), 1);
    expect(hero.x).toBeCloseTo(x + HERO_SPEED / TICK_RATE + 8);
  });

  it("wastes neither potion nor Taunt", () => {
    const { world, hero, target } = setup();
    target(250);
    run(world, hold(Button.Potion), 1);
    run(world, hold(Button.Skill3), 30);
    expect([hero.potionCooldown, hero.skillCooldown[2], hero.resource]).toEqual([0, 0, 100]);
    hero.health = 30;
    run(world, hold(Button.Potion), 1);
    expect(hero.health).toBe(70);
  });

  it("does nothing at health 0, and leaves dead targets alone", () => {
    const { world, hero, target } = setup();
    const dead = target(50, 0, 0);
    run(world, hold(Button.Attack), 1);
    expect(dead.health).toBe(0);
    const live = target(50);
    hero.health = 0;
    run(world, hold(Button.Attack | Button.Potion | Button.Dodge, 1), 40);
    expect(hero.x).toBe(200);
    expect([live.health, hero.health, hero.dodgeTicks]).toEqual([1000, 0, 0]);
  });

  it("is deterministic", () => {
    const play = (): number => {
      const { world, target } = setup();
      target(50);
      run(world, hold(Button.Attack | Button.Skill1, 1), 50);
      run(world, hold(Button.Dodge | Button.Skill2), 50);
      return hashWorld(world);
    };
    expect(play()).toBe(play());
  });

  it("does not let a held Swing swallow an early press", () => {
    for (let left = 1; left <= 19; left++) {
      const { world, hero, target } = setup();
      target(50);
      hero.skillCooldown[0] = left + 1;
      run(world, hold(Button.Attack | Button.Skill1), 1);
      run(world, hold(Button.Attack), 40);
      expect(hero.skillCooldown[0], `pressed ${left} ticks early`).toBeGreaterThan(0);
    }
  });

  it("heals nobody and charges Taunt its Grit and cooldown", () => {
    const { world, hero, target } = setup();
    target(150);
    hero.health = 50;
    run(world, hold(Button.Skill3), 1);
    expect([hero.resource, hero.skillCooldown[2], hero.health]).toEqual([70, 600, 50]);
  });

  it("is heard by a Taunt within 140, and no further", () => {
    const { world, target } = setup();
    const [near, far] = [target(138), target(-180)];
    run(world, hold(Button.Skill3), 1);
    expect([near.tauntTicks > 0, far.tauntTicks]).toEqual([true, 0]);
  });

  it("keeps swinging while a Taunt waits for somebody to hear it", () => {
    const { world, hero } = setup();
    run(world, hold(Button.Attack | Button.Skill3), 1);
    expect([hero.action, hero.attackCooldown]).toEqual([Action.Swing, 30]);
  });
});
