/** Simple players for the boss fights: they step out of red circles, solve the puzzle and hit. */
import { Button, HeroClass, type HeroClassValue } from "@couch-crawl/protocol";
import {
  hallOf,
  FINAL_FLOOR,
  addHero,
  catchUp,
  createWorld,
  generateFloor,
  isBoss,
  maxHealth,
  step,
  type Hero,
  type HeroInput,
  type Point,
  type World,
  ALL_SECRETS,
} from "../src/index";
import { company, distance, errand, nearest } from "../../../tools/playtest/bots";

const PARTY: HeroClassValue[] = [HeroClass.Warrior, HeroClass.Cleric, HeroClass.Ranger];

/** A party on a boss floor, beside its boss, with what it would have by then. */
export function bossWorld(level: number, players: number, seed = 1, puzzle = 0): World {
  const world = createWorld(seed, generateFloor(seed + level, level));
  world.spawnPacks = true;
  // All found: the bosses as they are without secrets.
  world.found = ALL_SECRETS;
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

/** The nearest place outside of every red circle, or outside of most: not out of one into the next. */
function clearSpot(world: World, hero: Hero): Point {
  const red = world.shots.filter((s) => !s.bell && s.fuse < 60);
  let [best, least]: [Point, number] = [hero, Infinity];
  for (const reach of [30, 60, 90, 120]) {
    for (let i = 0; i < 16; i++) {
      const angle = (i * Math.PI) / 8;
      const at = { x: hero.x + Math.cos(angle) * reach, y: hero.y + Math.sin(angle) * reach };
      const cost = red.filter((s) => distance(s, at) < (s.radius ?? 40) + 14).length * 1000 + reach;
      if (cost < least) [best, least] = [at, cost];
    }
  }
  return best;
}

export function think(world: World, hero: Hero): HeroInput {
  const able = world.heroes.filter((h): h is Hero => !!h && h.health > 0);
  const foes = world.enemies.filter((e) => e.health > 0);
  const boss = foes.find((e) => isBoss(e.type));
  const foe = nearest(
    hero,
    foes.filter((e) => !e.immune),
  );
  const prey = boss && !boss.immune && hallOf(world) ? boss : foe;
  const down = nearest(
    hero,
    world.heroes.filter((h): h is Hero => !!h && h.health === 0),
  );
  const melee = hero.heroClass === HeroClass.Warrior;
  const danger = world.shots.find(
    (s) => !s.bell && s.fuse < 45 && distance(s, hero) < (s.radius ?? 40) + 14,
  );
  const goal = errand(world, hero, able);
  const beside = company(world, hero);
  let to: Point = hero;
  let stop = 6;
  if (danger) {
    to = clearSpot(world, hero);
  } else if (goal) to = goal;
  else if (beside) to = beside;
  else if (down) to = down;
  else if (prey) [to, stop] = [prey, melee ? prey.radius + 30 : 170];
  else if (boss) [to, stop] = [boss, 150];
  const far = distance(to, hero);
  const go = far > stop;
  const aim = prey ?? hero;
  // Skills on and off: only a new press counts.
  const skills = world.tick % 30 < 15 ? Button.Skill1 | Button.Skill2 : 0;
  // A Cleric has something to do also when there is nothing to hit.
  const busy = prey ? Button.Attack | skills : hero.heroClass === HeroClass.Cleric ? skills : 0;
  return {
    stickX: go ? (to.x - hero.x) / far : 0,
    stickY: go ? (to.y - hero.y) / far : 0,
    aimX: aim.x - hero.x,
    aimY: aim.y - hero.y,
    buttons: busy | (hero.health * 2 < maxHealth(hero) ? Button.Potion : 0),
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
