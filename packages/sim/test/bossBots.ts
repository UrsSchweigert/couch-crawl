/** Simple players for the boss fights: they step out of red circles, solve the puzzle and hit. */
import { Button, HeroClass, type HeroClassValue } from "@couch-crawl/protocol";
import {
  FINAL_FLOOR,
  PlateLook,
  Puzzle,
  addHero,
  catchUp,
  createWorld,
  generateFloor,
  isBoss,
  plateAt,
  solvers,
  step,
  type Hero,
  type HeroInput,
  type Point,
  type World,
} from "../src/index";

const PARTY: HeroClassValue[] = [HeroClass.Warrior, HeroClass.Cleric, HeroClass.Ranger];
const gap = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);
const nearest = <T extends Point>(to: Point, all: readonly T[]): T | undefined =>
  [...all].sort((a, b) => gap(a, to) - gap(b, to))[0];

/** A party on a boss floor, beside its boss, with what it would have by then. */
export function bossWorld(level: number, players: number, seed = 1, puzzle = 0): World {
  const world = createWorld(seed, generateFloor(seed + level, level));
  world.spawnPacks = true;
  world.puzzle = puzzle;
  world.packsSpawned.fill(true);
  for (let i = 0; i < players; i++) {
    addHero(world, i, PARTY[i % 3]);
    const hero = world.heroes[i]!;
    catchUp(world, hero);
    const { x, y } = world.room.arena!;
    Object.assign(hero, { x: x - 120 + i * 24, y: y + 200 });
  }
  return world;
}

/** Where the puzzle wants this hero, if it does. */
export function errand(world: World, hero: Hero, able: Hero[]): Point | undefined {
  const hall = world.boss?.hall;
  if (!hall || hall.window > 0) return undefined;
  const at = (spot: number): Point => plateAt(world.room, spot);
  const open = hall.plates.filter((p) => p.look !== PlateLook.Done);
  const rank = able.indexOf(hero);
  switch (hall.puzzle) {
    case Puzzle.Echo: {
      if (rank !== 0) return undefined;
      const showing = hall.clock < 45 + hall.order.length * 45;
      return showing ? world.room.arena : at(hall.order[hall.done]!);
    }
    case Puzzle.Together:
      return rank < solvers(able.length) && hall.plates[rank]
        ? at(hall.plates[rank].spot)
        : undefined;
    case Puzzle.Callings: {
      const own = able.filter((h) => h.heroClass === hero.heroClass).indexOf(hero);
      const plate = open.filter((p) => p.wants === hero.heroClass)[own];
      return plate && at(plate.spot);
    }
    case Puzzle.Embers:
      if (hall.hands[hero.slot]! > 0)
        return nearest(
          hero,
          hall.plates.map((p) => at(p.spot)),
        );
      return nearest(hero, hall.embers);
    default: {
      if (rank !== 0 || !open[0]) return undefined;
      const spot = at(open[0].spot);
      const coming = world.shots.some((s) => s.hammer && gap(s, spot) < 40);
      return coming ? world.room.arena : spot;
    }
  }
}

export function think(world: World, hero: Hero): HeroInput {
  const able = world.heroes.filter((h): h is Hero => !!h && h.health > 0);
  const foes = world.enemies.filter((e) => e.health > 0);
  const boss = foes.find((e) => isBoss(e.type));
  const foe = nearest(
    hero,
    foes.filter((e) => !e.immune),
  );
  const prey = boss && !boss.immune && world.boss?.hall ? boss : foe;
  const down = nearest(
    hero,
    world.heroes.filter((h): h is Hero => !!h && h.health === 0),
  );
  const melee = hero.heroClass === HeroClass.Warrior;
  const danger = world.shots.find((s) => s.fuse < 45 && gap(s, hero) < (s.radius ?? 40) + 14);
  const goal = errand(world, hero, able);
  let to: Point = hero;
  let stop = 6;
  if (danger) {
    const away = gap(danger, hero) || 1;
    to = {
      x: hero.x + ((hero.x - danger.x) / away || 1) * 100,
      y: hero.y + ((hero.y - danger.y) / away) * 100,
    };
  } else if (goal) to = goal;
  else if (down) to = down;
  else if (prey) [to, stop] = [prey, melee ? prey.radius + 30 : 170];
  else if (boss) [to, stop] = [boss, 150];
  const far = gap(to, hero);
  const go = far > stop;
  const aim = prey ?? hero;
  // Skills on and off: only a new press counts.
  const skills = world.tick % 30 < 15 ? Button.Skill1 | Button.Skill2 : 0;
  return {
    stickX: go ? (to.x - hero.x) / far : 0,
    stickY: go ? (to.y - hero.y) / far : 0,
    aimX: aim.x - hero.x,
    aimY: aim.y - hero.y,
    buttons: (prey ? Button.Attack | skills : 0) | (hero.health < 50 ? Button.Potion : 0),
  } as HeroInput;
}

/** Plays until the run is decided or the boss is beaten; returns the ticks it took. */
export function fight(world: World, most: number): number {
  const beaten = world.bossesBeaten;
  let t = 0;
  while (t < most && world.result === 0 && world.bossesBeaten === beaten) {
    step(world, new Map(world.heroes.flatMap((h) => (h ? [[h.slot, think(world, h)]] : []))));
    t++;
  }
  return t;
}

export const finalWorld = (players: number, puzzle: number, seed = 1): World =>
  bossWorld(FINAL_FLOOR, players, seed, puzzle);
