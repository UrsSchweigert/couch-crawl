/**
 * Balance runs: scripted bots play generated floors in `packages/sim` directly, without the
 * server or the network. Deterministic: the same arguments print the same numbers.
 *
 *   npx tsx tools/playtest/balance.ts [--sizes 1,2,4,7,10] [--seeds 1,2,3]
 *       [--profiles new,casual,practised] [--route full|rush] [--variant name] [--split n]
 *       [--difficulty relaxed|normal] [--party wcr] [--levels 1,5,9]
 *
 * `--party` names the classes by slot, Warrior, Cleric or Ranger, and is repeated for larger
 * parties: `wcr` (as in the game, two of each for six), `w`, `wwr`.
 *
 * `--levels`: how deep the floors lie; the bots start there with the strength they would have by then.
 *
 * Floors 3, 6 and 9 end with their boss; what it throws counts as Puffcap, its rush as Boulderback.
 * The fiends of the Mossworks and the Icehouse count as the one of the Crypt they fight like.
 *
 * The bots are a measuring stick, not people. What they can and cannot do is written in
 * docs/playtests/m1-balance.md. Variants change numbers in memory only, never in the game.
 */
import { Button, HeroClass, type HeroClassValue } from "@couch-crawl/protocol";
import {
  CHARGE_STEP,
  CLASSES,
  Difficulty,
  ENEMY_KINDS,
  EnemyState,
  HEAVY_PACK,
  HeroWays,
  Rng,
  RunResult,
  SHOT_RADIUS,
  SWARM_PACK,
  STAIR_RADIUS,
  TICK_RATE,
  addHero,
  catchUp,
  chargeOf,
  isBoss,
  createWorld,
  generateFloor,
  pickBoon,
  lineOfSight,
  maxHealth,
  step,
  type DifficultyValue,
  type Enemy,
  type EnemyKind,
  type FiendType,
  type Hero,
  type HeroInput,
  type Point,
  type Room,
  type World,
} from "@couch-crawl/sim";
import { errand } from "../../packages/sim/test/bossBots";

export interface Profile {
  /** Chance that a warning on the floor is seen at all. */
  notice: number;
  /** Ticks from a warning appearing to the bot moving. */
  reaction: number;
  /** Chance per second of standing about for that second. */
  idle: number;
  /** Skill keys the bot knows. */
  skills: readonly (1 | 2 | 3)[];
  dodge: boolean;
  /** Potion at or below this percent of health; 0: never. */
  potionAt: number;
  /** A Cleric heals whoever is at or below this percent. */
  healAt: number;
  /** Ticks a Cleric takes to see that somebody is hurt, again after every heal. */
  healReaction: number;
  /** A downed teammate this close gets help. */
  reviveWithin: number;
  /** Teammates closer than this are stepped away from; 0: bots may stand on each other. */
  spread?: number;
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
  },
  practised: {
    notice: 0.9,
    reaction: 15,
    idle: 0,
    skills: [1, 2, 3],
    dodge: true,
    potionAt: 50,
    healAt: 75,
    healReaction: 20,
    reviveWithin: 700,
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

/** What-ifs: numbers changed in memory, to check a recommendation before it is made. */
const VARIANTS: Record<string, () => void> = {
  base: () => {},
  /** Solo and pair packs smaller. */
  smallpacks: () => {
    const swarm = SWARM_PACK as unknown as number[][];
    const heavy = HEAVY_PACK as unknown as number[][];
    swarm[0] = [3, 0];
    swarm[1] = [5, 1];
    heavy[0] = [1, 1];
    heavy[1] = [2, 1];
  },
  /** Enemy damage two thirds. */
  softhits: () => {
    ENEMY_KINDS[1].damage = 6;
    ENEMY_KINDS[2].damage = 7;
    ENEMY_KINDS[3].damage = 11;
  },
  /** Bigger parties meet more and tougher enemies, to see whether that brings risk back. */
  morebig: () => {
    const swarm = SWARM_PACK as unknown as number[][];
    const heavy = HEAVY_PACK as unknown as number[][];
    for (let i = 3; i < 10; i++) {
      swarm[i] = [Math.round(swarm[i]![0]! * 1.3), swarm[i]![1]! + 1];
      heavy[i] = [Math.round(heavy[i]![0]! * 1.3), heavy[i]![1]! + 1];
    }
  },
};

export const SOURCES = ["Mudling", "Puffcap", "Boulderback", "trap"] as const;
type Source = (typeof SOURCES)[number];
const SOURCE_OF: Record<string, Source> = {
  resolveWindup: "Mudling",
  stepShots: "Puffcap",
  charge: "Boulderback",
  stepTraps: "trap",
};

export interface Run {
  outcome: "cleared" | "wiped" | "timeout";
  seconds: number;
  /** Seconds with an enemy alive. */
  fighting: number;
  /** Stretches with an enemy alive, in seconds. */
  fights: number[];
  packs: number;
  packsBeaten: number;
  downs: number;
  revives: number;
  damage: Record<Source, number>;
  /** By class: health lost, times gone down, health given by Clerics. */
  lost: number[];
  fell: number[];
  healed: number;
  potions: number;
  /** Lowest number of heroes on their feet. */
  fewestUp: number;
}

/** Health changes are read where they happen; the caller's name says what did it. */
export function watch(hero: Hero, current: () => Run | undefined): void {
  let health = hero.health;
  Object.defineProperty(hero, "health", {
    enumerable: true,
    get: () => health,
    set: (value: number) => {
      const run = current();
      // On the stairs: whole again, which nobody has healed.
      if (!run) health = value;
      if (!run) return;
      if (value < health) {
        const stack = new Error().stack ?? "";
        const caller = Object.keys(SOURCE_OF).find((name) => stack.includes(`at ${name} `));
        if (!caller) throw new Error(`unknown damage source: ${stack}`);
        run.damage[SOURCE_OF[caller]!] += health - value;
        run.lost[hero.heroClass]! += health - value;
        if (value === 0) {
          run.downs++;
          run.fell[hero.heroClass]!++;
        }
      } else if (health === 0 && value > 0) run.revives++;
      else if (value > health + 1) {
        const stack = new Error().stack ?? "";
        if (/at (cast|stepZones) /.test(stack)) run.healed += value - health;
      }
      health = value;
    },
  });
}

const distance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);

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

const alive = (e: Enemy): boolean =>
  e.health > 0 &&
  // The King behind his shield, and a boss with nobody in its arena.
  !e.immune &&
  e.state !== EnemyState.Dying &&
  e.state !== EnemyState.Asleep;

/** Where to run to when standing in a warning this bot has noticed, if anywhere. */
function escape(world: World, hero: Hero, bot: Bot, profile: Profile): Point | undefined {
  const noticed = (key: string): boolean => {
    let since = bot.seen.get(key);
    if (since === undefined) {
      since = bot.rng.next() < profile.notice ? world.tick : -1;
      bot.seen.set(key, since);
    }
    return since >= 0 && world.tick - since >= profile.reaction;
  };
  const away = (dx: number, dy: number): Point => {
    const length = Math.hypot(dx, dy);
    if (length === 0) return { x: hero.x + 60, y: hero.y };
    return { x: hero.x + (dx / length) * 60, y: hero.y + (dy / length) * 60 };
  };
  for (const shot of world.shots) {
    if (distance(hero, shot) > (shot.radius ?? SHOT_RADIUS) + 4) continue;
    if (noticed(`shot ${shot.id}`)) return away(hero.x - shot.x, hero.y - shot.y);
  }
  for (const enemy of world.enemies) {
    if (enemy.state !== EnemyState.Windup && enemy.state !== EnemyState.Charge) continue;
    const dx = hero.x - enemy.x;
    const dy = hero.y - enemy.y;
    const kind = ENEMY_KINDS[enemy.type as FiendType] as EnemyKind | undefined;
    // One key per attack: the tick it started on.
    const cooldown = kind?.cooldown;
    const start = cooldown ? world.tick - (cooldown - enemy.cooldown) : (world.boss?.step ?? 0);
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

/** One tick of one bot: get off the red shape, help the fallen, fight, or walk on. */
function decide(
  world: World,
  hero: Hero,
  bot: Bot,
  profile: Profile,
  ways: Ways,
  goal: Point | undefined,
  /** Goes before fighting and helping: what the last boss's puzzle wants. */
  errand?: Point,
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

  const kit = CLASSES[hero.heroClass];
  const full = maxHealth(hero);
  // The unarmoured stay by the nearest Warrior, if there is one.
  // Not around the last boss, where they would trample on the plates.
  const friend =
    kit.ranged && !world.boss?.hall
      ? world.heroes
          .filter((h): h is Hero => !!h && h.health > 0 && h.heroClass === HeroClass.Warrior)
          .sort((a, b) => distance(a, hero) - distance(b, hero))[0]
      : undefined;

  let buttons = 0;
  let walkTo: Point | undefined;
  const flee = escape(world, hero, bot, profile);
  const fallen = world.heroes
    .filter((h): h is Hero => h !== undefined && h.health === 0)
    .filter((h) => h.slot === bot.helps || distance(h, hero) <= profile.reviveWithin)
    .sort((a, b) => distance(a, hero) - distance(b, hero))[0];

  bot.helps = fallen?.slot ?? -1;
  if (flee) {
    walkTo = flee;
    if (profile.dodge) buttons |= Button.Dodge;
  } else if (errand) {
    walkTo = errand;
  } else if (fallen) {
    if (distance(hero, fallen) > 36) walkTo = ways.towards(hero, fallen);
  } else if (near && kit.ranged && nearest < KEEP_AWAY) {
    // Back off, and shoot on the way.
    const d = nearest || 1;
    walkTo = { x: hero.x - ((near.x - hero.x) / d) * 60, y: hero.y - ((near.y - hero.y) / d) * 60 };
  } else if (friend && distance(hero, friend) > FOLLOW) {
    walkTo = ways.towards(hero, friend);
  } else if (near && nearest < 320) {
    const reach = kit.ranged ? kit.attack.range - 60 : 30 + near.radius;
    if (nearest > reach) walkTo = ways.towards(hero, near);
  } else if (friend && foes.length > 0) {
    // Stays with the others while they fight out of sight.
  } else if (goal) {
    // Arriving in a loose ring, so the heroes do not stand in one spot.
    const angle = hero.slot * 2.4;
    walkTo =
      distance(hero, goal) > 40
        ? ways.towards(hero, goal)
        : { x: goal.x + Math.cos(angle) * 30, y: goal.y + Math.sin(angle) * 30 };
  }

  let aimX = 0;
  let aimY = 0;
  if (near && nearest < Math.max(200, kit.attack.range)) {
    const d = nearest || 1;
    aimX = (near.x - hero.x) / d;
    aimY = (near.y - hero.y) / d;
    if (nearest <= kit.attack.range + near.radius) buttons |= Button.Attack;
  }

  const ready = (key: 1 | 2 | 3): boolean =>
    profile.skills.includes(key) &&
    hero.skillCooldown[key - 1] === 0 &&
    hero.resource >= kit.skills[key - 1]!.cost;
  const within = (range: number): number => foes.filter((f) => distance(hero, f) <= range).length;
  if (hero.heroClass === HeroClass.Warrior) buttons |= warrior();
  else if (hero.heroClass === HeroClass.Cleric) buttons |= cleric();
  else buttons |= ranger();
  if (hero.health <= (full * profile.potionAt) / 100 && hero.potionCooldown === 0) {
    buttons |= Button.Potion;
  }
  // Hidden to get away: no shot until the wounds have closed, which takes a while.
  if (hero.stealthTicks > 0 && hero.health < full * 0.7) {
    buttons &= ~(Button.Attack | Button.Skill1 | Button.Skill2);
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
    if (ready(1) && within(80) >= 2) return Button.Skill1;
    if (ready(2) && within(90) >= 3) return Button.Skill2;
    return 0;
  }

  function cleric(): number {
    const hurt = world.heroes.filter(
      (h): h is Hero =>
        !!h &&
        h.health > 0 &&
        distance(h, hero) <= 360 &&
        h.health * 100 <= maxHealth(h) * profile.healAt,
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
    return ready(3) && within(70) >= 2 ? Button.Skill3 : 0;
  }

  function ranger(): number {
    if (ready(3) && hero.health < full * 0.3 && within(200) > 0) return Button.Skill3;
    if (ready(1) && near && within(240) >= 2) return Button.Skill1;
    return ready(2) && within(200) >= 3 ? Button.Skill2 : 0;
  }

  // Skills, potion and dodge act on the press: let go for a tick in between.
  const edge = Button.Skill1 | Button.Skill2 | Button.Skill3 | Button.Potion | Button.Dodge;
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
  return { stickX: dx, stickY: dy, buttons, aimX, aimY };
}

/** Classes by slot, repeated. */
export type Party = readonly HeroClassValue[];
export const MIXED: Party = [HeroClass.Warrior, HeroClass.Cleric, HeroClass.Ranger];

export interface Options {
  players: number;
  party?: Party;
  floor: number;
  profile: Profile;
  /** `rush` goes straight for the exit; `full` beats every pack first. */
  route: "full" | "rush";
  /** Heroes per group; each group takes its own packs. Everybody together by default. */
  split?: number;
  /** How deep the floor lies, from 1. */
  level?: number;
  /** The game's default when left out. */
  difficulty?: DifficultyValue;
  /** Give up after this many simulated seconds. */
  limit?: number;
}

const newRun = (room: Room, players: number): Run => ({
  outcome: "timeout",
  seconds: 0,
  fighting: 0,
  fights: [],
  packs: room.packs.length,
  packsBeaten: 0,
  downs: 0,
  revives: 0,
  damage: { Mudling: 0, Puffcap: 0, Boulderback: 0, trap: 0 },
  lost: [0, 0, 0],
  fell: [0, 0, 0],
  healed: 0,
  potions: 0,
  fewestUp: players,
});

export function play(options: Options): Run {
  const { players, party = MIXED, floor, difficulty, level = 1 } = options;
  const room = generateFloor(floor, level);
  const world = createWorld(floor * 1000 + players, room, difficulty);
  world.spawnPacks = true;
  const run = newRun(room, players);
  const bots: Bot[] = [];
  for (let i = 0; i < players; i++) {
    const slot = addHero(world, i, party[i % party.length]);
    catchUp(world, world.heroes[slot]!);
    watch(world.heroes[slot]!, () => run);
    bots.push(newBot(floor * 7919 + players * 131 + i + 1));
  }
  return playFloor(world, bots, run, options);
}

/** All floors one after another with one party: what they win and pick goes down with them. */
export function playRun(options: Omit<Options, "level">): Run[] {
  const { players, party = MIXED, floor, difficulty } = options;
  const world = createWorld(floor * 1000 + players, generateFloor(floor * 100, 1), difficulty);
  world.spawnPacks = true;
  const floors: Run[] = [];
  let run: Run | undefined;
  const bots: Bot[] = [];
  for (let i = 0; i < players; i++) {
    watch(world.heroes[addHero(world, i, party[i % party.length])]!, () => run);
    bots.push(newBot(floor * 7919 + players * 131 + i + 1));
  }
  for (;;) {
    run = newRun(world.room, players);
    floors.push(playFloor(world, bots, run, options));
    if (run.outcome !== "cleared" || world.result !== RunResult.None) return floors;
    run = undefined;
    while (world.clearedTicks > 0) step(world, new Map());
    // No plan in it: one of the three cards.
    for (const bot of bots) pickBoon(world, bots.indexOf(bot), bot.rng.int(0, 2));
    while (world.campTicks > 0) step(world, new Map());
  }
}

function playFloor(world: World, bots: Bot[], run: Run, options: Options): Run {
  const { players, profile, route, split, limit = 2400 } = options;
  const { room } = world;
  const ways = new Ways(room);
  // The last hall has no way on: whoever has nothing to do stands around, off the plates.
  const hall = room.arena && !room.exit ? room.arena : undefined;
  const post = (slot: number): Point => {
    const angle = ((slot + 0.5) * Math.PI * 2) / players;
    return { x: hall!.x + Math.cos(angle) * 225, y: hall!.y + Math.sin(angle) * 225 };
  };
  const size = split ?? players;
  let goals: (Point | undefined)[] = [];
  let spawned = -1;
  let fight = 0;

  const choose = (): void => {
    const open = room.packs.filter((_, i) => !world.packsSpawned[i]);
    const wanted: Point[] = route === "full" ? open : [];
    const taken = new Set<Point>();
    goals = [];
    for (let group = 0; group * size < players; group++) {
      const lead = world.heroes
        .slice(group * size, (group + 1) * size)
        .find((h) => h && h.health > 0);
      if (!lead) continue;
      const free = wanted.filter((p) => !taken.has(p));
      const pick = (free.length > 0 ? free : wanted)
        .map((p) => ({ p, d: ways.length(lead, p) }))
        .sort((a, b) => a.d - b.d)[0]?.p;
      if (pick) taken.add(pick);
      // A pack appears within 360: with none left to find, on to the exit.
      goals[group] = pick ?? room.exit ?? hall;
    }
  };

  const before = new Array<number>(players).fill(0);
  for (let tick = 0; tick < limit * TICK_RATE; tick++) {
    const appeared = world.packsSpawned.filter(Boolean).length;
    if (appeared !== spawned || tick % TICK_RATE === 0) {
      spawned = appeared;
      choose();
    }
    const inputs = new Map<number, HeroInput>();
    for (const hero of world.heroes) {
      if (!hero) continue;
      const group = Math.floor(hero.slot / size);
      // Stragglers and leftovers: with nothing to do at the goal, hunt down what is left.
      let goal = hall ? post(hero.slot) : goals[group];
      if (goal === room.exit) {
        const left = world.enemies.filter(alive);
        if (left.length > 0) {
          goal = left.sort((a, b) => ways.length(hero, a) - ways.length(hero, b))[0];
        }
      }
      const able = world.heroes.filter((h): h is Hero => !!h && h.health > 0);
      const task = hero.health > 0 ? errand(world, hero, able) : undefined;
      const input = decide(world, hero, bots[hero.slot]!, profile, ways, goal, task);
      // Arrived at the open stairs: click them, letting go every other tick.
      const { exit } = room;
      const leaving = goals[group] === exit && world.exitOpen;
      if (leaving && exit && Math.hypot(hero.x - exit.x, hero.y - exit.y) <= STAIR_RADIUS) {
        if (tick % 2 === 0) input.buttons |= Button.Use;
      }
      inputs.set(hero.slot, input);
      before[hero.slot] = hero.potionCooldown;
    }
    step(world, inputs);
    for (const hero of world.heroes) {
      if (hero && hero.potionCooldown > before[hero.slot]!) run.potions++;
    }
    const up = world.heroes.filter((h) => h && h.health > 0).length;
    run.fewestUp = Math.min(run.fewestUp, up);
    if (world.enemies.some(alive)) {
      run.fighting += 1 / TICK_RATE;
      fight += 1 / TICK_RATE;
    } else if (fight > 0) {
      run.fights.push(fight);
      fight = 0;
    }
    run.seconds = (tick + 1) / TICK_RATE;
    if (world.result === RunResult.Won) {
      run.outcome = "cleared";
      break;
    }
    if (world.result === RunResult.Wiped) {
      run.outcome = "wiped";
      break;
    }
    if (world.clearedTicks > 0) {
      run.outcome = "cleared";
      break;
    }
  }
  if (fight > 0) run.fights.push(fight);
  const count = world.packsSpawned.filter(Boolean).length;
  run.packsBeaten = world.enemies.some(alive) ? Math.max(count - 1, 0) : count;
  return run;
}

export const median = (values: number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  if (sorted.length === 0) return 0;
  const middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
};
export const sum = (values: number[]): number => values.reduce((a, b) => a + b, 0);

export function summarise(players: number, runs: Run[]): Record<string, string | number> {
  const cleared = runs.filter((r) => r.outcome === "cleared");
  const heroMinutes = (sum(runs.map((r) => r.seconds)) * players) / 60;
  const damage = SOURCES.map((s) => sum(runs.map((r) => r.damage[s])));
  const total = sum(damage) || 1;
  return {
    players,
    cleared: `${cleared.length}/${runs.length}`,
    wiped: `${runs.filter((r) => r.outcome === "wiped").length}/${runs.length}`,
    timeout: runs.filter((r) => r.outcome === "timeout").length,
    "clear s (median)": Math.round(median(cleared.map((r) => r.seconds))),
    "s before wipe": Math.round(
      median(runs.filter((r) => r.outcome === "wiped").map((r) => r.seconds)),
    ),
    "fighting %": Math.round(
      (100 * sum(runs.map((r) => r.fighting))) / sum(runs.map((r) => r.seconds)),
    ),
    "fight s": Math.round(median(runs.flatMap((r) => r.fights))),
    "packs reached": `${(sum(runs.map((r) => r.packsBeaten)) / runs.length).toFixed(1)}/${(
      sum(runs.map((r) => r.packs)) / runs.length
    ).toFixed(1)}`,
    "dmg/hero/min": Math.round(sum(damage) / heroMinutes),
    "Mud/Puff/Boul/trap %": damage.map((d) => Math.round((100 * d) / total)).join("/"),
    "lost W/C/R per min": [0, 1, 2]
      .map((c) =>
        Math.round((60 * sum(runs.map((r) => r.lost[c]!))) / sum(runs.map((r) => r.seconds))),
      )
      .join("/"),
    "downs W/C/R": [0, 1, 2]
      .map((c) => (sum(runs.map((r) => r.fell[c]!)) / runs.length).toFixed(1))
      .join("/"),
    "healed/min": Math.round(
      (60 * sum(runs.map((r) => r.healed))) / sum(runs.map((r) => r.seconds)),
    ),
    "downs/run": Number((sum(runs.map((r) => r.downs)) / runs.length).toFixed(1)),
    "revives/run": Number((sum(runs.map((r) => r.revives)) / runs.length).toFixed(1)),
    "potions/hero": Number((sum(runs.map((r) => r.potions)) / runs.length / players).toFixed(1)),
  };
}

function main(): void {
  const args = process.argv.slice(2);
  const arg = (name: string, fallback: string): string => {
    const at = args.indexOf(`--${name}`);
    return at >= 0 ? args[at + 1]! : fallback;
  };
  const list = (name: string, fallback: string): string[] => arg(name, fallback).split(",");
  const sizes = list("sizes", "1,2,4,7,10").map(Number);
  const floors = list("seeds", "1,2,3,4,5,6").map(Number);
  const profiles = list("profiles", "new,casual,practised");
  const route = arg("route", "full") as "full" | "rush";
  const variant = arg("variant", "base");
  const split = Number(arg("split", "0")) || undefined;
  const levels = list("levels", "1").map(Number);
  const letters = arg("party", "wcr");
  const party = [...letters].map((letter): HeroClassValue => {
    const found = "wcr".indexOf(letter);
    if (found < 0) throw new Error(`unknown class ${letter}`);
    return found as HeroClassValue;
  });
  const difficulty = arg("difficulty", "relaxed") as DifficultyValue;
  if (!Object.values(Difficulty).includes(difficulty)) throw new Error(`unknown ${difficulty}`);
  if (!VARIANTS[variant]) throw new Error(`unknown variant ${variant}`);
  VARIANTS[variant]();
  console.log(
    `floor seeds ${floors.join(",")}; route ${route}; variant ${variant}; ` +
      `split ${split ?? "none"}; difficulty ${difficulty}; party ${letters}`,
  );
  for (const name of profiles) {
    const profile = PROFILES[name];
    if (!profile) throw new Error(`unknown profile ${name}`);
    console.log(`\nbots: ${name}`);
    for (const players of sizes) {
      for (const level of levels) {
        const runs = floors.map((floor) =>
          play({ players, party, floor, level, profile, route, split, difficulty }),
        );
        console.log(JSON.stringify({ level, ...summarise(players, runs) }));
      }
    }
  }
}

if (process.argv[1]?.endsWith("balance.ts")) main();
