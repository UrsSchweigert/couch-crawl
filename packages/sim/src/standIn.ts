/**
 * The bot that plays a hero while their player is away, switched on by the team lead
 * (docs/03-system-design.md, "A bot stands in"). It stays with those who are steered, helps the
 * fallen and whoever has burrs or no light, stands under the Supper bell with the others, fights what
 * is near and steps out of red shapes. Where all four bosses fight at once it also keeps its distance
 * from the others and off patches. It never uses anything (stairs, shrines,
 * doors by hand), so it decides nothing for the party. It keeps no memory and rolls no dice: the
 * same world gets the same input.
 */
import { Button, HeroClass } from "@couch-crawl/protocol";
import { HELP_RANGE as BESIDE, HELP_TICKS, counter, needsFriend, treatable } from "./ailments";
import { isBoss } from "./bosses";
import { battlemageSkill, lyingLow, rogueSkill, rogueTarget } from "./choices";
import { RAIN_RADIUS, kitOf } from "./classes";
import {
  Ailment,
  BELL_RADIUS,
  DODGE_COST,
  HERO_RADIUS,
  REVIVE_RANGE,
  TRAP_HALF,
} from "./constants";
import {
  CHARGE_STEP,
  ENEMY_KINDS,
  EnemyState,
  SHOT_RADIUS,
  chargeOf,
  type Enemy,
  type EnemyKind,
  type FiendType,
} from "./enemies";
import { Missile } from "./bolts";
import { inCastingHall } from "./conductor";
import { hallOf, plateAt } from "./king";
import { TrapPhase } from "./loot";
import { collide, lineOfSight, openWay, type Point, type Room } from "./room";
import { maxHealth } from "./strength";
import type { HeroWays } from "./ways";
import type { Hero, HeroInput, World } from "./world";

/** It stops so close to whom it follows. */
const FOLLOW = 60;
/**
 * In the Casting Hall: a circle that is thrown at one hero does not reach another who is this far
 * away. The ones Morel adds land this far from a hero (`fill`), and can still hit the next. Whom it
 * follows is close enough for everything a healer does.
 */
const SPREAD = 110;
const FOLLOW_SPREAD = 150;
/** Further away than this it drops a fight and catches up. */
const LEASH = 320;
/** It goes for fiends this near to itself, and to whom it follows. */
const FIGHT_RANGE = 300;
/** How far it goes for somebody who is down. */
const HELP_RANGE = 600;
/** And for somebody with an ailment, which goes by itself in the end. */
const CURE_RANGE = 300;
/** The unarmoured let nobody come closer. */
const KEEP_AWAY = 90;
/** Beside a red shape is this far outside it. */
const MARGIN = 16;
const DODGE_AT = 24;
/** Percent of health at which it drinks, and at which a Cleric heals. */
const POTION_AT = 50;
const HEAL_AT = 75;
/** A fiend with less health falls before a fire is worth it. */
const WORTH_FIRE = 40;
/** Buttons that act on the press. */
const ABILITIES = Button.Skill1 | Button.Skill2 | Button.Skill3 | Button.Skill4 | Button.Skill5;
const PRESSED = ABILITIES | Button.Potion | Button.Dodge;
const STRIKES = Button.Attack | (ABILITIES & ~Button.Skill3);

const apart = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);

function nearest<T extends Point>(to: Point, all: readonly T[]): T | undefined {
  let best: T | undefined;
  for (const each of all) if (!best || apart(each, to) < apart(best, to)) best = each;
  return best;
}

interface Danger {
  hits: (at: Point) => boolean;
  /** Ticks until it hurts, as far as that is known. */
  left: number;
}

function dangers(world: World): Danger[] {
  // Not the bell: under that one stands together.
  const found: Danger[] = world.shots
    .filter((shot) => !shot.bell)
    .map((shot) => ({
      hits: (at) => apart(at, shot) <= (shot.radius ?? SHOT_RADIUS) + MARGIN,
      left: shot.fuse,
    }));
  world.traps.forEach(({ phase, ticks }, i) => {
    if (phase !== TrapPhase.Warning && phase !== TrapPhase.Up) return;
    const trap = world.room.traps[i]!;
    const half = TRAP_HALF + 4;
    found.push({
      hits: (at) => Math.abs(at.x - trap.x) <= half && Math.abs(at.y - trap.y) <= half,
      left: phase === TrapPhase.Warning ? ticks : 0,
    });
  });
  for (const enemy of world.enemies) {
    if (enemy.state !== EnemyState.Windup && enemy.state !== EnemyState.Charge) continue;
    const kind = ENEMY_KINDS[enemy.type as FiendType] as EnemyKind | undefined;
    if (!isBoss(enemy.type) && kind?.behaviour !== "charge") continue;
    const { side, ticks } = chargeOf(enemy.type);
    found.push({
      hits: (at) => {
        const [dx, dy] = [at.x - enemy.x, at.y - enemy.y];
        const along = dx * enemy.facingX + dy * enemy.facingY;
        const across = Math.abs(dy * enemy.facingX - dx * enemy.facingY);
        return along >= -side && along <= ticks * CHARGE_STEP + side && across <= side + 4;
      },
      left: enemy.state === EnemyState.Windup ? enemy.stateTicks : 0,
    });
  }
  return found;
}

/** Where nobody has to be hurt, and had still better not stand. */
type Shape = Pick<Danger, "hits">;

const around = (at: Point, radius: number): Shape => ({ hits: (p) => apart(p, at) <= radius });

/** To either side of the way ahead, the least first. */
const TURNS = [0, 1, -1, 2, -2, 3, -3, 4, -4].map((n) => (n * Math.PI) / 8);

/**
 * The direction nearest to this one whose next step is in none of these, and for a turn in no wall
 * either; undefined if there is none.
 */
function past(
  room: Room,
  hero: Point,
  [x, y]: readonly [number, number],
  all: readonly Shape[],
): readonly [number, number] | undefined {
  for (const turn of TURNS) {
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    const way = [x * cos - y * sin, x * sin + y * cos] as const;
    const next = { x: hero.x + way[0] * HERO_RADIUS, y: hero.y + way[1] * HERO_RADIUS };
    // Straight ahead `towards` has looked for walls already, and one slides along them.
    if (turn !== 0 && apart(collide(room, next.x, next.y, HERO_RADIUS), next) > 0.01) continue;
    if (!all.some(({ hits }) => hits(next))) return way;
  }
  return undefined;
}

/**
 * The nearest place outside all of these shapes that can be walked to in a straight line. `first`:
 * which of sixteen directions is tried first, of several as near.
 */
function shelter(room: Room, hero: Point, all: readonly Shape[], first = 0): Point | undefined {
  for (let far = 24; far <= 216; far += 24) {
    for (let i = 0; i < 16; i++) {
      const angle = ((first + i) * Math.PI) / 8;
      const at = { x: hero.x + Math.cos(angle) * far, y: hero.y + Math.sin(angle) * far };
      const free = apart(collide(room, at.x, at.y, HERO_RADIUS), at) < 0.01;
      if (free && !all.some(({ hits }) => hits(at)) && openWay(room, hero, at)) return at;
    }
  }
  return undefined;
}

/** The point to walk at now: straight there if a hero fits through, else round the walls. */
function towards(room: Room, ways: HeroWays, from: Point, to: Point): Point {
  if (room.columns === 0) return to;
  const length = apart(from, to) || 1;
  const x = (-(to.y - from.y) / length) * (HERO_RADIUS - 1);
  const y = ((to.x - from.x) / length) * (HERO_RADIUS - 1);
  const straight = [-1, 0, 1].every((side) =>
    openWay(
      room,
      { x: from.x + side * x, y: from.y + side * y },
      { x: to.x + side * x, y: to.y + side * y },
    ),
  );
  return straight ? to : (ways.next(room, from, to) ?? to);
}

const fightable = (e: Enemy): boolean =>
  e.health > 0 && !e.immune && e.state !== EnemyState.Dying && e.state !== EnemyState.Asleep;

/** How many a Cleric would heal. */
const hurtNear = (world: World, hero: Hero, range: number): number =>
  world.heroes.filter(
    (h) =>
      !!h && h.health > 0 && apart(h, hero) <= range && h.health * 100 <= maxHealth(h) * HEAL_AT,
  ).length;

/** The nearest whom a Mend rids of something, the healer included. */
const ailing = (world: World, hero: Hero, range: number): Hero | undefined =>
  nearest(
    hero,
    world.heroes.filter(
      (h): h is Hero => !!h && h.health > 0 && treatable(h) && apart(h, hero) <= range,
    ),
  );

const alive = (world: World): number =>
  world.heroes.filter((h) => h !== undefined && h.health > 0).length;

const crowdAt = (at: Point, foes: readonly Enemy[]): number =>
  foes.filter((f) => apart(f, at) <= RAIN_RADIUS).length;

/** The skill that fits, for the class of the hero. */
function skillFor(world: World, hero: Hero, foes: readonly Enemy[]): number {
  const { skills } = kitOf(hero);
  const ready = (key: 0 | 1 | 2 | 3 | 4): boolean =>
    hero.skillCooldown[key] === 0 && hero.resource >= skills[key].cost;
  const near = (range: number): Enemy[] => foes.filter((f) => apart(hero, f) <= range);
  const within = (range: number): number => near(range).length;
  /** Worth an ability that takes long to come back: a boss, or so many at once. */
  const hard = (range: number, many: number): boolean =>
    within(range) >= many || near(range).some((f) => isBoss(f.type));
  const friends = (range: number): Hero[] =>
    world.heroes.filter((h): h is Hero => !!h && apart(h, hero) <= range);
  const weak = (h: Hero): boolean => h.health > 0 && h.health * 2 <= maxHealth(h);
  if (hero.heroClass === HeroClass.Warrior) {
    const prey = (f: Enemy): Hero | undefined =>
      f.targetSlot === hero.slot ? undefined : world.heroes[f.targetSlot];
    const rescue = foes.some((f) => {
      const other = prey(f);
      return (
        !!other &&
        other.health > 0 &&
        other.health * 2 <= maxHealth(other) &&
        apart(hero, f) <= skills[2].range
      );
    });
    // Not with the Lantern King: his hammer would follow the taunt instead of who lures it.
    if (ready(2) && rescue && hero.health * 3 > maxHealth(hero) && !hallOf(world)) {
      return Button.Skill3;
    }
    // For the same reason not that either.
    if (ready(4) && !hallOf(world) && hard(120, 3) && friends(skills[4].range).some(weak)) {
      return Button.Skill5;
    }
    if (ready(3) && hard(100, 3)) return Button.Skill4;
    if (ready(0) && within(skills[0].range) >= 2) return Button.Skill1;
    return ready(1) && within(skills[1].range) >= 3 ? Button.Skill2 : 0;
  }
  if (hero.heroClass === HeroClass.Cleric) {
    const dawn = friends(skills[4].range);
    if (ready(4) && (dawn.some((h) => h.health <= 0) || dawn.filter(weak).length >= 2)) {
      return Button.Skill5;
    }
    const hurt = hurtNear(world, hero, skills[0].range);
    if (ready(1) && hurt >= 2) return Button.Skill2;
    if (ready(0) && (hurt >= 1 || ailing(world, hero, skills[0].range))) return Button.Skill1;
    // Enough is kept for a Mend.
    const spare = hero.resource >= skills[3].cost + skills[0].cost;
    const beside = friends(skills[3].range).filter((h) => h.health > 0).length;
    if (ready(3) && spare && hard(FIGHT_RANGE, 3) && beside * 2 > alive(world)) {
      return Button.Skill4;
    }
    return ready(2) && within(70) >= 2 ? Button.Skill3 : 0;
  }
  const { Battlemage, Rogue } = HeroClass;
  if (hero.heroClass === Battlemage || hero.heroClass === Rogue) {
    const sighted = foes.filter((f) => lineOfSight(world.room, hero, f));
    const can = (key: 1 | 2 | 3 | 4 | 5): boolean => ready((key - 1) as 0 | 1 | 2 | 3 | 4);
    return hero.heroClass === Battlemage
      ? battlemageSkill(hero, sighted, nearest(hero, sighted), can)
      : rogueSkill(hero, sighted, rogueTarget(hero, sighted), can);
  }
  // Never Stealth: that would leave the others alone.
  const seen = near(skills[3].range - 40).filter((f) => lineOfSight(world.room, hero, f));
  const prey = nearest(hero, seen);
  if (prey && ready(4) && (isBoss(prey.type) || crowdAt(prey, foes) >= 4)) return Button.Skill5;
  // The arrow goes where the bot aims: at the nearest.
  if (prey && ready(3) && prey.burnTicks === 0 && prey.health >= WORTH_FIRE) return Button.Skill4;
  if (ready(0) && within(240) >= 2) return Button.Skill1;
  return ready(1) && within(200) >= 3 ? Button.Skill2 : 0;
}

/** What the bot does with this hero in the next tick. */
export function standIn(world: World, hero: Hero, ways: HeroWays): HeroInput {
  if (hero.health <= 0) return { stickX: 0, stickY: 0, buttons: 0 };
  const { room } = world;
  const others = world.heroes.filter((h): h is Hero => !!h && h !== hero);
  // Whoever is steered; bots and the disconnected follow somebody themselves.
  const friend = nearest(
    hero,
    others.filter((h) => h.health > 0 && !h.away),
  );
  const fallen = nearest(
    hero,
    // With nobody left to follow it is needed wherever they lie.
    others.filter((h) => h.health <= 0 && (!friend || apart(h, hero) <= HELP_RANGE)),
  );
  const foes = world.enemies.filter(fightable);
  const seen = foes.filter((f) => apart(f, hero) <= FIGHT_RANGE && lineOfSight(room, hero, f));
  const foe = hero.heroClass === HeroClass.Rogue ? rogueTarget(hero, seen) : nearest(hero, seen);
  const { ranged, attack } = kitOf(hero);
  const red = dangers(world);
  const threats = red.filter(({ hits }) => hits(hero));
  const hall = hallOf(world);
  const bell = world.shots.find((s) => s.bell && apart(s, hero) <= HELP_RANGE);
  const spread = inCastingHall(world);
  const puddles = spread ? world.zones.filter((z) => z.kind === Missile.Patch) : [];
  const patches = puddles.map((z) => around(z, z.radius + 4));
  // Who strikes with a blade has to go where the boss and the others are.
  const crowd =
    spread && ranged ? others.filter((h) => h.health > 0).map((h) => around(h, SPREAD)) : [];
  const unwanted = [...patches, ...crowd];
  const keepOff = foe ? [around(foe, KEEP_AWAY)] : [];
  // By the slot, or two who stand on one spot would go the same way for ever.
  const aside =
    ranged && unwanted.some(({ hits }) => hits(hero))
      ? shelter(room, hero, [...red, ...unwanted, ...keepOff], hero.slot * 5)
      : undefined;
  const well = hero.ailment === Ailment.None;
  /** Whom to stand beside: a friend who can help, or one who needs it and has nobody yet. */
  const beside = nearest(
    hero,
    others.filter(
      (h) =>
        h.health > 0 &&
        apart(h, hero) <= CURE_RANGE &&
        (well
          ? needsFriend(h) && (!h.helped || apart(h, hero) <= BESIDE)
          : needsFriend(hero) && h.ailment === Ailment.None),
    ),
  );

  let buttons = 0;
  let to: Point | undefined;
  /** Nobody waits for it: it can go around the others, or stay where it is. */
  let leisure = false;
  /** Who or what waits for it there. */
  let goal: Point | undefined;
  if (threats.length > 0) {
    to = shelter(room, hero, [...red, ...patches]) ?? shelter(room, hero, red);
    // A hop would protect from nothing.
    const dodges = hero.dodgeCooldown === 0 && hero.resource >= DODGE_COST;
    if (to && dodges && threats.some(({ left }) => left <= DODGE_AT)) {
      buttons |= Button.Dodge;
    }
  } else if (bell) {
    // Its hero waits for the others.
    if (bell.targetSlot !== hero.slot && apart(hero, bell) > BELL_RADIUS / 3) goal = bell;
  } else if (hall && hall.hands[hero.slot]! > 0) {
    // It has walked over an ember, which would go out in its hand.
    to = nearest(
      hero,
      hall.plates.map(({ spot }) => plateAt(room, spot)),
    );
  } else if (fallen) {
    const there = apart(hero, fallen) <= REVIVE_RANGE / 2 && lineOfSight(room, hero, fallen);
    if (!there) goal = fallen;
  } else if (beside) {
    const there = apart(hero, beside) <= BESIDE / 2 && lineOfSight(room, hero, beside);
    if (!there) goal = beside;
  } else if (friend && apart(hero, friend) > LEASH) {
    to = towards(room, ways, hero, friend);
  } else if (aside) {
    to = aside;
  } else if (foe && (ranged || lyingLow(hero)) && apart(hero, foe) < KEEP_AWAY) {
    to = { x: 2 * hero.x - foe.x, y: 2 * hero.y - foe.y };
  } else if (foe && (!friend || apart(foe, friend) <= FIGHT_RANGE)) {
    const reach = ranged ? attack.range - 60 : 30 + foe.radius;
    if (apart(hero, foe) > reach) to = towards(room, ways, hero, foe);
    leisure = true;
  } else if (
    friend &&
    (apart(hero, friend) > (crowd.length > 0 ? FOLLOW_SPREAD : FOLLOW) ||
      !lineOfSight(room, hero, friend))
  ) {
    to = towards(room, ways, hero, friend);
    leisure = true;
  }

  if (goal) to = towards(room, ways, hero, goal);

  let [stickX, stickY] = [0, 0];
  const length = to ? apart(hero, to) : 0;
  if (to && length > 1) {
    [stickX, stickY] = [(to.x - hero.x) / length, (to.y - hero.y) / length];
    if (spread && threats.length === 0) {
      // Around a patch on the goal, or so near that one helps from in it, it would circle for ever;
      // for red ground there it waits below.
      const inWay = goal
        ? [
            ...red.filter(({ hits }) => !hits(goal)),
            ...patches.filter(
              (_, i) => apart(puddles[i]!, goal) > puddles[i]!.radius + REVIVE_RANGE,
            ),
          ]
        : [...red, ...(leisure ? unwanted : patches)];
      const way = past(room, hero, [stickX, stickY], inWay);
      if (way) [stickX, stickY] = way;
      else if (leisure) [stickX, stickY] = [0, 0];
    }
    const next = { x: hero.x + stickX * HERO_RADIUS, y: hero.y + stickY * HERO_RADIUS };
    // Not into a red shape from outside: it waits until that is over.
    if (threats.length === 0 && red.some(({ hits }) => hits(next))) [stickX, stickY] = [0, 0];
  }

  if (foe && apart(hero, foe) <= attack.range + foe.radius) buttons |= Button.Attack;
  buttons |= skillFor(world, hero, foes);
  // With nobody near who could help, the potion does.
  const stuck = treatable(hero) && !beside && hero.ailmentTicks > HELP_TICKS;
  const drinks = hero.potions > 0 && hero.potionCooldown === 0;
  if (drinks && (stuck || hero.health * 100 <= maxHealth(hero) * POTION_AT)) {
    buttons |= Button.Potion;
  }
  buttons &= ~(hero.prevButtons & PRESSED);
  // Only a new press ends the Stealth that the player has left the hero in.
  if (hero.stealthTicks > 0 && (hero.strikesHeld || lyingLow(hero))) buttons &= ~STRIKES;
  const aim = foe ?? { x: hero.x, y: hero.y };
  // A Mend goes to the wounded first; with none it is for whoever has an ailment.
  const range = kitOf(hero).skills[0].range;
  const mends = hero.heroClass === HeroClass.Cleric && buttons & Button.Skill1;
  const whom = mends && !hurtNear(world, hero, range) ? ailing(world, hero, range) : undefined;
  return counter(hero, {
    ...{ stickX, stickY, buttons, aimX: aim.x - hero.x, aimY: aim.y - hero.y },
    ...(whom ? { target: whom.slot } : {}),
  });
}
