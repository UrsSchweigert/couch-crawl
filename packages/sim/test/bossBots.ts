/** Simple players for the boss fights: they step out of red circles, solve the puzzle and hit. */
import { Button, HeroClass, type HeroClassValue } from "@couch-crawl/protocol";
import {
  CLASSES,
  hallOf,
  FINAL_FLOOR,
  HeroWays,
  POTIONS_MOST,
  addHero,
  catchUp,
  createWorld,
  generateFloor,
  isBoss,
  maxHealth,
  setClass,
  standIn,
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
    // The camp of this floor has filled them up.
    hero.potions = POTIONS_MOST;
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
  const melee = !CLASSES[hero.heroClass].ranged;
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
  // Skills and the potion on and off: only a new press counts.
  const presses = world.tick % 30 < 15;
  const all = Button.Skill1 | Button.Skill2 | Button.Skill4 | Button.Skill5;
  const skills = presses ? all : 0;
  // A Cleric has something to do also when there is nothing to hit.
  const busy = prey ? Button.Attack | skills : hero.heroClass === HeroClass.Cleric ? skills : 0;
  return {
    stickX: go ? (to.x - hero.x) / far : 0,
    stickY: go ? (to.y - hero.y) / far : 0,
    aimX: aim.x - hero.x,
    aimY: aim.y - hero.y,
    buttons: busy | (presses && hero.health * 2 < maxHealth(hero) ? Button.Potion : 0),
  } as HeroInput;
}

/** One player of that class in slot 0; the computer plays all others, as healers. */
export function withHealers(world: World, heroClass: HeroClassValue): World {
  for (const hero of world.heroes) {
    if (!hero) continue;
    setClass(hero, hero.slot === 0 ? heroClass : HeroClass.Cleric);
    hero.potions = POTIONS_MOST;
    hero.away = hero.bot = hero.helper = hero.slot > 0;
  }
  return world;
}

/** Plays until the run is decided or the boss is beaten; returns the ticks it took. */
export function fight(world: World, most: number): number {
  const beaten = world.bossesBeaten;
  const ways = new HeroWays();
  const next = (hero: Hero): HeroInput =>
    hero.bot ? standIn(world, hero, ways) : think(world, hero);
  let t = 0;
  while (t < most && world.result === 0 && world.bossesBeaten === beaten) {
    step(world, new Map(world.heroes.flatMap((h) => (h ? [[h.slot, next(h)]] : []))));
    t++;
  }
  return t;
}

export const finalWorld = (players: number, puzzle: number, seed = 1): World =>
  bossWorld(FINAL_FLOOR, players, seed, puzzle);
