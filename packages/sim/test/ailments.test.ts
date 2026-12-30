import { describe, expect, it } from "vitest";
import { Button, HeroClass } from "@couch-crawl/protocol";
import {
  AILMENT_PAUSE_TICKS,
  AILMENT_TICKS,
  ALL_HAZARDS,
  ARENA,
  Ailment,
  BELL_RADIUS,
  BELL_STILL_TICKS,
  BELL_TICKS,
  BOSSES,
  EnemyState,
  HELP_RANGE,
  HELP_TICKS,
  Hazard,
  HeroWays,
  Marked,
  POISON_PERCENT,
  TURNED_TICKS,
  TURN_NOTICE_TICKS,
  counter,
  Missile,
  SHAKE_EVERY,
  SHAKE_RADIUS,
  SHAKE_TICKS,
  SWING,
  TICK_RATE,
  addEnemy,
  addHero,
  bellNeeds,
  bellPercent,
  carries,
  createWorld,
  dummyEnemy,
  fuseOf,
  hashWorld,
  inflict,
  maxHealth,
  resumeRun,
  saveRun,
  standIn,
  step,
  warningTicks,
  type DifficultyValue,
  type Enemy,
  type FiendType,
  type Hero,
  type HeroInput,
  type World,
} from "../src/index";
import { drinkPotion } from "../src/abilities";
import { stepAilments } from "../src/ailments";
import { startIntro } from "../src/intro";
import { resetRoom } from "../src/world";
import { bossWorld } from "./bossBots";

const { Burrs, Snuffed, Poisoned, Confused, None } = Ailment;
const still: HeroInput = { stickX: 0, stickY: 0, buttons: 0, aimX: 1, aimY: 0 };

function setup(
  places: readonly [number, number][] = [[300, 270]],
  level = 5,
  difficulty: DifficultyValue = "normal",
) {
  const world = createWorld(5, { ...ARENA, level }, difficulty);
  const heroes = places.map(([x, y], slot) => {
    addHero(world, slot);
    return Object.assign(world.heroes[slot]!, { x, y });
  });
  return { world, heroes, hero: heroes[0]! };
}
function run(world: World, ticks: number, inputs: Record<number, HeroInput> = {}): void {
  for (let t = 0; t < ticks; t++) {
    step(world, new Map(world.heroes.map((_, slot) => [slot, inputs[slot] ?? still])));
  }
}
const elite = (world: World, type: FiendType, x: number, y: number): Enemy =>
  Object.assign(addEnemy(world, type, x, y, 100, true)!, { state: EnemyState.Walk, stateTicks: 0 });

describe("burrs", () => {
  it("take three percent a second for eight seconds and then go by themselves", () => {
    const { world, hero } = setup();
    const full = hero.health;
    inflict(hero, Burrs);
    run(world, TICK_RATE);
    expect(full - hero.health).toBe(Math.floor(full * 0.03));
    run(world, AILMENT_TICKS[Burrs]! - TICK_RATE - 1);
    expect(hero.ailment).toBe(Burrs);
    run(world, 1);
    expect(hero.ailment).toBe(None);
    expect(full - hero.health).toBe(Math.floor(full * 0.24));
    expect(hero.stats.damageTaken).toBe(full - hero.health);
  });

  it("take three quarters of that on relaxed", () => {
    const { world, hero } = setup(undefined, 5, "relaxed");
    const full = hero.health;
    inflict(hero, Burrs);
    run(world, AILMENT_TICKS[Burrs]!);
    expect(full - hero.health).toBe(Math.floor(full * 0.18));
  });

  it("never take the last point", () => {
    const { world, hero } = setup();
    hero.health = 4;
    inflict(hero, Burrs);
    run(world, AILMENT_TICKS[Burrs]!);
    expect(hero.health).toBe(1);
  });

  it("stop a Cleric's own recovery", () => {
    const lost = (ailment: typeof Burrs | typeof None): number => {
      const { world, hero } = setup();
      Object.assign(hero, { heroClass: HeroClass.Cleric, health: 50 });
      if (ailment) inflict(hero, ailment);
      // Between two bites.
      run(world, TICK_RATE - 1);
      return hero.health;
    };
    expect(lost(None)).toBeGreaterThan(50);
    expect(lost(Burrs)).toBe(50);
  });
});

describe("a lamp blown out", () => {
  it("takes three tenths off the damage and nothing off the healing", () => {
    const blow = (ailing: boolean): number => {
      const { world, hero } = setup();
      const dummy = dummyEnemy(1, hero.x + 30, hero.y, 1000);
      world.enemies.push(dummy);
      if (ailing) inflict(hero, Snuffed);
      run(world, 1, { 0: { ...still, buttons: Button.Attack } });
      return 1000 - dummy.health;
    };
    expect(blow(false)).toBe(SWING.damage);
    expect(blow(true)).toBe(Math.round(SWING.damage * 0.7));

    const mended = (ailing: boolean): number => {
      const { world, hero } = setup([[300, 270]]);
      Object.assign(hero, { heroClass: HeroClass.Cleric, health: 20 });
      if (ailing) inflict(hero, Snuffed);
      run(world, 1, { 0: { ...still, buttons: Button.Skill1 } });
      return hero.health;
    };
    expect(mended(true)).toBe(mended(false));
  });

  it("dims arrows as well, and lasts ten seconds", () => {
    const { world, hero } = setup();
    hero.heroClass = HeroClass.Ranger;
    inflict(hero, Snuffed);
    run(world, 1, { 0: { ...still, buttons: Button.Attack } });
    const dimmed = world.bolts[0]!.damage;
    run(world, AILMENT_TICKS[Snuffed]! - 1);
    expect(hero.ailment).toBe(None);
    world.bolts = [];
    run(world, 1, { 0: { ...still, buttons: Button.Attack } });
    expect(dimmed).toBe(Math.round(world.bolts[0]!.damage * 0.7));
  });
});

describe("getting rid of it", () => {
  it("takes a friend a second and a half beside you, and is lost slowly", () => {
    const { world, heroes } = setup([
      [300, 270],
      [300 + HELP_RANGE, 270],
    ]);
    const [ill, friend] = heroes as [Hero, Hero];
    inflict(ill, Snuffed);
    run(world, HELP_TICKS / 2);
    expect([ill.helped, ill.helpTicks]).toEqual([true, HELP_TICKS / 2]);
    friend.x += 20;
    run(world, 10);
    expect([ill.helped, ill.helpTicks]).toEqual([false, HELP_TICKS / 2 - 10]);
    friend.x -= 20;
    run(world, HELP_TICKS / 2 + 9);
    expect(ill.ailment).toBe(Snuffed);
    run(world, 1);
    expect(ill.ailment).toBe(None);
  });

  it("does not work between two who both have one, nor with one who is down", () => {
    const { world, heroes } = setup([
      [300, 270],
      [320, 270],
    ]);
    const [a, b] = heroes as [Hero, Hero];
    inflict(a, Snuffed);
    inflict(b, Burrs);
    run(world, HELP_TICKS * 2);
    expect([a.ailment, b.ailment, a.helped]).toEqual([Snuffed, Burrs, false]);
    b.health = 0;
    run(world, HELP_TICKS);
    // Whoever falls is rid of theirs.
    expect([a.ailment, b.ailment]).toEqual([Snuffed, None]);
  });

  it("works with a healing circle as with a friend, and with a Mend at once", () => {
    const { world, hero } = setup();
    inflict(hero, Snuffed);
    const { x, y } = hero;
    const zone = { x, y, ticks: 400, total: 400, radius: 60, might: 100, owner: 0 };
    world.zones.push({ id: 7, kind: Missile.Circle, ...zone });
    run(world, HELP_TICKS);
    expect(hero.ailment).toBe(None);

    const party = setup([
      [300, 270],
      [400, 270],
      [420, 270],
    ]);
    const [healer, ill, hurt] = party.heroes as [Hero, Hero, Hero];
    healer.heroClass = HeroClass.Cleric;
    healer.health = 80;
    inflict(ill, Snuffed);
    // With nobody hurt, or when pointed at, although at full health.
    hurt.health = 50;
    run(party.world, 1, { 0: { ...still, buttons: Button.Skill1, target: 1 } });
    expect([ill.ailment, hurt.health]).toEqual([None, 50]);
  });

  it("takes a potion, which then also goes down at full health", () => {
    const { world, hero } = setup();
    const drink = { 0: { ...still, buttons: Button.Potion } };
    run(world, 1, drink);
    expect(hero.potionCooldown).toBe(0);
    run(world, 1);
    inflict(hero, Burrs);
    run(world, 1, drink);
    expect(hero.ailment).toBe(None);
    expect(hero.potionCooldown).toBeGreaterThan(0);
  });

  it("leaves three seconds in which no other one sticks", () => {
    const { world, hero } = setup();
    inflict(hero, Burrs);
    inflict(hero, Snuffed);
    expect(hero.ailment).toBe(Burrs);
    run(world, AILMENT_TICKS[Burrs]!);
    run(world, AILMENT_PAUSE_TICKS - 1);
    inflict(hero, Snuffed);
    expect(hero.ailment).toBe(None);
    run(world, 1);
    inflict(hero, Snuffed);
    expect(hero.ailment).toBe(Snuffed);
  });

  it("comes with a new floor", () => {
    const { world, hero } = setup();
    inflict(hero, Burrs);
    resetRoom(world);
    expect([hero.ailment, hero.ailmentTicks]).toEqual([None, 0]);
  });

  it("does not stop anybody from walking", () => {
    for (const ailment of [Burrs, Snuffed]) {
      const { world, hero } = setup();
      inflict(hero, ailment);
      run(world, TICK_RATE, { 0: { ...still, stickX: 1 } });
      expect(hero.x).toBeCloseTo(300 + 82, 0);
    }
  });
});

describe("poison", () => {
  it("drains faster than burrs for six seconds, less on relaxed, and never the last point", () => {
    const lost = (difficulty: DifficultyValue, health?: number): number => {
      const { world, hero } = setup(undefined, 5, difficulty);
      const from = (hero.health = health ?? hero.health);
      inflict(hero, Poisoned);
      run(world, 6 * TICK_RATE - 1);
      expect(hero.ailment).toBe(Poisoned);
      run(world, 1);
      expect(hero.ailment).toBe(None);
      expect(hero.stats.damageTaken).toBe(from - hero.health);
      return from - hero.health;
    };
    const full = setup().hero.health;
    expect(POISON_PERCENT).toBeGreaterThan(3);
    expect(lost("normal")).toBe(Math.floor(full * 0.3));
    expect(lost("relaxed")).toBe(Math.floor(full * 0.225));
    expect(lost("normal", 5)).toBe(4);
  });

  it("goes with a potion, a Mend or a Healing Circle, and not by a friend standing there", () => {
    const { world, heroes } = setup([
      [300, 270],
      [320, 270],
    ]);
    const [ill, cleric] = heroes as [Hero, Hero];
    inflict(ill, Poisoned);
    run(world, HELP_TICKS * 2);
    expect([ill.ailment, ill.helped]).toEqual([Poisoned, false]);
    run(world, 1, { 0: { ...still, buttons: Button.Potion } });
    expect(ill.ailment).toBe(None);

    ill.ailmentPause = 0;
    inflict(ill, Poisoned);
    cleric.heroClass = HeroClass.Cleric;
    run(world, 1, { 1: { ...still, buttons: Button.Skill1, target: 0 } });
    expect(ill.ailment).toBe(None);

    ill.ailmentPause = 0;
    inflict(ill, Poisoned);
    const zone = { ticks: 400, total: 400, radius: 60, might: 100, owner: 0 };
    world.zones.push({ id: 7, kind: Missile.Circle, x: ill.x, y: ill.y, ...zone });
    run(world, HELP_TICKS);
    expect(ill.ailment).toBe(None);
  });
});

describe("confusion", () => {
  const right = { 0: { ...still, stickX: 1 } };

  it("walks the opposite way for four seconds, after a moment in which nothing changes", () => {
    const { world, hero } = setup();
    inflict(hero, Confused);
    run(world, TURN_NOTICE_TICKS, right);
    const { x } = hero;
    expect(x).toBeGreaterThan(300);
    run(world, 1, right);
    expect(hero.x).toBeLessThan(x);
    expect(hero.facingX).toBe(-1);
    run(world, TURNED_TICKS - 1, { 0: { ...still, stickX: 0.4 } });
    expect(hero.ailment).toBe(None);
    const back = hero.x;
    run(world, 1, right);
    expect(hero.x).toBeGreaterThan(back);
  });

  it("dodges that way too", () => {
    const { world, hero } = setup();
    inflict(hero, Confused);
    run(world, TURN_NOTICE_TICKS);
    run(world, 5, { 0: { ...still, stickX: 1, buttons: Button.Dodge } });
    expect(hero.x).toBeLessThan(290);
    expect(counter(hero, { stickX: 1, stickY: -1 })).toEqual({ stickX: -1, stickY: 1 });
  });

  it("ends a moment after a friend has stood by, and with no potion or Mend", () => {
    const { world, heroes } = setup([
      [300, 270],
      [320, 270],
    ]);
    const [ill, friend] = heroes as [Hero, Hero];
    friend.heroClass = HeroClass.Cleric;
    inflict(ill, Confused);
    run(world, 10);
    drinkPotion(world, ill);
    expect([ill.ailment, ill.potionCooldown]).toEqual([Confused, 0]);
    run(world, 1, { 1: { ...still, buttons: Button.Skill1, target: 0 } });
    expect(ill.ailment).toBe(Confused);
    run(world, HELP_TICKS - 11);
    // It is known before it happens.
    expect([ill.ailment, ill.ailmentTicks]).toEqual([Confused, TURN_NOTICE_TICKS]);
    run(world, TURN_NOTICE_TICKS);
    expect([ill.ailment, ill.ailmentPause]).toEqual([None, AILMENT_PAUSE_TICKS]);
  });

  it("does not come again for 75 seconds, whatever ended it, while the others do", () => {
    const ends: Record<string, (world: World, hero: Hero) => void> = {
      time: (world) => run(world, AILMENT_TICKS[Confused]!),
      fall: (world, hero) => {
        hero.health = 0;
        run(world, 1);
        hero.health = 50;
      },
      stairs: (world) => resetRoom(world),
    };
    for (const by of Object.keys(ends)) {
      const { world, hero } = setup();
      inflict(hero, Confused);
      run(world, 1);
      ends[by]!(world, hero);
      expect([by, hero.ailment]).toEqual([by, None]);
      const { confusePause } = hero;
      expect(confusePause).toBeGreaterThan(75 * TICK_RATE - 2);
      // The world without anybody else: nothing but time.
      run(world, confusePause - 1);
      inflict(hero, Confused);
      expect(hero.ailment).toBe(None);
      inflict(hero, Burrs);
      expect(hero.ailment).toBe(Burrs);
      Object.assign(hero, { ailment: None });
      run(world, 1);
      inflict(hero, Confused);
      expect(hero.ailment).toBe(Confused);
    }
  });

  it("has its wait in the hash", () => {
    const { world, hero } = setup();
    const before = hashWorld(world);
    hero.confusePause = 1;
    expect(hashWorld(world)).not.toBe(before);
  });

  it("is over as a boss wakes: at once with its introduction, else with notice", () => {
    const world = bossWorld(9, 2);
    run(world, 1);
    const boss = world.enemies.find((e) => e.id === world.bosses[0]!.id)!;
    const [hero] = world.heroes as [Hero];
    boss.state = EnemyState.Asleep;
    Object.assign(hero, { ailment: None, ailmentPause: 0 });
    inflict(hero, Confused);
    stepAilments(world);
    expect(hero.ailment).toBe(Confused);
    hero.ailmentTicks = TURNED_TICKS;
    boss.state = EnemyState.Walk;
    stepAilments(world);
    expect([hero.ailment, hero.ailmentTicks]).toEqual([Confused, TURN_NOTICE_TICKS]);
    for (let t = 0; t < TURN_NOTICE_TICKS; t++) stepAilments(world);
    expect(hero.ailment).toBe(None);

    // One that is announced but has not begun yet comes, and goes as soon.
    Object.assign(hero, { ailment: None, ailmentPause: 0, confusePause: 0 });
    inflict(hero, Confused);
    for (let t = 0; t < TURN_NOTICE_TICKS; t++) stepAilments(world);
    expect(hero.ailmentTicks).toBe(TURN_NOTICE_TICKS);

    Object.assign(hero, { ailmentTicks: 200 });
    Object.assign(world, { intros: 15, introsSeen: 0 });
    startIntro(world, 3);
    expect(hero.ailment).toBe(None);
  });

  it("does not stick from a throw that lands after a boss has woken", () => {
    const world = bossWorld(9, 2);
    run(world, 1);
    const boss = world.enemies.find((e) => e.id === world.bosses[0]!.id)!;
    const [hero] = world.heroes as [Hero];
    Object.assign(hero, { ailment: None, ailmentPause: 0, health: 100 });
    boss.state = EnemyState.Recover;
    const shot = { id: 900, x: hero.x, y: hero.y, targetSlot: 0, power: 100, damage: 5 };
    world.shots = [{ ...shot, fuse: 1, ailment: Confused }];
    run(world, 1);
    expect(hero.health).toBeLessThan(100);
    expect(hero.ailment).toBe(None);
  });
});

describe("what fiends throw", () => {
  /** What each of the first throws leaves on whoever it hits. */
  function throws(type: FiendType, level: number, hazards = ALL_HAZARDS, leader = false): number[] {
    const { world } = setup([[300, 270]], level);
    world.hazards = hazards;
    const fiend = addEnemy(world, type, 500, 270, 100, leader)!;
    Object.assign(fiend, { state: EnemyState.Walk, stateTicks: 0 });
    const found = new Map<number, number>();
    for (let t = 0; t < 4000 && found.size < 6; t++) {
      Object.assign(world.heroes[0]!, { health: 100, x: 300, y: 270 }, { ailment: None });
      run(world, 1);
      // The second circle of a Rime Spitter carries the same.
      for (const s of world.shots) if (s.targetSlot === 0) found.set(s.id, s.ailment ?? None);
    }
    return [...found.values()].slice(0, 6);
  }

  it("poisons with the second one of a Bogbelly and then every third", () => {
    expect(throws(5, 4)).toEqual([0, Poisoned, 0, 0, Poisoned, 0]);
    expect(throws(5, 4, ALL_HAZARDS & ~Hazard.Poison)).toEqual([0, 0, 0, 0, 0, 0]);
    expect(throws(2, 3)).toEqual([0, 0, 0, 0, 0, 0]);
  });

  it("confuses with few of a Rime Spitter, both circles alike", () => {
    const found = throws(8, 7);
    expect(found).toEqual([0, 0, 0, 0, Confused, Confused]);
    expect(throws(8, 7, ALL_HAZARDS & ~Hazard.Confuse)).toEqual([0, 0, 0, 0, 0, 0]);
  });

  it("is the dead lamp for an elite where it has one", () => {
    expect(new Set(throws(8, 7, ALL_HAZARDS, true))).toEqual(new Set([Snuffed]));
    expect(throws(5, 4, ALL_HAZARDS, true)[1]).toBe(Poisoned);
  });
});

describe("elites", () => {
  it("carry burrs from floor 2 and dead lamps from floor 5, small ones and those that throw", () => {
    const on = (level: number): number[] => [1, 2, 3, 4, 5, 6].map((t) => carries(t, true, level));
    expect(on(1)).toEqual([0, 0, 0, 0, 0, 0]);
    expect(on(2)).toEqual([Burrs, 0, 0, Burrs, 0, 0]);
    expect(on(5)).toEqual([Burrs, Snuffed, 0, Burrs, Snuffed, 0]);
    expect(carries(1, false, 5)).toBe(None);
    expect(carries(10, true, 5)).toBe(None);
  });

  /** Ticks until the elite shakes itself. */
  function untilShake(world: World, most = 1200): number {
    for (let t = 1; t <= most; t++) {
      for (const hero of world.heroes) if (hero) hero.health = 100;
      run(world, 1);
      if (world.shots.length > 0) return t;
    }
    return Infinity;
  }

  it("shake burrs off with every third attack, in a ring that hurts nobody", () => {
    const { world, hero } = setup([[300, 270]], 2);
    const mud = elite(world, 1, 330, 270);
    const cooldown = 96;
    expect(untilShake(world)).toBe(1 + (SHAKE_EVERY - 1) * cooldown);
    expect(world.shots[0]).toMatchObject({ radius: SHAKE_RADIUS, fuse: SHAKE_TICKS, damage: 0 });
    expect(warningTicks(Marked.Burrs, SHAKE_RADIUS)).toBe(SHAKE_TICKS);
    expect(warningTicks(Marked.Bell, BELL_RADIUS)).toBe(BELL_TICKS);
    expect(warningTicks(Marked.Smoke, 40)).toBe(fuseOf(40));
    expect(mud.state).toBe(EnemyState.Cast);
    const { health } = hero;
    run(world, SHAKE_TICKS - 1);
    expect(hero.ailment).toBe(None);
    run(world, 1);
    expect([hero.ailment, hero.health]).toEqual([Burrs, health]);
    expect(mud.state).toBe(EnemyState.Recover);
  });

  it("miss whoever walks out of the ring or dodges, and are stopped by a shove", () => {
    const walked = setup([[300, 270]], 2);
    elite(walked.world, 1, 330, 270);
    untilShake(walked.world);
    run(walked.world, SHAKE_TICKS, { 0: { ...still, stickX: -1 } });
    expect(walked.hero.ailment).toBe(None);

    const dodged = setup([[300, 270]], 2);
    elite(dodged.world, 1, 330, 270);
    untilShake(dodged.world);
    run(dodged.world, SHAKE_TICKS - 1);
    dodged.hero.invulnTicks = 5;
    run(dodged.world, 1);
    expect(dodged.hero.ailment).toBe(None);

    const shoved = setup([[300, 270]], 2);
    const mud = elite(shoved.world, 1, 330, 270);
    untilShake(shoved.world);
    run(shoved.world, 2, { 0: { ...still, buttons: Button.Skill2 } });
    expect(mud.state).toBe(EnemyState.Recover);
    expect(shoved.world.shots).toEqual([]);
  });

  it("do not shake on floor 1, nor with the effect switched off", () => {
    const first = setup([[300, 270]], 1);
    elite(first.world, 1, 330, 270);
    expect(untilShake(first.world)).toBe(Infinity);
    const off = setup([[300, 270]], 2);
    off.world.hazards = ALL_HAZARDS & ~Hazard.Burrs;
    elite(off.world, 1, 330, 270);
    expect(untilShake(off.world)).toBe(Infinity);
  });

  it("blow out lamps with what they throw", () => {
    const { world, hero } = setup([[300, 270]], 5);
    elite(world, 5, 500, 270);
    run(world, 1);
    expect(world.shots[0]).toMatchObject({ ailment: Snuffed });
    const { health } = hero;
    run(world, 60);
    expect(hero.ailment).toBe(Snuffed);
    expect(hero.health).toBeLessThan(health);
  });
});

describe("the Supper bell", () => {
  /** Old Clapper awake, with everybody healthy, up to the moment the bell appears. */
  function rung(players: number, difficulty: DifficultyValue = "normal"): World {
    const world = bossWorld(3, players);
    world.difficulty = difficulty;
    until(world, () => world.shots.some((s) => s.bell));
    return world;
  }
  function until(world: World, done: () => boolean, most = 3000): void {
    for (let t = 0; t < most && !done(); t++) {
      for (const h of world.heroes) if (h) Object.assign(h, { health: h.health && 200 });
      run(world, 1);
    }
    expect(done()).toBe(true);
  }
  const bellOf = (world: World) => world.shots.find((s) => s.bell)!;
  /** What it takes from everybody, in percent of their most health; the rest stand far away. */
  function fall(players: number, under: number, difficulty: DifficultyValue = "normal"): number[] {
    const world = rung(players, difficulty);
    const bell = bellOf(world);
    const marked = world.heroes[bell.targetSlot]!;
    const others = world.heroes.filter((h): h is Hero => !!h && h !== marked);
    others.forEach((h, i) => Object.assign(h, { x: marked.x + (i < under - 1 ? 20 : 250) }));
    world.enemies = world.enemies.filter((e) => e.id === world.bosses[0]!.id);
    Object.assign(world.enemies[0]!, { state: EnemyState.Dazed, stateTicks: 9999 });
    world.shots = [bell];
    for (const h of world.heroes) if (h) Object.assign(h, { health: 1000, gear: [0, 0, 0] });
    const most = 1000;
    run(world, BELL_TICKS);
    return [marked, ...others].map((h) => most - h.health);
  }

  it("needs two of up to four, and then half of the party", () => {
    const needs = Array.from({ length: 10 }, (_, i) => bellNeeds(i + 1));
    expect(needs).toEqual([1, 2, 2, 2, 3, 3, 4, 4, 5, 5]);
    expect(bellPercent(1, 5)).toBe(80);
    expect(bellPercent(3, 5)).toBe(47.5);
    expect([bellPercent(5, 5), bellPercent(9, 5), bellPercent(1, 1)]).toEqual([15, 15, 15]);
  });

  it("takes the place of the second Little bells, and never the same hero twice running", () => {
    const world = bossWorld(3, 3);
    const marked: number[] = [];
    const radii: (number | undefined)[] = [];
    const seen = new Set<number>();
    until(
      world,
      () => {
        for (const s of world.shots) {
          if (seen.has(s.id)) continue;
          seen.add(s.id);
          radii.push(s.radius);
          if (s.bell) marked.push(s.targetSlot);
        }
        return marked.length >= 8;
      },
      9000,
    );
    // Toll, three little ones, the bell.
    expect(radii.slice(0, 6)).toEqual([140, 40, 40, 40, BELL_RADIUS, 140]);
    marked.forEach((slot, i) => expect(slot).not.toBe(marked[i - 1]));
  });

  it("follows its hero for two seconds and then stands still for one", () => {
    const world = rung(2);
    const bell = bellOf(world);
    const marked = world.heroes[bell.targetSlot]!;
    const walk = { [marked.slot]: { ...still, stickX: 1 } };
    run(world, BELL_TICKS - BELL_STILL_TICKS - 5, walk);
    expect(Math.hypot(bell.x - marked.x, bell.y - marked.y)).toBeLessThan(2);
    run(world, 10, walk);
    const { x } = bell;
    run(world, 30, walk);
    expect(bell.x).toBe(x);
    expect(marked.x).toBeGreaterThan(x + 20);
  });

  it("is shared by those under it", () => {
    const full = 80;
    const world = rung(4);
    const percent = (lost: number, slot: number): number => {
      const hero = world.heroes[slot]!;
      return hero ? lost : 0;
    };
    const alone = fall(4, 1);
    const both = fall(4, 2);
    expect(alone.slice(1)).toEqual([0, 0, 0]);
    expect(percent(alone[0]!, 0) / both[0]!).toBeCloseTo(full / 15, 0);
    expect(both[1]).toBeGreaterThan(0);
    expect(both.slice(2)).toEqual([0, 0]);
    const three = fall(6, 2)[0]!;
    expect(three).toBeGreaterThan(both[0]! * 2);
    expect(three).toBeLessThan(alone[0]!);
    expect(fall(4, 1, "relaxed")[0]! / alone[0]!).toBeCloseTo(0.75, 1);
  });

  it("finds its hero also outside the ring, and is gone if they fall", () => {
    const world = rung(2);
    const bell = bellOf(world);
    const marked = world.heroes[bell.targetSlot]!;
    const other = world.heroes[1 - bell.targetSlot]!;
    world.shots = [bell];
    bell.fuse = 2;
    [bell.x, bell.y] = [marked.x + 200, marked.y];
    Object.assign(other, { x: marked.x - 100, health: 100 });
    marked.health = 1000;
    run(world, 2);
    expect(marked.health).toBeLessThan(950);

    const next = rung(2);
    next.heroes[bellOf(next).targetSlot]!.health = 0;
    run(next, 1);
    expect(next.shots.some((s) => s.bell)).toBe(false);
  });

  it("counts its own hero outside of the ring, and needs only those in the arena", () => {
    for (const players of [2, 6]) {
      const world = rung(players);
      const bell = bellOf(world);
      const marked = world.heroes[bell.targetSlot]!;
      const [friend, ...rest] = world.heroes.filter((h): h is Hero => !!h && h !== marked);
      world.enemies = world.enemies.filter((e) => e.id === world.bosses[0]!.id);
      Object.assign(world.enemies[0]!, { state: EnemyState.Dazed, stateTicks: 9999 });
      world.shots = [bell];
      bell.fuse = 1;
      const { x, y } = world.room.arena!;
      Object.assign(bell, { x, y });
      Object.assign(marked, { x: x + BELL_RADIUS + 2, y });
      Object.assign(friend!, { x, y });
      for (const h of rest) Object.assign(h, world.room.up);
      for (const h of world.heroes) if (h) Object.assign(h, { health: 1000 });
      run(world, 1);
      // Two are there, and two are enough: a shared hit for both, none for those elsewhere.
      for (const h of [marked, friend!]) {
        expect(h.health).toBeLessThan(1000);
        expect(1000 - h.health).toBeLessThanOrEqual(maxHealth(h) * 0.15 + 1);
      }
      expect(rest.every((h) => h.health === 1000)).toBe(true);
    }
  });

  it("does not ring for one alone, nor when it is switched off", () => {
    for (const [players, hazards] of [
      [1, ALL_HAZARDS],
      [4, ALL_HAZARDS & ~Hazard.Bell],
    ] as const) {
      const world = bossWorld(3, players);
      world.hazards = hazards;
      let bells = 0;
      for (let t = 0; t < 1500; t++) {
        for (const h of world.heroes) if (h) h.health = 100;
        run(world, 1);
        bells += world.shots.filter((s) => s.bell).length;
      }
      expect(bells).toBe(0);
    }
  });
});

describe("the Lantern King", () => {
  it("blows out lamps with his Sweep only", () => {
    const [lanterns, sweep] = BOSSES[13]!.cycle;
    expect([lanterns!.ailment, sweep!.ailment, sweep!.do]).toEqual([undefined, Snuffed, "ring"]);
  });
});

describe("a bot that stands in", () => {
  const input = (world: World, hero: Hero): HeroInput => standIn(world, hero, new HeroWays());

  it("goes to a friend with burrs, or to a friend with its own", () => {
    for (const ill of [0, 1]) {
      const { world, heroes } = setup([
        [300, 270],
        [430, 270],
      ]);
      const [bot, friend] = heroes as [Hero, Hero];
      bot.away = bot.bot = true;
      inflict(heroes[ill]!, Snuffed);
      for (let t = 0; t < 240 && heroes[ill]!.ailment; t++) {
        step(world, new Map([[0, input(world, bot)]]));
      }
      expect(heroes[ill]!.ailment).toBe(None);
      expect(friend.x).toBe(430);
    }
  });

  it("walks where it wants to although it is confused, and drinks against poison at once", () => {
    const { world, heroes } = setup([
      [300, 270],
      [500, 270],
    ]);
    const [bot] = heroes as [Hero, Hero];
    bot.away = bot.bot = true;
    inflict(bot, Confused);
    for (let t = 0; t < 180; t++) {
      const { x } = bot;
      step(world, new Map([[0, input(world, bot)]]));
      expect(bot.x).toBeGreaterThanOrEqual(x);
    }
    expect(bot.x).toBeGreaterThan(400);
    Object.assign(bot, { ailment: None, ailmentPause: 0 });
    inflict(bot, Poisoned);
    expect(input(world, bot).buttons & Button.Potion).toBeTruthy();
  });

  it("leaves it to the one who is there already, and drinks when nobody is", () => {
    const { world, heroes } = setup([
      [300, 270],
      [430, 270],
      [440, 270],
    ]);
    inflict(heroes[1]!, Burrs);
    run(world, 1);
    heroes[0]!.potionCooldown = 0;
    expect(heroes[1]!.helped).toBe(true);

    const lone = setup();
    inflict(lone.hero, Burrs);
    expect(input(lone.world, lone.hero).buttons & Button.Potion).toBeTruthy();
  });

  it("mends an ailment of somebody at full health", () => {
    const { world, heroes } = setup([
      [300, 270],
      [420, 270],
    ]);
    heroes[0]!.heroClass = HeroClass.Cleric;
    inflict(heroes[1]!, Snuffed);
    const { buttons, target } = input(world, heroes[0]!);
    expect([buttons & Button.Skill1, target]).toEqual([Button.Skill1, 1]);
  });

  it("gathers under the bell and stays there, and waits if it is its own", () => {
    const { world, heroes } = setup([
      [300, 270],
      [450, 270],
    ]);
    const shot = { id: 9, x: 450, y: 270, fuse: 170, power: 100, radius: BELL_RADIUS, bell: true };
    world.shots.push({ ...shot, targetSlot: 1 });
    expect(input(world, heroes[0]!).stickX).toBeCloseTo(1, 1);
    for (let t = 0; t < 160; t++) step(world, new Map([[0, input(world, heroes[0]!)]]));
    expect(Math.abs(heroes[0]!.x - 450)).toBeLessThan(BELL_RADIUS);
    expect(input(world, heroes[1]!)).toMatchObject({ stickX: 0, stickY: 0 });
  });
});

describe("determinism and saved runs", () => {
  it("counts ailments in the hash and keeps the switch of a saved run", () => {
    const { world, hero } = setup();
    const before = hashWorld(world);
    inflict(hero, Burrs);
    expect(hashWorld(world)).not.toBe(before);
    const boss = bossWorld(3, 2);
    boss.hazards = Hazard.Bell;
    const party = [{ slot: 0, heroClass: HeroClass.Warrior, kept: undefined }];
    expect(resumeRun(saveRun(boss), boss, party).hazards).toBe(Hazard.Bell);
  });
});
