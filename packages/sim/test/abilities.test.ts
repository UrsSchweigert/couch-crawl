/** The fourth abilities, the ultimates, the paid dodge and the potions (#167). */
import { Button, HeroClass, type HeroClassValue } from "@couch-crawl/protocol";
import { describe, expect, it } from "vitest";
import {
  ARENA,
  Aid,
  Action,
  BRACE_TICKS,
  BURN_EVERY,
  BURN_TICKS,
  DAWN_HEAL,
  DAWN_MISSING_PERCENT,
  DODGE_COST,
  DODGE_COOLDOWN,
  GUARDIAN_TICKS,
  HERO_SPEED,
  INSPIRE_TICKS,
  Missile,
  POTIONS_AT_START,
  POTIONS_MOST,
  POTION_COOLDOWN,
  POTION_HEAL,
  RAIN_DAMAGE,
  RAIN_EVERY,
  RAIN_TICKS,
  addHero,
  aidOf,
  bringToParty,
  catchUp,
  createWorld,
  damageHero,
  dummyEnemy,
  generateFloor,
  hashWorld,
  maxHealth,
  startCamp,
  step,
  type HeroInput,
  type World,
} from "../src/index";

const { Warrior, Cleric, Ranger } = HeroClass;
const { Skill1, Skill4, Skill5, Dodge, Potion } = Button;
const press = (buttons = 0, more: Partial<HeroInput> = {}): HeroInput => ({
  ...{ stickX: 0, stickY: 0, buttons, aimX: 1, aimY: 0 },
  ...more,
});
/** Heroes 60 apart in a column at x = 200, all that they need at hand. */
function party(...classes: HeroClassValue[]) {
  const world = createWorld(1, ARENA, "normal");
  const heroes = classes.map((c, slot) => {
    addHero(world, slot, c);
    const at = { x: 200, y: 200 + slot * 60, resource: 100, invulnTicks: 0 };
    return Object.assign(world.heroes[slot]!, at);
  });
  return { world, heroes, own: heroes[0]! };
}
function run(world: World, input: HeroInput, ticks = 1): void {
  for (let t = 0; t < ticks; t++) step(world, new Map([[0, input]]));
}
const foe = (world: World, x: number, y: number, health = 1000) => {
  const enemy = dummyEnemy(world.enemies.length + 500, x, y, health);
  world.enemies.push(enemy);
  return enemy;
};
/** What a blow of 20 costs. */
function blow(world: World, slot: number): number {
  const hero = world.heroes[slot]!;
  Object.assign(hero, { health: maxHealth(hero), invulnTicks: 0 });
  const before = hero.health;
  damageHero(hero, 20);
  return before - hero.health;
}

describe("the dodge", () => {
  const right = (buttons: number): HeroInput => press(buttons, { stickX: 1 });

  it.each([Warrior, Cleric, Ranger])("costs class %i some of its resource and protects", (c) => {
    const { world, own } = party(c);
    run(world, right(Dodge));
    expect(own.resource).toBeLessThanOrEqual(100 - DODGE_COST + 1);
    expect(own.dodgeTicks).toBeGreaterThan(0);
    expect(own.invulnTicks).toBeGreaterThan(0);
  });

  it("is a hop without it, which costs nothing and protects from nothing", () => {
    const { world, own } = party(Warrior);
    own.resource = DODGE_COST - 5;
    run(world, right(Dodge));
    expect([own.dodgeTicks, own.invulnTicks]).toEqual([0, 0]);
    expect(own.hopTicks).toBeGreaterThan(0);
    expect(own.resource).toBeGreaterThanOrEqual(DODGE_COST - 5);
    expect(own.dodgeCooldown).toBeGreaterThan(DODGE_COOLDOWN - 3);
  });

  it("takes nobody without the resource further than walking does", () => {
    const way = (buttons: (t: number) => number): number => {
      const { world, own } = party(Warrior);
      for (let t = 0; t < 180; t++) {
        own.resource = 0;
        run(world, right(buttons(t)));
      }
      return own.x - 200;
    };
    const walked = way(() => 0);
    expect(walked).toBeGreaterThan(HERO_SPEED);
    expect(way((t) => (t % 2 ? Dodge : 0))).toBeLessThanOrEqual(walked + 1);
  });
});

describe("a hop", () => {
  const right = press(Dodge, { stickX: 1 });

  it("ends where the hero falls", () => {
    const { world, own } = party(Warrior);
    own.resource = 0;
    run(world, right, 2);
    expect(own.hopTicks).toBeGreaterThan(0);
    own.health = 0;
    const at = own.x;
    run(world, right, 10);
    expect([own.x, own.hopTicks]).toEqual([at, 0]);
  });

  it("does not go on where somebody is brought to the party", () => {
    const { world, heroes } = party(Warrior, Ranger);
    Object.assign(heroes[1]!, { hopTicks: 10, dodgeTicks: 5 });
    expect(bringToParty(world, 1)).toBe(true);
    expect(heroes[1]).toMatchObject({ hopTicks: 0, dodgeTicks: 0 });
  });
});

describe("potions", () => {
  it("are a supply: one each, not two at once, and none when all are gone", () => {
    const { world, own } = party(Warrior);
    expect(own.potions).toBe(POTIONS_AT_START);
    own.health = 20;
    run(world, press(Potion));
    expect(own.potions).toBe(POTIONS_AT_START - 1);
    expect(own.health).toBeGreaterThanOrEqual(20 + POTION_HEAL);
    run(world, press());
    run(world, press(Potion));
    expect(own.potions).toBe(POTIONS_AT_START - 1);
    run(world, press(), POTION_COOLDOWN);
    own.health = 20;
    run(world, press(Potion));
    run(world, press(), POTION_COOLDOWN + 1);
    own.health = 20;
    run(world, press(Potion));
    expect(own.potions).toBe(0);
    expect(own.health).toBeLessThan(20 + POTION_HEAL);
  });

  it("are not used up at full health, and a camp fills them up for everybody", () => {
    const { world, heroes, own } = party(Warrior, Cleric);
    own.health = maxHealth(own);
    run(world, press(Potion));
    expect(own.potions).toBe(POTIONS_AT_START);
    heroes[1]!.potions = 0;
    startCamp(world);
    expect(heroes.map((h) => h.potions)).toEqual([POTIONS_MOST, POTIONS_MOST]);
  });
});

describe("the potions of who was not there", () => {
  /** Beyond the first camp. */
  const deep = (): World => createWorld(1, generateFloor(1, 3));

  it("are those of a camp for a late joiner, but not before there was one", () => {
    const world = deep();
    const late = world.heroes[addHero(world)]!;
    catchUp(world, late);
    expect(late.potions).toBe(POTIONS_MOST);
    const early = createWorld(1, generateFloor(1, 1));
    const hero = early.heroes[addHero(early)]!;
    catchUp(early, hero);
    expect(hero.potions).toBe(POTIONS_AT_START);
  });

  it("are filled up only for a camp that was missed", () => {
    const world = deep();
    const hero = world.heroes[addHero(world)]!;
    catchUp(world, hero);
    hero.potions = 0;
    catchUp(world, hero);
    expect(hero.potions).toBe(0);
    world.deepest++;
    catchUp(world, hero);
    expect(hero.potions).toBe(POTIONS_MOST);
  });
});

describe("the fourth abilities", () => {
  it("Brace: the Warrior alone takes 40% less for a while", () => {
    const { world, heroes, own } = party(Warrior, Warrior);
    expect(blow(world, 0)).toBe(20);
    run(world, press(Skill4));
    expect(own.action).toBe(Action.Brace);
    expect([blow(world, 0), blow(world, 1)]).toEqual([12, 20]);
    expect([aidOf(own), aidOf(heroes[1]!)]).toEqual([Aid.Brace, 0]);
    run(world, press(), BRACE_TICKS);
    expect(blow(world, 0)).toBe(20);
  });

  it("Inspire: everybody near hits harder and takes less, and two do not add up", () => {
    const { world, heroes } = party(Cleric, Warrior, Cleric);
    const swing = (): number => {
      const enemy = foe(world, 240, 260);
      heroes[1]!.attackCooldown = 0;
      step(world, new Map([[1, press(Button.Attack)]]));
      step(world, new Map());
      world.enemies = [];
      return 1000 - enemy.health;
    };
    const [plain, full] = [swing(), blow(world, 1)];
    const both = new Map([0, 2].map((slot) => [slot, press(Skill4)]));
    step(world, both);
    for (let t = 0; t < 60; t++) step(world, new Map());
    expect(heroes.map(aidOf)).toEqual([Aid.Inspire, Aid.Inspire, Aid.Inspire]);
    expect(swing()).toBe(Math.round(plain * 1.25));
    expect(blow(world, 1)).toBe(Math.round(full * 0.85));
    for (let t = 0; t < INSPIRE_TICKS; t++) step(world, new Map());
    expect(blow(world, 1)).toBe(full);
  });

  it("the burning arrow goes on hurting whom it hits, and a second one does not add up", () => {
    const burnt = (arrows: number): number => {
      const { world, own } = party(Ranger);
      const enemy = foe(world, 260, 200);
      for (let i = 0; i < arrows; i++) {
        Object.assign(own, { resource: 100 });
        own.skillCooldown.fill(0);
        run(world, press(Skill4));
        run(world, press(), 30);
      }
      const before = enemy.health;
      expect(enemy.burnTicks).toBeGreaterThan(BURN_TICKS - 40);
      run(world, press(), BURN_TICKS);
      expect(enemy.burnTicks).toBe(0);
      return before - enemy.health;
    };
    expect(burnt(1)).toBe(8 * (BURN_TICKS / BURN_EVERY - 1));
    expect(burnt(2)).toBe(burnt(1));
  });
});

describe("the ultimates", () => {
  it("Guardian: half the damage for everybody near, and fiends turn to the Warrior", () => {
    const { world, heroes, own } = party(Warrior, Ranger, Ranger);
    heroes[2]!.x += 300;
    const enemy = foe(world, 280, 200);
    run(world, press(Skill5));
    expect(own.action).toBe(Action.Guardian);
    expect(enemy.taunter).toBe(0);
    expect(enemy.tauntTicks).toBeGreaterThan(0);
    expect([blow(world, 0), blow(world, 1), blow(world, 2)]).toEqual([10, 10, 20]);
    run(world, press(), GUARDIAN_TICKS);
    expect(blow(world, 1)).toBe(20);
  });

  it("New Dawn: raises every fallen friend at half health and heals the others", () => {
    const { world, heroes, own } = party(Cleric, Warrior, Ranger, Warrior);
    heroes[1]!.health = heroes[2]!.health = 0;
    heroes[3]!.health = 50;
    run(world, press(Skill5));
    expect(own.action).toBe(Action.NewDawn);
    expect(heroes[1]!.health).toBe(maxHealth(heroes[1]!) / 2);
    expect(heroes[2]!.health).toBe(maxHealth(heroes[2]!) / 2);
    expect(heroes[3]!.health).toBe(50 + DAWN_HEAL);
  });

  it("New Dawn waits until somebody misses a quarter of their health", () => {
    const { world, heroes, own } = party(Cleric, Warrior);
    const friend = heroes[1]!;
    const quarter = Math.ceil((maxHealth(friend) * DAWN_MISSING_PERCENT) / 100);
    for (const missing of [1, quarter - 1]) {
      friend.health = maxHealth(friend) - missing;
      run(world, press(Skill5));
      run(world, press());
      expect(own.skillCooldown[4], `${missing} missing`).toBe(0);
    }
    Object.assign(own, { queuedSkill: 0 });
    friend.health = maxHealth(friend) - quarter;
    run(world, press(Skill5));
    expect(own.skillCooldown[4]).toBeGreaterThan(0);
  });

  it("and the fourth abilities do nothing any more for who has fallen and got up", () => {
    const { world, heroes } = party(Cleric, Warrior);
    const fallen = heroes[1]!;
    Object.assign(fallen, { braceTicks: 300, inspireTicks: 300, guardianTicks: 300, health: 0 });
    run(world, press(Skill5));
    expect(fallen.health).toBeGreaterThan(0);
    expect(aidOf(fallen)).toBe(0);
    expect(blow(world, 1)).toBe(20);
  });

  it("the rain of arrows falls where most fiends stand, about 120 on each", () => {
    const { world } = party(Ranger);
    const lone = foe(world, 260, 200);
    const crowd = [foe(world, 420, 200), foe(world, 440, 220), foe(world, 440, 180)];
    run(world, press(Skill5));
    expect(world.zones.map((z) => z.kind)).toEqual([Missile.Rain]);
    run(world, press(), RAIN_TICKS + 5);
    for (const each of crowd) {
      expect(1000 - each.health).toBe((RAIN_TICKS / RAIN_EVERY) * RAIN_DAMAGE);
    }
    expect(lone.health).toBe(1000);
  });

  it.each([Warrior, Cleric, Ranger])("of class %i is not used up where it does nothing", (c) => {
    const { world, own } = party(c);
    own.health = maxHealth(own);
    run(world, press(Skill5));
    expect(own.skillCooldown[4]).toBe(0);
  });

  it("comes once in 90 seconds and costs nothing", () => {
    const { world, own } = party(Ranger);
    foe(world, 300, 200);
    own.resource = 0;
    run(world, press(Skill5));
    expect(own.skillCooldown[4]).toBeGreaterThan(89 * 60);
  });

  it.each([Skill4, Skill5])("and button %i end Stealth like any other strike", (button) => {
    const { world, own } = party(Ranger);
    foe(world, 300, 200);
    own.stealthTicks = 600;
    run(world, press(button));
    expect(own.stealthTicks).toBe(0);
  });
});

it("everything new is the same for the same seed", () => {
  const play = (): number => {
    const world = createWorld(4, generateFloor(4, 2));
    for (const c of [Warrior, Cleric, Ranger]) addHero(world, undefined, c);
    foe(world, world.heroes[0]!.x + 40, world.heroes[0]!.y);
    for (let t = 0; t < 900; t++) {
      const buttons = [Skill4, Skill5, Skill1, Dodge, Potion][Math.floor(t / 20) % 5]!;
      const input = press(t % 20 < 10 ? buttons : 0, { stickX: t % 40 < 20 ? 1 : -1 });
      step(world, new Map([0, 1, 2].map((slot) => [slot, input])));
    }
    return hashWorld(world);
  };
  expect(play()).toBe(play());
});
