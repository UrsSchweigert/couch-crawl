/**
 * The bots that play whole floors, and what they know of the last boss's puzzle. Used by the
 * playtests (balance.ts, runs.ts), by the watch mode of the game on the dev server (party.ts) and
 * by tests; never part of the built game. What they can and cannot do is written in
 * docs/playtests/m1-balance.md.
 */
import { Button, HeroClass, type HeroClassValue } from "@couch-crawl/protocol";
import {
  Ailment,
  TURNED_TICKS,
  counter,
  needsFriend,
  BELL_RADIUS,
  Boon,
  CHARGE_STEP,
  CLASSES,
  DropKind,
  DODGE_COST,
  ENEMY_KINDS,
  EnemyState,
  GearSlot,
  HELP_RANGE,
  HeroWays,
  PlateLook,
  Puzzle,
  RAIN_RADIUS,
  Rng,
  SHOT_RADIUS,
  SHRINE_RADIUS,
  STAIR_RADIUS,
  TICK_RATE,
  Ware,
  chargeOf,
  battlemageSkill,
  isBoss,
  lineOfSight,
  lyingLow,
  maxHealth,
  hallOf,
  plateAt,
  propose,
  rogueSkill,
  rogueTarget,
  secretFound,
  shopState,
  solvers,
  vote,
  type Enemy,
  type EnemyKind,
  type FiendType,
  type Hero,
  type HeroInput,
  type Point,
  type Room,
  type World,
} from "@couch-crawl/sim";
import { CHORE_TICKS, backForDoor, chores, type Chore } from "./questBots";
import { SECRET_TICKS, chalkLeft, secretPlace, secretPosts, shrineClaims } from "./secretBots";

export interface Profile {
  /** Chance that a warning on the floor is seen at all. */
  notice: number;
  /** Ticks from a warning appearing to the bot moving. */
  reaction: number;
  /** Chance per second of standing about for that second. */
  idle: number;
  /** Skill keys the bot knows. */
  skills: readonly (1 | 2 | 3 | 4 | 5)[];
  dodge: boolean;
  /** Potion at or below this percent of health; 0: never. */
  potionAt: number;
  /** A Cleric heals whoever is at or below this percent. */
  healAt: number;
  /** Ticks a Cleric takes to see that somebody is hurt, again after every heal. */
  healReaction: number;
  /** A downed teammate this close gets help. */
  reviveWithin: number;
  /**
   * Chance that they follow what their screen or a friend says about burrs, a dark lamp or the bell,
   * and as slowly as they react to a warning.
   */
  heeds: number;
  /** Teammates closer than this are stepped away from; 0: bots may stand on each other. */
  spread?: number;
}

/** The classes by their letters, in the order of `HeroClass`: Battlemage is b, Rogue the one with daggers, d. */
export const LETTERS = "wcrbd";

/** A party from its letters, such as `wcr`. */
export function partyOf(letters: string): HeroClassValue[] {
  return [...letters].map((letter) => {
    const found = LETTERS.indexOf(letter);
    if (found < 0) throw new Error(`unknown class ${letter}`);
    return found as HeroClassValue;
  });
}

export const PROFILES: Record<string, Profile> = {
  new: {
    notice: 0,
    reaction: 36,
    idle: 0.2,
    skills: [],
    dodge: false,
    potionAt: 0,
    healAt: 40,
    healReaction: 90,
    reviveWithin: 300,
    heeds: 0.5,
  },
  casual: {
    notice: 0.5,
    reaction: 30,
    idle: 0.1,
    skills: [1],
    dodge: false,
    potionAt: 35,
    healAt: 65,
    healReaction: 60,
    reviveWithin: 500,
    heeds: 0.75,
  },
  practised: {
    notice: 0.9,
    reaction: 15,
    idle: 0,
    skills: [1, 2, 3, 4, 5],
    dodge: true,
    potionAt: 50,
    healAt: 75,
    healReaction: 20,
    reviveWithin: 700,
    heeds: 0.95,
  },
};

// The new player with one habit added at a time, to see which one matters.
PROFILES["new+potion"] = { ...PROFILES["new"]!, potionAt: 35 };
PROFILES["new+sidestep"] = { ...PROFILES["new"]!, notice: 0.5 };
PROFILES["new+sweep"] = { ...PROFILES["new"]!, skills: [1] };

// As the bots were at first: a Cleric who misses nothing.
PROFILES["casual+alert"] = { ...PROFILES["casual"]!, healReaction: 0 };

// Sensitivity: how much of the damage comes from bots standing on each other.
for (const name of ["new", "casual"]) {
  PROFILES[`${name}+spread`] = { ...PROFILES[name]!, spread: 48 };
}

export const distance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);
export const nearest = <T extends Point>(to: Point, all: readonly T[]): T | undefined =>
  [...all].sort((a, b) => distance(a, to) - distance(b, to))[0];

/** Nobody is wiped: the last one standing takes no damage until somebody is up again. */
export function guard(world: World): void {
  const up = world.heroes.filter((h): h is Hero => !!h && h.health > 0);
  const share = (h: Hero): number => h.health / maxHealth(h);
  // With two left both might fall in the same tick, and any number when they stand on each other
  // and every circle of a boss lands on all of them.
  const landing = world.shots.filter((s) => s.fuse <= 1);
  const hit = (h: Hero): boolean =>
    landing.some((s) => distance(h, s) <= (s.radius ?? SHOT_RADIUS) + 16);
  if (up.length > 2 && !up.every(hit)) return;
  const last = up.sort((a, b) => share(b) - share(a))[0];
  if (last) last.invulnTicks = Math.max(last.invulnTicks, 2);
}

/** By class, the boons that raise the damage, the best first. */
const DAMAGE_BOONS: readonly (readonly number[])[] = [
  [Boon.Sharp, Boon.WideSwing],
  [Boon.BrightBolt, Boon.Sharp],
  [Boon.KeenArrows, Boon.FullQuiver, Boon.Sharp],
  [Boon.HeavyOrb, Boon.WideMoon, Boon.Sharp],
  [Boon.SoftSpot, Boon.LongLunge, Boon.Sharp],
];

/** Which of the three cards: any, or with `damage` the one that hurts most, if there is one. */
export function botPicks(hero: Hero, any: number, damage: boolean): number {
  const best = damage
    ? DAMAGE_BOONS[hero.heroClass]!.map((boon) => hero.offer.indexOf(boon)).find((at) => at >= 0)
    : undefined;
  return best ?? any;
}

/** What the bots want from the merchant, the first first, once each in a camp. */
const WISHES: readonly number[] = [
  Ware.Polish,
  Ware.Wick,
  Ware.Soup,
  Ware.CageKey,
  Ware.DoorRubbing,
];

/**
 * One step of the bots at the merchant's: somebody proposes the first thing they can pay, the
 * cheapest polish of several, or the next one says yes. With `damage` weapons are polished before
 * anything else. False when there is nothing more to do.
 */
export function botShops(world: World, damage = false): boolean {
  const [open] = world.proposals;
  const party = world.heroes.filter((h): h is Hero => !!h && !h.away);
  if (open) {
    const next = party.find((h) => !(open.yes & (1 << h.slot)));
    return !!next && vote(world, next.slot, open.ware, open.target, true);
  }
  const { offers, bought } = shopState(world);
  const wish = WISHES.flatMap((ware) =>
    bought.some((b) => b[0] === ware) ? [] : offers.filter((o) => o[0] === ware),
  )
    .filter(([, , price]) => price <= world.gold)
    .sort(
      (a, b) =>
        WISHES.indexOf(a[0]) - WISHES.indexOf(b[0]) ||
        (damage ? Number(b[3] === GearSlot.Weapon) - Number(a[3] === GearSlot.Weapon) : 0) ||
        a[2] - b[2],
    )[0];
  return !!wish && !!party[0] && propose(world, party[0].slot, wish[0], wish[1]);
}

/** Ways across one floor, with many targets kept: every enemy and pack is one. */
export class Ways {
  private readonly room: Room;
  private readonly maps = new HeroWays(300);
  constructor(room: Room) {
    this.room = { ...room, solid: room.walls.slice() };
  }
  /** Steps on foot, for choosing what is nearest. */
  length(from: Point, to: Point): number {
    const { tile, columns } = this.room;
    const at = Math.floor(from.y / tile) * columns + Math.floor(from.x / tile);
    const found = this.maps.map(this.room, to)[at]!;
    return found < 0 ? Infinity : found * tile;
  }
  /** The point to walk at now. */
  towards(from: Point, to: Point): Point {
    const length = distance(from, to) || 1;
    const sx = (-(to.y - from.y) / length) * 11;
    const sy = ((to.x - from.x) / length) * 11;
    const straight = [-1, 0, 1].every((side) =>
      lineOfSight(
        this.room,
        { x: from.x + side * sx, y: from.y + side * sy },
        { x: to.x + side * sx, y: to.y + side * sy },
      ),
    );
    return straight ? to : (this.maps.next(this.room, from, to) ?? to);
  }
}

export interface Bot {
  rng: Rng;
  idle: boolean;
  /** By warning: the tick it was first shown, or -1 when this bot never sees it. */
  seen: Map<string, number>;
  pressed: number;
  /** Ticks since somebody in reach was hurt or the last heal. */
  hurt: number;
  /** The downed teammate it is on its way to: a way around walls may first lead away. */
  helps: number;
}

export const newBot = (seed: number): Bot => ({
  rng: new Rng(seed),
  idle: false,
  seen: new Map(),
  pressed: 0,
  hurt: 0,
  helps: -1,
});

export const alive = (e: Enemy): boolean =>
  e.health > 0 &&
  // The King behind his shield, and a boss with nobody in its arena.
  !e.immune &&
  e.state !== EnemyState.Dying &&
  e.state !== EnemyState.Asleep;

/** So far one goes for somebody who has burrs or no light. */
const CURE_REACH = 300;
/** Close enough to help, or to be under the bell for certain. */
const BESIDE = 30;

/**
 * Where the Supper bell or an ailment wants this hero: under the bell with the others, or beside a
 * friend, as the one who helps or the one who needs it. `heeds` says whether this bot has taken note
 * of a thing by its name. The marked hero waits where they are.
 */
export function company(
  world: World,
  hero: Hero,
  heeds: (key: string) => boolean = () => true,
): Point | undefined {
  const bell = world.shots.find((s) => s.bell);
  if (bell && heeds(`bell ${bell.id}`)) {
    const under = distance(hero, bell) <= BELL_RADIUS / 2;
    return bell.targetSlot === hero.slot || under ? hero : bell;
  }
  const well = hero.ailment === Ailment.None;
  const other = nearest(
    hero,
    world.heroes.filter(
      (h): h is Hero =>
        !!h &&
        h !== hero &&
        h.health > 0 &&
        distance(h, hero) <= CURE_REACH &&
        // One helper is enough.
        (well
          ? needsFriend(h) && (!h.helped || distance(h, hero) <= HELP_RANGE)
          : needsFriend(hero) && h.ailment === Ailment.None),
    ),
  );
  const ill = well ? other : hero;
  if (!other || !ill) return undefined;
  // One name for as long as it lasts: when it runs out.
  if (!heeds(`ailment ${ill.slot} ${world.tick + ill.ailmentTicks}`)) return undefined;
  return distance(hero, other) <= BESIDE ? hero : other;
}

/** Where the puzzle wants this hero, if it does. */
export function errand(world: World, hero: Hero, able: Hero[]): Point | undefined {
  const hall = hallOf(world);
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
      const coming = world.shots.some((s) => s.hammer && distance(s, spot) < 40);
      return coming ? world.room.arena : spot;
    }
  }
}

/** Whether the bot has seen this thing, with this chance, and had its time to react. */
function notes(world: World, bot: Bot, key: string, chance: number, profile: Profile): boolean {
  let since = bot.seen.get(key);
  if (since === undefined) {
    since = bot.rng.next() < chance ? world.tick : -1;
    bot.seen.set(key, since);
  }
  return since >= 0 && world.tick - since >= profile.reaction;
}

/** Where to run to when standing in a warning this bot has noticed, if anywhere. */
function escape(world: World, hero: Hero, bot: Bot, profile: Profile): Point | undefined {
  const noticed = (key: string): boolean => notes(world, bot, key, profile.notice, profile);
  const away = (dx: number, dy: number): Point => {
    const length = Math.hypot(dx, dy);
    if (length === 0) return { x: hero.x + 60, y: hero.y };
    return { x: hero.x + (dx / length) * 60, y: hero.y + (dy / length) * 60 };
  };
  for (const shot of world.shots) {
    if (shot.bell || distance(hero, shot) > (shot.radius ?? SHOT_RADIUS) + 4) continue;
    if (noticed(`shot ${shot.id}`)) return away(hero.x - shot.x, hero.y - shot.y);
  }
  for (const enemy of world.enemies) {
    if (enemy.state !== EnemyState.Windup && enemy.state !== EnemyState.Charge) continue;
    const dx = hero.x - enemy.x;
    const dy = hero.y - enemy.y;
    const kind = ENEMY_KINDS[enemy.type as FiendType] as EnemyKind | undefined;
    // One key per attack: the tick it started on.
    const cooldown = kind?.cooldown;
    const steps = world.bosses.find((boss) => boss.id === enemy.id)?.step ?? 0;
    const start = cooldown ? world.tick - (cooldown - enemy.cooldown) : steps;
    const key = `windup ${enemy.id} ${start}`;
    if (kind?.behaviour === "swipe") {
      if (Math.hypot(dx, dy) <= 46 && noticed(key)) return away(dx, dy);
    } else if (kind?.behaviour === "charge" || isBoss(enemy.type)) {
      const lane = chargeOf(enemy.type);
      const reach = lane.ticks * CHARGE_STEP + lane.side;
      const along = dx * enemy.facingX + dy * enemy.facingY;
      const side = dx * -enemy.facingY + dy * enemy.facingX;
      if (along < -lane.side || along > reach || Math.abs(side) > lane.side + 4) continue;
      const sign = side >= 0 ? 1 : -1;
      if (noticed(key)) return away(-enemy.facingY * sign, enemy.facingX * sign);
    }
  }
  return undefined;
}

/** The unarmoured let nobody come closer than this, and stay this near to a Warrior. */
const KEEP_AWAY = 90;
const FOLLOW = 170;
/** This far from the Warrior nobody takes a step the way back has to undo. */
const LEASH_END = FOLLOW - 30;
/** A Rogue fights only this near to a Warrior. */
const WARRIOR_FIRST = 130;
/** Whoever is this close to where the party goes has arrived, in the loose ring around it. */
const AT_GOAL = 60;

/** Whether the two points lie in opposite directions from `from`. */
const opposite = (from: Point, a: Point, b: Point): boolean =>
  (a.x - from.x) * (b.x - from.x) + (a.y - from.y) * (b.y - from.y) < 0;

/** One tick of one bot: get off the red shape, help the fallen, fight, or walk on. */
export function decide(
  world: World,
  hero: Hero,
  bot: Bot,
  profile: Profile,
  ways: Ways,
  goal: Point | undefined,
  /** Goes before fighting and helping: what the last boss's puzzle wants. */
  errand?: Point,
  /** A barrel to break or gold to pick up on the way, when there is nothing to fight. */
  loot?: Loot,
  /** Where a quest, the secret or a shrine wants this hero to stand, when there is nothing to fight. */
  post?: Point,
): HeroInput {
  const still: HeroInput = { stickX: 0, stickY: 0, buttons: 0 };
  if (hero.health <= 0) return still;
  if (world.tick % TICK_RATE === 0) bot.idle = bot.rng.next() < profile.idle;
  if (bot.idle) return still;

  const foes = world.enemies.filter(alive);
  let near: Enemy | undefined;
  let nearest = Infinity;
  for (const foe of foes) {
    const d = distance(hero, foe);
    if (d < nearest && lineOfSight(world.room, hero, foe)) [near, nearest] = [foe, d];
  }
  if (hero.heroClass === HeroClass.Rogue && near) {
    near = rogueTarget(
      hero,
      foes.filter((f) => lineOfSight(world.room, hero, f)),
    )!;
    nearest = distance(hero, near);
  }

  const kit = CLASSES[hero.heroClass];
  const full = maxHealth(hero);
  // The unarmoured stay by the nearest Warrior, if there is one.
  // Not around the last boss, where they would trample on the plates.
  const rogue = hero.heroClass === HeroClass.Rogue;
  const friend =
    (kit.ranged || rogue) && !hallOf(world) && !post
      ? world.heroes
          .filter((h): h is Hero => !!h && h.health > 0 && h.heroClass === HeroClass.Warrior)
          .sort((a, b) => distance(a, hero) - distance(b, hero))[0]
      : undefined;

  let buttons = 0;
  let walkTo: Point | undefined;
  const flee = escape(world, hero, bot, profile);
  const beside = company(world, hero, (key) => notes(world, bot, key, profile.heeds, profile));
  const fallen = world.heroes
    .filter((h): h is Hero => h !== undefined && h.health === 0)
    .filter((h) => h.slot === bot.helps || distance(h, hero) <= profile.reviveWithin)
    .sort((a, b) => distance(a, hero) - distance(b, hero))[0];

  bot.helps = fallen?.slot ?? -1;
  if (flee) {
    walkTo = flee;
    // Without the means for it that is only a hop, which protects from nothing.
    if (profile.dodge && hero.resource >= DODGE_COST) buttons |= Button.Dodge;
  } else if (errand) {
    walkTo = errand;
  } else if (beside && (!fallen || world.shots.some((s) => s.bell))) {
    if (beside !== hero) walkTo = ways.towards(hero, beside);
  } else if (fallen) {
    // Round the corner too, when a wall is between them.
    if (distance(hero, fallen) > 36 || !lineOfSight(world.room, hero, fallen))
      walkTo = ways.towards(hero, fallen);
  } else if (near && (kit.ranged || lyingLow(hero)) && nearest < KEEP_AWAY) {
    // Back off, and shoot on the way.
    const d = nearest || 1;
    walkTo = { x: hero.x - ((near.x - hero.x) / d) * 60, y: hero.y - ((near.y - hero.y) / d) * 60 };
  } else if (rogue && friend && near && hunted(near)) {
    // Hurt, she takes whoever is after her to the Warrior, and round behind him.
    const d = distance(near, friend) || 1;
    const behind = {
      x: friend.x + ((friend.x - near.x) / d) * 50,
      y: friend.y + ((friend.y - near.y) / d) * 50,
    };
    const open = lineOfSight(world.room, hero, behind);
    walkTo = open ? behind : ways.towards(hero, friend);
  } else if (friend && distance(hero, friend) > FOLLOW) {
    walkTo = ways.towards(hero, friend);
  } else if (
    rogue &&
    friend &&
    near &&
    distance(near, friend) > WARRIOR_FIRST &&
    lineOfSight(world.room, friend, near)
  ) {
    // She lets him begin, and strikes at whoever turns to him.
    if (distance(hero, friend) > AT_GOAL) walkTo = ways.towards(hero, friend);
  } else if (near && nearest < 320) {
    // A Rogue stays at the end of her reach, so that the Warrior is the nearer one.
    const arm = rogue ? kit.attack.range - 6 : 30;
    const reach = kit.ranged ? kit.attack.range - 60 : arm + near.radius;
    if (nearest > reach) walkTo = ways.towards(hero, near);
  } else if (post) {
    if (distance(hero, post) > 4) walkTo = ways.towards(hero, post);
  } else if (loot) {
    const hidden = loot.chalk && !lineOfSight(world.room, hero, loot);
    if (hidden || distance(hero, loot) > (loot.gold ? 4 : kit.ranged ? 90 : 30))
      walkTo = ways.towards(hero, loot);
    else buttons |= Button.Attack;
  } else if (friend && foes.length > 0) {
    // Stays with the others while they fight out of sight.
  } else if (goal) {
    // Arriving in a loose ring, so the heroes do not stand in one spot.
    const angle = hero.slot * 2.4;
    // With the Warrior there already both ways lead to the same place: always the one to the
    // Warrior, or a bot whose ways part at a wall waits there for ever.
    const there = friend && distance(friend, goal) <= AT_GOAL;
    const to =
      distance(hero, goal) > 40
        ? ways.towards(hero, there ? friend : goal)
        : { x: goal.x + Math.cos(angle) * 30, y: goal.y + Math.sin(angle) * 30 };
    // Waits instead of walking on and turning round at the end of the leash, over and over.
    const turnsBack =
      friend &&
      !there &&
      distance(hero, friend) > LEASH_END &&
      opposite(hero, to, ways.towards(hero, friend));
    if (!turnsBack) walkTo = to;
  }

  let aimX = 0;
  let aimY = 0;
  if (near && nearest < Math.max(200, kit.attack.range)) {
    const d = nearest || 1;
    aimX = (near.x - hero.x) / d;
    aimY = (near.y - hero.y) / d;
    if (nearest <= kit.attack.range + near.radius) buttons |= Button.Attack;
  } else if (loot) {
    const d = distance(hero, loot) || 1;
    aimX = (loot.x - hero.x) / d;
    aimY = (loot.y - hero.y) / d;
  }

  const ready = (key: 1 | 2 | 3 | 4 | 5): boolean =>
    profile.skills.includes(key) &&
    hero.skillCooldown[key - 1] === 0 &&
    hero.resource >= kit.skills[key - 1]!.cost;
  const within = (range: number): number => foes.filter((f) => distance(hero, f) <= range).length;
  if (hero.heroClass === HeroClass.Warrior) buttons |= warrior();
  else if (hero.heroClass === HeroClass.Cleric) buttons |= cleric();
  else if (hero.heroClass === HeroClass.Ranger) buttons |= ranger();
  else {
    const choose = hero.heroClass === HeroClass.Battlemage ? battlemageSkill : rogueSkill;
    const sighted = foes.filter((f) => lineOfSight(world.room, hero, f));
    buttons |= choose(hero, sighted, near, ready);
  }
  // Poison goes with a potion; those who never drink one wait for its end.
  const poisoned = hero.ailment === Ailment.Poisoned && profile.potionAt > 0 && sees(hero);
  const drinks = hero.potions > 0 && hero.potionCooldown === 0;
  if (drinks && (poisoned || hero.health <= (full * profile.potionAt) / 100)) {
    buttons |= Button.Potion;
  }
  // Hidden to get away: no shot until the wounds have closed, which takes a while.
  const hides = hero.heroClass === HeroClass.Rogue ? lyingLow(hero) : hero.health < full * 0.7;
  if (hero.stealthTicks > 0 && hides) {
    buttons &= Button.Skill3 | Button.Potion | Button.Dodge;
  }

  function hunted(by: Enemy): boolean {
    return by.targetSlot === hero.slot && !isBoss(by.type) && hero.health < full * 0.6;
  }

  function sees(ill: Hero): boolean {
    const key = `ailment ${ill.slot} ${world.tick + ill.ailmentTicks}`;
    return notes(world, bot, key, profile.heeds, profile);
  }

  function warrior(): number {
    // Takes enemies off a hurt teammate, while healthy enough to bear them.
    const rescue = foes.some((f) => {
      const prey = f.targetSlot === hero.slot ? undefined : world.heroes[f.targetSlot];
      return (
        !!prey && prey.health > 0 && prey.health <= maxHealth(prey) / 2 && distance(hero, f) <= 200
      );
    });
    if (ready(3) && rescue && hero.health > full / 3) return Button.Skill3;
    // Not with the Lantern King: his hammer would follow it instead of who lures it.
    const guards = !hallOf(world) && hard(120, 3) && friends(160).some(weak);
    if (ready(5) && guards) return Button.Skill5;
    if (ready(4) && hard(100, 3)) return Button.Skill4;
    if (ready(1) && within(80) >= 2) return Button.Skill1;
    if (ready(2) && within(90) >= 3) return Button.Skill2;
    return 0;
  }

  /** Worth an ability that takes long to come back: a boss, or so many at once. */
  function hard(range: number, many: number): boolean {
    return within(range) >= many || foes.some((f) => isBoss(f.type) && distance(hero, f) <= range);
  }
  function friends(range: number): Hero[] {
    return world.heroes.filter((h): h is Hero => !!h && distance(h, hero) <= range);
  }
  function weak(h: Hero): boolean {
    return h.health > 0 && h.health * 2 <= maxHealth(h);
  }

  function cleric(): number {
    const dawn = friends(200);
    if (ready(5) && (dawn.some((h) => h.health <= 0) || dawn.filter(weak).length >= 2)) {
      return Button.Skill5;
    }
    const hurt = world.heroes.filter(
      (h): h is Hero =>
        !!h &&
        h.health > 0 &&
        distance(h, hero) <= 360 &&
        (h.health * 100 <= maxHealth(h) * profile.healAt ||
          (h.ailment === Ailment.Poisoned && sees(h))),
    );
    bot.hurt = hurt.length > 0 ? bot.hurt + 1 : 0;
    const seen = bot.hurt > profile.healReaction;
    if (seen && ready(2) && hurt.length >= 2) {
      bot.hurt = 0;
      return Button.Skill2;
    }
    // Everybody finds the key with the heart on it, also those who know no other.
    if (seen && hero.skillCooldown[0] === 0 && hero.resource >= kit.skills[0].cost) {
      bot.hurt = 0;
      return Button.Skill1;
    }
    // Enough is kept for a Mend, and most of the others are in reach.
    const up = world.heroes.filter((h) => h && h.health > 0).length;
    const beside = friends(140).filter((h) => h.health > 0).length;
    const spare = hero.resource >= kit.skills[3].cost + kit.skills[0].cost;
    if (ready(4) && spare && hard(300, 3) && beside * 2 > up) return Button.Skill4;
    return ready(3) && within(70) >= 2 ? Button.Skill3 : 0;
  }

  function ranger(): number {
    if (ready(3) && hero.health < full * 0.3 && within(200) > 0) return Button.Skill3;
    if (near && nearest <= 260) {
      const { x, y } = near;
      const crowd = foes.filter((f) => distance(f, { x, y }) <= RAIN_RADIUS).length;
      if (ready(5) && (isBoss(near.type) || crowd >= 4)) return Button.Skill5;
      if (ready(4) && near.burnTicks === 0 && near.health >= 40) return Button.Skill4;
    }
    if (ready(1) && near && within(240) >= 2) return Button.Skill1;
    return ready(2) && within(200) >= 3 ? Button.Skill2 : 0;
  }

  // Skills, potion and dodge act on the press: let go for a tick in between.
  const edge = ~(Button.Attack | Button.Use);
  buttons &= ~(bot.pressed & edge);
  bot.pressed = buttons;

  let dx = walkTo ? walkTo.x - hero.x : 0;
  let dy = walkTo ? walkTo.y - hero.y : 0;
  let length = Math.hypot(dx, dy);
  if (length > 1) [dx, dy] = [dx / length, dy / length];
  else [dx, dy] = [0, 0];
  if (profile.spread && !flee) {
    for (const other of world.heroes) {
      if (!other || other === hero || other.health <= 0) continue;
      const d = distance(hero, other);
      if (d >= profile.spread) continue;
      // Heroes on one spot each take their own way out.
      const angle = d > 0 ? Math.atan2(hero.y - other.y, hero.x - other.x) : hero.slot * 2.4;
      dx += Math.cos(angle) * (1 - d / profile.spread);
      dy += Math.sin(angle) * (1 - d / profile.spread);
    }
    length = Math.hypot(dx, dy);
    if (length > 1) [dx, dy] = [dx / length, dy / length];
  }
  const input = { stickX: dx, stickY: dy, buttons, aimX, aimY };
  // A moment the wrong way, then the other keys.
  const learned = TURNED_TICKS - hero.ailmentTicks >= profile.reaction;
  return learned ? counter(hero, input) : input;
}

export interface PlanOptions {
  players: number;
  profile: Profile;
  /** `rush` goes straight for the exit; `full` beats every pack first. */
  route: "full" | "rush";
  /** Heroes per group; each group takes its own packs. Everybody together by default. */
  split?: number;
  /**
   * Percent of the barrels and crates they go for when they see them, and then the gold. Without it
   * bots break only what stands in the way of a fight, which is next to nothing.
   */
  loot?: number;
  /** Do what the quests of the run ask for. */
  seek?: boolean;
  /** Solve the floor's secret once its packs are done, before the boss and the stairs. */
  hunt?: boolean;
  /** Take the shrines they come by. */
  shrines?: boolean;
}

/** `chalk`: a barrel of the floor's secret, which may stand out of sight. */
type Loot = Point & { gold: boolean; chalk?: boolean };
/** So far off the way a barrel is worth it. */
const LOOT_RANGE = 320;
/** And a chest with one's own name. */
const NAMED_RANGE = 600;
/** And so long. */
const LOOT_TICKS = 10 * TICK_RATE;

/** What a party of bots does on one floor: which pack is next, and then the way down. */
export class FloorPlan {
  private room: Room;
  private ways: Ways;
  /** The last hall has no way on: whoever has nothing to do stands around, off the plates. */
  private readonly hall: Point | undefined;
  /** By group. */
  private goals: (Point | undefined)[] = [];
  private spawned = -1;
  private tick = 0;
  /** By slot, with the ticks left to get it; and what nobody could get. */
  private readonly after = new Map<number, { loot: Loot; ticks: number }>();
  /** For how long each chest with a name has been wanted. */
  private readonly triedChests = new Map<Point, number>();
  private readonly given = new Set<string>();
  /** What the first group does for a quest, since when, and what it has given up. */
  private chore: Chore | undefined;
  private choreSince = 0;
  private readonly left = new Set<string>();
  private open = false;
  /** Whether the party is at the floor's secret now, and for how many ticks it has been. */
  private hunting = false;
  secretTicks = 0;

  constructor(
    private readonly world: World,
    /** By slot. */
    private readonly bots: readonly Bot[],
    private readonly options: PlanOptions,
  ) {
    this.room = world.room;
    this.ways = new Ways(this.room);
    this.hall = this.room.arena && !this.room.exit ? this.room.arena : undefined;
  }

  /** Where the first group is going. */
  get goal(): Point | undefined {
    return this.goals[0];
  }

  /** What every hero does in the next tick. */
  inputs(): Map<number, HeroInput> {
    const { world, hall, tick } = this;
    // A hollow wall has fallen in: there are new ways.
    if (world.room.walls !== this.room.walls) {
      this.room = world.room;
      this.ways = new Ways(this.room);
    }
    const { room, ways } = this;
    const { players, profile, split } = this.options;
    const size = split ?? players;
    const appeared = world.packsSpawned.filter(Boolean).length;
    // Also as soon as a boss has fallen: its party often stands on the stairs by then.
    const solved = this.hunting && secretFound(world);
    if (
      appeared !== this.spawned ||
      world.exitOpen !== this.open ||
      solved ||
      tick % TICK_RATE === 0
    ) {
      this.spawned = appeared;
      this.open = world.exitOpen;
      this.choose(size);
    }
    const present = world.heroes.filter((h): h is Hero => !!h && h.health > 0 && !h.away);
    if (this.hunting) this.secretTicks++;
    const posts = this.hunting ? secretPosts(world, present) : this.chore?.posts(present);
    const claims = this.options.shrines
      ? shrineClaims(world, world.enemies.filter(alive))
      : undefined;
    const inputs = new Map<number, HeroInput>();
    for (const hero of world.heroes) {
      if (!hero) continue;
      const group = Math.floor(hero.slot / size);
      // Stragglers and leftovers: with nothing to do at the goal, hunt down what is left.
      let goal = hall ? this.post(hall, hero.slot) : this.goals[group];
      if (goal && (goal === room.exit || goal === room.up)) {
        const left = world.enemies.filter(alive);
        if (left.length > 0) {
          goal = left.sort((a, b) => ways.length(hero, a) - ways.length(hero, b))[0];
        }
      }
      const able = world.heroes.filter((h): h is Hero => !!h && h.health > 0);
      const task = hero.health > 0 ? errand(world, hero, able) : undefined;
      const chalk = this.hunting ? this.barrel(hero) : undefined;
      const loot = chalk ?? this.named(hero) ?? this.loot(hero);
      const bot = this.bots[hero.slot]!;
      const shrine = posts?.has(hero.slot) ? undefined : claims?.get(hero.slot);
      const post = posts?.get(hero.slot) ?? shrine;
      const input = decide(world, hero, bot, profile, ways, goal, task, loot, post);
      // Arrived at the open stairs: click them, letting go every other tick.
      const up = this.goals[group] === room.up;
      const stairs = up ? room.up : this.goals[group] === room.exit ? room.exit : undefined;
      const leaving = (up || world.exitOpen) && !this.secretLeft();
      if (leaving && stairs && distance(hero, stairs) <= STAIR_RADIUS) {
        if (tick % 2 === 0) input.buttons |= Button.Use;
      }
      if (shrine && distance(hero, shrine) <= SHRINE_RADIUS && tick % 2 === 0) {
        input.buttons |= Button.Use;
      }
      inputs.set(hero.slot, input);
    }
    this.tick++;
    return inputs;
  }

  /** The secret they still want: nobody takes the stairs before, not even in the last fight. */
  private secretLeft(): Point | undefined {
    const { hunt } = this.options;
    return hunt && this.secretTicks < SECRET_TICKS ? secretPlace(this.world) : undefined;
  }

  /** The chalk barrel this hero goes for. */
  private barrel(hero: Hero): Loot | undefined {
    const [at] = chalkLeft(this.world)
      .map((p) => ({ p, d: this.ways.length(hero, p) }))
      .sort((a, b) => a.d - b.d);
    return at && { x: at.p.x, y: at.p.y, gold: false, chalk: true };
  }

  /**
   * A chest with this hero's name that is not far. Not for ever: who stays by a Warrior may never
   * get there, and what is left shut is had on leaving anyway.
   */
  private named(hero: Hero): Loot | undefined {
    const chest = this.world.chests.find(
      (c) => c.owner === hero.slot && !c.opened && distance(hero, c) <= NAMED_RANGE,
    );
    if (!chest) return undefined;
    const tried = (this.triedChests.get(chest) ?? 0) + 1;
    this.triedChests.set(chest, tried);
    return tried <= LOOT_TICKS ? { x: chest.x, y: chest.y, gold: true } : undefined;
  }

  /** What this hero is after: the same until it is had, or given up for good after a while. */
  private loot(hero: Hero): Loot | undefined {
    const { world, room, after } = this;
    const { loot = 0 } = this.options;
    if (loot === 0 || hero.health === 0) return undefined;
    const old = after.get(hero.slot);
    const there = (at: Loot): boolean =>
      at.gold
        ? world.drops.some((d) => d.kind === DropKind.Gold && d.x === at.x && d.y === at.y)
        : room.containers.some((c, i) => !world.broken[i] && c.x === at.x && c.y === at.y);
    if (old && there(old.loot)) {
      if (--old.ticks > 0) return old.loot;
      this.given.add(`${old.loot.x},${old.loot.y}`);
    }
    after.delete(hero.slot);
    const seen = (at: Point): boolean =>
      distance(hero, at) <= LOOT_RANGE &&
      !this.given.has(`${at.x},${at.y}`) &&
      lineOfSight(room, hero, at);
    const gold = world.drops.filter((d) => d.kind === DropKind.Gold && seen(d));
    // The same ones for everybody, spread over the floor.
    const wanted = room.containers.filter(
      (c, i) => !world.broken[i] && (i * 37 + (room.seed ?? 0)) % 100 < loot && seen(c),
    );
    const at = nearest(hero, [...gold, ...wanted]);
    if (!at) return undefined;
    const next = { x: at.x, y: at.y, gold: gold.some((d) => d === at) };
    after.set(hero.slot, { loot: next, ticks: LOOT_TICKS });
    return next;
  }

  private post(hall: Point, slot: number): Point {
    const angle = ((slot + 0.5) * Math.PI * 2) / this.options.players;
    return { x: hall.x + Math.cos(angle) * 225, y: hall.y + Math.sin(angle) * 225 };
  }

  private choose(size: number): void {
    const { world, room, ways } = this;
    const { players, route } = this.options;
    const open = room.packs.filter((_, i) => !world.packsSpawned[i]);
    const todo = this.options.seek ? this.todo() : [];
    const before = this.chore?.id;
    this.chore = undefined;
    const wanted: Point[] = route === "full" ? open : [];
    const taken = new Set<Point>();
    this.goals = [];
    // The secret after every pack and quest here, and never with something at one's heels.
    const ready = open.length === 0 && todo.length === 0 && !world.enemies.some(alive);
    const secret = ready ? this.secretLeft() : undefined;
    this.hunting = !!secret;
    for (let group = 0; group * size < players; group++) {
      const lead = world.heroes
        .slice(group * size, (group + 1) * size)
        .find((h) => h && h.health > 0);
      if (!lead) continue;
      if (secret) {
        this.goals[group] = secret;
        continue;
      }
      const free = wanted.filter((p) => !taken.has(p));
      const pick = (free.length > 0 ? free : wanted)
        .map((p) => ({ p, d: ways.length(lead, p) }))
        .sort((a, b) => a.d - b.d)[0]?.p;
      if (pick) taken.add(pick);
      // Whatever is nearer, a pack or something for a quest; what was begun is finished first.
      const next = (todo.find((c) => c.id === before) ??
        todo.sort((a, b) => ways.length(lead, a) - ways.length(lead, b))[0]) as Chore | undefined;
      const begun = next?.id === before;
      if (
        group === 0 &&
        next &&
        (begun || !pick || ways.length(lead, next) < ways.length(lead, pick))
      ) {
        if (!begun) this.choreSince = this.tick;
        this.chore = next;
        this.goals[0] = next;
        continue;
      }
      // A pack appears within 360: with none left to find, on to the exit.
      const back = this.options.seek && !pick && !this.left.has("up") && backForDoor(world);
      this.goals[group] = pick ?? (back ? room.up : undefined) ?? room.exit ?? this.hall;
    }
  }

  private todo(): Chore[] {
    const { chore } = this;
    if (chore && this.tick - this.choreSince > CHORE_TICKS) this.left.add(chore.id);
    return chores(this.world).filter((c) => !this.left.has(c.id));
  }
}
