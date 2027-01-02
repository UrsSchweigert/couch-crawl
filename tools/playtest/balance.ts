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
import { HeroClass, type HeroClassValue } from "@couch-crawl/protocol";
import {
  Ailment,
  Difficulty,
  ENEMY_KINDS,
  EnemyState,
  HEAVY_PACK,
  HeroWays,
  RunResult,
  SWARM_PACK,
  TICK_RATE,
  addHero,
  FIRST_STAFF,
  favourDone,
  foundCount,
  catchUp,
  freed,
  createWorld,
  ALL_SECRETS,
  doneShopping,
  generateFloor,
  intervene,
  isBoss,
  pickBoon,
  standIn,
  step,
  type DifficultyValue,
  type Enemy,
  type Hero,
  type Room,
  type SecretKind,
  type World,
} from "@couch-crawl/sim";
import {
  FloorPlan,
  PROFILES,
  alive,
  botPicks,
  botShops,
  distance,
  guard,
  nearest,
  newBot,
  partyOf,
  type Bot,
  type PlanOptions,
} from "./bots";
import { bossAwake } from "./secretBots";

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

export const SOURCES = [
  "Mudling",
  "Puffcap",
  "Boulderback",
  "trap",
  "burrs",
  "poison",
  "bell",
] as const;
type Source = (typeof SOURCES)[number];
const SOURCE_OF: Record<string, Source> = {
  resolveWindup: "Mudling",
  // Before the shots: the bell falls among them.
  bellFalls: "bell",
  bite: "burrs",
  poison: "poison",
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
  /** Falls by what the hero was up against: by elite pack met here, and to the rest. */
  fallsTo: { elite: number[]; pack: number; boss: number };
  /** By `Ailment`, how often a hero got it, and how often poison went to a Warrior. */
  ailed: number[];
  poisoned: number;
  /** How often the lead has weakened the boss. */
  interventions: number;
  /** Most packs with a living fiend at the same time. */
  together: number;
  /** Lowest number of heroes on their feet. */
  fewestUp: number;
  /** Gold from barrels, crates and gear nobody needed; and what the camp after it cost. */
  gold: { found: number; gear: number; spent: number };
  /** Percent of the barrels and crates broken. */
  broken: number;
  /** The wares bought in the camp after this floor. */
  bought: number[];
  /** Of the dungeon, from 1. */
  level: number;
  /** What was done of each by the end of the last visit; steps and favours: of the King's Staff. */
  quests: [prisoners: number, doors: number, steps: number, favours: number];
  /** The floor's secret: whether it was found here, and the seconds the bots gave to it. */
  secret: { kind: SecretKind | undefined; found: boolean; seconds: number };
  /** Seconds with the boss awake, and how many times as tough it was at first; 0: never woken. */
  boss: { seconds: number; tough: number };
  /** Shrines there were and that were taken, and the share of hero time under one, in seconds. */
  shrines: { stood: number; taken: number; seconds: number };
  /** As the party left the floor: the rarity in every slot by hero, and the gold in the pot. */
  end: { gear: number[][]; gold: number };
}

/** Gold is counted where it comes in; what is swept up on the stairs belongs to the floor left. */
export function watchGold(world: World, current: () => Run): void {
  let gold = world.gold;
  Object.defineProperty(world, "gold", {
    enumerable: true,
    get: () => gold,
    set: (value: number) => {
      const { gold: count } = current();
      if (value < gold) count.spent += gold - value;
      else if ((new Error().stack ?? "").includes("at takeGear ")) count.gear += value - gold;
      else count.found += value - gold;
      gold = value;
    },
  });
}

/** Health changes are read where they happen; the caller's name says what did it. */
export function watch(
  hero: Hero,
  current: () => Run | undefined,
  /** Told of every fall. */
  fell: () => void = () => {},
): void {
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
          fell();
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

/** Which pack every fiend came with; whom a boss calls has none. */
const packs = new WeakMap<World, WeakMap<Enemy, { pack: number; elite: boolean }>>();

/** Fiends that are new since the last tick belong to the pack that has just appeared. */
function sortFiends(world: World, run: Run, before: readonly boolean[]): void {
  const of = packs.get(world) ?? new WeakMap<Enemy, { pack: number; elite: boolean }>();
  packs.set(world, of);
  world.packsSpawned.forEach((spawned, i) => {
    if (!spawned || before[i]) return;
    const { x, y, elite } = world.room.packs[i]!;
    // Several can appear in one tick: each fiend is of the nearest one.
    for (const e of world.enemies) {
      if (isBoss(e.type) || distance(e, { x, y }) > 130) continue;
      if (e.state === EnemyState.Spawning && !of.has(e)) of.set(e, { pack: i, elite: !!elite });
    }
    if (elite) run.fallsTo.elite[i] ??= 0;
  });
}

/** A fall counts to the pack of the nearest fiend, and to the boss while it is awake. */
export function countFall(world: World, hero: Hero, run: Run): void {
  if (bossAwake(world)) {
    run.fallsTo.boss++;
    return;
  }
  const by = nearest(
    hero,
    world.enemies.filter((e) => !isBoss(e.type)),
  );
  const from = by && packs.get(world)?.get(by);
  if (from?.elite) run.fallsTo.elite[from.pack] = (run.fallsTo.elite[from.pack] ?? 0) + 1;
  else run.fallsTo.pack++;
}

/** Classes by slot, repeated. */
export type Party = readonly HeroClassValue[];
export const MIXED: Party = [HeroClass.Warrior, HeroClass.Cleric, HeroClass.Ranger];

export interface Options extends PlanOptions {
  party?: Party;
  floor: number;
  /** How deep the floor lies, from 1. */
  level?: number;
  /** The game's default when left out. */
  difficulty?: DifficultyValue;
  /** Give up after this many simulated seconds. */
  limit?: number;
  /** The last one standing takes no damage, so that every run is seen to its end. */
  safe?: boolean;
  /** Buy at the merchant's (whole runs only). */
  shop?: boolean;
  /** The most damage at every choice: boons, and weapons first at the merchant's. */
  damage?: boolean;
  /**
   * The lead weakens a boss when half of the party is down, and again ten seconds later or after
   * that if it is so then.
   */
  lead?: boolean;
  /** Only the first hero is a player's; the computer plays the others, as in the app. */
  healers?: boolean;
  /** Stop after this floor (whole runs only). */
  floors?: number;
  /** One bit for each quest (whole runs only); the bots do them with `seek`. */
  quests?: number;
  /**
   * Which floor secrets count as found, all unless said. It stays at that, also when a bot solves
   * one by accident; with `hunt` it is where they start from, and what they solve counts.
   */
  secrets?: number;
  /** Which of the things in docs/specs/ailments.md are about (`Hazard`), all unless said. */
  hazards?: number;
}

export type RunOptions = Omit<Options, "level">;

export const newRun = (room: Room, players: number): Run => ({
  outcome: "timeout",
  seconds: 0,
  fighting: 0,
  fights: [],
  packs: room.packs.length,
  packsBeaten: 0,
  downs: 0,
  revives: 0,
  damage: { Mudling: 0, Puffcap: 0, Boulderback: 0, trap: 0, burrs: 0, poison: 0, bell: 0 },
  lost: [0, 0, 0, 0, 0],
  fell: [0, 0, 0, 0, 0],
  healed: 0,
  potions: 0,
  fallsTo: { elite: [], pack: 0, boss: 0 },
  ailed: [0, 0, 0, 0, 0],
  poisoned: 0,
  together: 0,
  interventions: 0,
  fewestUp: players,
  gold: { found: 0, gear: 0, spent: 0 },
  broken: 0,
  bought: [],
  level: room.level ?? 1,
  quests: [0, 0, 0, 0],
  secret: { kind: room.secret?.kind, found: false, seconds: 0 },
  boss: { seconds: 0, tough: 0 },
  shrines: { stood: 0, taken: 0, seconds: 0 },
  end: { gear: [], gold: 0 },
});

/** What counts as found of the floor secrets, for good unless the bots look for them. */
function setFound(world: World, { hunt, secrets = hunt ? 0 : ALL_SECRETS }: Options | RunOptions) {
  world.found = secrets;
  if (!hunt) Object.defineProperty(world, "found", { get: () => secrets, set: () => {} });
}

export function play(options: Options): Run {
  const { players, party = MIXED, floor, difficulty, level = 1 } = options;
  const room = generateFloor(floor, level);
  const world = createWorld(floor * 1000 + players, room, difficulty);
  world.spawnPacks = true;
  world.hazards = options.hazards ?? world.hazards;
  setFound(world, options);
  const run = newRun(room, players);
  watchGold(world, () => run);
  const bots: Bot[] = [];
  for (let i = 0; i < players; i++) {
    const slot = addHero(world, i, party[i % party.length]);
    catchUp(world, world.heroes[slot]!);
    watch(
      world.heroes[slot]!,
      () => run,
      () => countFall(world, world.heroes[slot]!, run),
    );
    bots.push(newBot(floor * 7919 + players * 131 + i + 1));
  }
  return playFloor(world, bots, run, options);
}

/** In the camp: a boon for everybody, what the merchant has, and on. What was bought is given back. */
export function camp(world: World, bots: Bot[], { damage, shop }: RunOptions): number[] {
  // No plan in it: one of the three cards, unless they go for damage.
  for (const [slot, bot] of bots.entries()) {
    const any = bot.rng.int(0, 2);
    pickBoon(world, slot, botPicks(world.heroes[slot]!, any, !!damage));
  }
  if (shop) while (botShops(world, damage));
  const bought = world.campTicks > 0 ? world.bought.map(({ ware }) => ware) : [];
  for (const bot of bots) doneShopping(world, bots.indexOf(bot));
  while (world.campTicks > 0) step(world, new Map());
  return bought;
}

/**
 * All floors one after another with one party: what they win and pick goes down with them. `ended` gets
 * the world as it is when the run is over.
 */
export function playRun(options: RunOptions, ended?: (world: World) => void): Run[] {
  const { players, party = MIXED, floor, difficulty } = options;
  const world = createWorld(floor * 1000 + players, generateFloor(floor * 100, 1), difficulty);
  world.spawnPacks = true;
  world.quests = options.quests ?? 0;
  world.hazards = options.hazards ?? world.hazards;
  setFound(world, options);
  const floors: Run[] = [];
  let run: Run | undefined;
  let last: Run | undefined;
  watchGold(world, () => last!);
  const bots: Bot[] = [];
  for (let i = 0; i < players; i++) {
    const hero = world.heroes[addHero(world, i, party[i % party.length])]!;
    watch(
      hero,
      () => run,
      () => countFall(world, hero, run!),
    );
    bots.push(newBot(floor * 7919 + players * 131 + i + 1));
  }
  for (;;) {
    // Back up for a door: the same floor again, and what it takes adds up.
    const { level } = world.room;
    run = floors.find((f) => f.level === level);
    if (!run) floors.push((run = newRun(world.room, players)));
    last = run;
    playFloor(world, bots, run, options);
    if (run.outcome !== "cleared" || world.result !== RunResult.None || level === options.floors) {
      ended?.(world);
      return floors;
    }
    run = undefined;
    while (world.clearedTicks > 0) step(world, new Map());
    last.bought.push(...camp(world, bots, options));
  }
}

export function playFloor(world: World, bots: Bot[], run: Run, options: Options): Run {
  const { players, limit = 3600 } = options;
  const plan = new FloorPlan(world, bots, options);
  const ways = new HeroWays();
  let fight = 0;
  const { seconds } = run;
  const had = foundCount(world.found);

  const before = new Array<number>(players).fill(0);
  const ill = new Array<number>(players).fill(Ailment.None);
  let appeared = world.packsSpawned.map(() => false);
  let called = -Infinity;
  for (let tick = 0; tick < limit * TICK_RATE; tick++) {
    if (options.safe) guard(world);
    const inputs = plan.inputs();
    for (const hero of options.healers ? world.heroes.slice(1) : []) {
      if (!hero) continue;
      hero.away = hero.bot = hero.helper = true;
      inputs.set(hero.slot, standIn(world, hero, ways));
    }
    for (const hero of world.heroes) if (hero) before[hero.slot] = hero.potionCooldown;
    step(world, inputs);
    // On the stairs the packs are already the next floor's.
    if (world.room.level === run.level) {
      sortFiends(world, run, appeared);
      appeared = [...world.packsSpawned];
      const about = world.enemies.filter(alive).map((e) => packs.get(world)?.get(e)?.pack);
      run.together = Math.max(run.together, new Set(about.filter((p) => p !== undefined)).size);
    }
    for (const hero of world.heroes) {
      if (!hero) continue;
      if (hero.potionCooldown > before[hero.slot]!) run.potions++;
      if (hero.ailment !== ill[hero.slot]) {
        run.ailed[hero.ailment]!++;
        if (hero.ailment === Ailment.Poisoned && hero.heroClass === HeroClass.Warrior) {
          run.poisoned++;
        }
      }
      ill[hero.slot] = hero.ailment;
    }
    const up = world.heroes.filter((h) => h && h.health > 0).length;
    if (options.lead && bossAwake(world) && up * 2 <= players && tick - called >= 10 * TICK_RATE) {
      if (intervene(world)) {
        run.interventions++;
        called = tick;
      }
    }
    run.fewestUp = Math.min(run.fewestUp, up);
    if (bossAwake(world)) {
      run.boss.seconds += 1 / TICK_RATE;
      run.boss.tough ||= world.bosses[0]?.tough ?? 0;
    }
    run.shrines.seconds += world.heroes.filter((h) => h && h.shrineTicks > 0).length / TICK_RATE;
    if (world.enemies.some(alive)) {
      run.fighting += 1 / TICK_RATE;
      fight += 1 / TICK_RATE;
    } else if (fight > 0) {
      run.fights.push(fight);
      fight = 0;
    }
    run.seconds = seconds + (tick + 1) / TICK_RATE;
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
  run.secret.found ||= foundCount(world.found) > had;
  run.secret.seconds += plan.secretTicks / TICK_RATE;
  // On the stairs the world may be on the next floor already; the run knows which one this was.
  run.shrines.stood = world.shrineStood[run.level] ?? 0;
  run.shrines.taken = foundCount(world.shrineUsed[run.level] ?? 0);
  const [cages, doors, ...staff] = world.questDone;
  const favours = staff.filter((mask, i) => favourDone(FIRST_STAFF + i, mask)).length;
  run.quests = [freed(cages), foundCount(doors), sum(staff.map(foundCount)), favours];
  run.broken = (100 * world.broken.filter(Boolean).length) / (world.broken.length || 1);
  const count = world.packsSpawned.filter(Boolean).length;
  run.packsBeaten = world.enemies.some(alive) ? Math.max(count - 1, 0) : count;
  run.end = {
    gear: world.heroes.flatMap((h) => (h ? [[...h.gear]] : [])),
    gold: world.gold,
  };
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
    "Mud/Puff/Boul/trap/burrs/poison/bell %": damage
      .map((d) => Math.round((100 * d) / total))
      .join("/"),
    "lost W/C/R/B/D per min": [0, 1, 2, 3, 4]
      .map((c) =>
        Math.round((60 * sum(runs.map((r) => r.lost[c]!))) / sum(runs.map((r) => r.seconds))),
      )
      .join("/"),
    "downs W/C/R/B/D": [0, 1, 2, 3, 4]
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
  const party = partyOf(letters);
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
