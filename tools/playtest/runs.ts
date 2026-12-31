/**
 * Whole runs: one party of bots plays floor 1 to the last boss, with the boons it picks and the
 * gear it finds, until it wins or everybody is down. Deterministic, and spread over the cores.
 *
 *   npx tsx tools/playtest/runs.ts [--runs 20] [--sizes 6] [--party wcr] [--profiles casual]
 *       [--route full|rush] [--difficulty relaxed|normal] [--jobs 6] [--safe] [--shop] [--loot 40]
 *       [--quests fifty,doors,staff] [--seek] [--secrets all|some|none|seek] [--shrines on|off]
 *       [--hazards all|none|burrs,snuffed,bell,poison,confuse] [--damage] [--lead]
 *       [--floors 10] [--first 1] [--brief] [--set '{"ELITE_POWER":[...]}']
 *
 * `--safe`: the last one standing takes no damage, so that every run gets to the end.
 * `--shop`: the bots buy at the camp merchant's. `--loot`: percent of the barrels they go for.
 *
 * `--quests`: which quests are on, `staff` for all four of the King's Staff or each by its name; `--seek`: the bots do them, and go back up for a door.
 *
 * `--secrets`: how many floor secrets count as found, and so how tough the bosses are: all (as
 * without secrets), some (one a place) or none. That stays as it is. With seek they start with none
 * and the bots solve each floor's once its packs are done, before the boss and the stairs.
 *
 * `--shrines on`: they take the shrines they come within 200 of. Off unless said, as in the numbers
 * before 2026-12-23.
 *
 * `--hazards`: which of the things in docs/specs/ailments.md are about, to measure each one's share.
 *
 * `--damage`: they take the most damage at every choice (use it with `--shop --loot 40`). `--lead`:
 * the team lead's divine intervention when half of the party is down at a boss. `--floors`: stop
 * after so many. `--first`: the first seed. `--brief`: no table by floor. `--set`: other numbers in memory, never in the game:
 * PACK_POWER, NO_CLERIC_POWER, NO_CLERIC_BOSS, ELITE_POWER, ELITE_PACK_POWER, ELITE_PARTY_POWER, ELITE_HEALTH,
 * FLOOR_DAMAGE, FLOOR_HEALTH, and BOSS_DAMAGE and BOSS_HEALTH as percent for the four bosses;
 * `"BOSS_ALONE":[0]` as percent of what a boss heals against one hero, who can else beat none.
 *
 * `--shard 2/16`: only every 16th run, from the second on, for the workflow balance.yml. `--out`:
 * write the runs to a file, each as soon as it is finished, and print no table. `--minutes`: stop after so long by the clock and
 * leave out what is not finished. `--merge <directory>`: the table of all the files there.
 *
 * The bots and what they can and cannot do: bots.ts and docs/playtests/m1-balance.md.
 */
import { fork, type ChildProcess } from "node:child_process";
import { readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { HeroClassValue } from "@couch-crawl/protocol";
import {
  ALL_HAZARDS,
  BOSSES,
  ELITE_HEALTH,
  ELITE_PACK_POWER,
  ELITE_PARTY_POWER,
  ELITE_POWER,
  FLOOR_DAMAGE,
  FLOOR_HEALTH,
  Hazard,
  NO_CLERIC_POWER,
  NO_CLERIC_BOSS,
  PACK_SIGHT,
  PACK_POWER,
  PRISONERS,
  questMask,
  type DifficultyValue,
} from "@couch-crawl/sim";
import { median, playRun, sum, type Run } from "./balance";
import { PROFILES } from "./bots";
import { measured, mergeShards, shardOf, type ShardFile } from "./shards";

interface Job {
  size: number;
  party: string;
  profile: string;
  seed: number;
  route: "full" | "rush";
  difficulty: DifficultyValue;
  safe: boolean;
  shop: boolean;
  loot: number;
  quests: number;
  seek: boolean;
  secrets: number | undefined;
  hunt: boolean;
  shrines: boolean;
  hazards: number;
  damage: boolean;
  lead: boolean;
  floors: number;
}

/** What `--set` changes. Every worker does it for itself. */
function setNumbers(json: string): void {
  const tables: Record<string, readonly number[]> = {
    PACK_SIGHT,
    PACK_POWER,
    NO_CLERIC_POWER,
    NO_CLERIC_BOSS,
    ELITE_POWER,
    ELITE_PACK_POWER,
    ELITE_PARTY_POWER,
    ELITE_HEALTH,
    FLOOR_DAMAGE,
    FLOOR_HEALTH,
  };
  for (const [name, values] of Object.entries(JSON.parse(json) as Record<string, number[]>)) {
    if (name === "BOSS_DAMAGE" || name === "BOSS_HEALTH") {
      values.forEach((percent, i) => {
        const kind = BOSSES[10 + i]!;
        if (name === "BOSS_HEALTH") kind.health = Math.round((kind.health * percent) / 100);
        else for (const move of kind.cycle) move.damage = (move.damage * percent) / 100;
      });
    } else if (name === "BOSS_ALONE") {
      for (const kind of Object.values(BOSSES)) kind.healsAlone *= (values[0] ?? 100) / 100;
    } else if (tables[name]) Object.assign(tables[name], values);
    else throw new Error(`--set does not know ${name}`);
  }
}

const simulate = (job: Job): Run[] =>
  playRun({
    players: job.size,
    party: [...job.party].map((letter) => "wcr".indexOf(letter) as HeroClassValue),
    floor: job.seed,
    profile: PROFILES[job.profile]!,
    route: job.route,
    difficulty: job.difficulty,
    safe: job.safe,
    shop: job.shop,
    loot: job.loot,
    quests: job.quests,
    seek: job.seek,
    secrets: job.secrets,
    hunt: job.hunt,
    shrines: job.shrines,
    hazards: job.hazards,
    damage: job.damage,
    lead: job.lead,
    floors: job.floors,
  });

/** Falls by what the party was up against, by place; the last hall is the boss's alone. */
function reportFalls(runs: Run[][], warriors: number): void {
  const rows = ["floor 1", "2 to 3", "4 to 6", "7 to 9", "10"].map((name, i) => {
    const [from, to] = [
      [1, 1],
      [2, 3],
      [4, 6],
      [7, 9],
      [10, 10],
    ][i]!;
    const here = runs.flat().filter((f) => f.level >= from! && f.level <= to!);
    // Packs that never appeared are holes in the list.
    const elite = here.flatMap((f) => f.fallsTo.elite.filter((n) => typeof n === "number"));
    const each = (n: number, of: number): number => Number((n / Math.max(of, 1)).toFixed(2));
    const ordinary = sum(here.map((f) => f.packs)) - elite.length;
    return {
      floors: name,
      "falls per elite pack": each(sum(elite), elite.length),
      "with 1+ %": Math.round(100 * each(elite.filter((n) => n > 0).length, elite.length)),
      "with 2+ %": Math.round(100 * each(elite.filter((n) => n > 1).length, elite.length)),
      "falls per ordinary pack": each(sum(here.map((f) => f.fallsTo.pack)), ordinary),
      "a floor: elite": each(sum(elite), here.length),
      ordinary: each(sum(here.map((f) => f.fallsTo.pack)), here.length),
      boss: each(sum(here.map((f) => f.fallsTo.boss)), here.length),
      "packs at once": each(sum(here.map((f) => f.together)), here.length),
      "burrs/dark/confused/poison": [1, 2, 3, 4]
        .map((ailment) => each(sum(here.map((f) => f.ailed[ailment]!)), here.length).toFixed(1))
        .join("/"),
      "poison a Warrior/min": each(
        sum(here.map((f) => f.poisoned)),
        (sum(here.map((f) => f.seconds)) / 60) * warriors,
      ),
    };
  });
  console.table(rows);
}

/** Gear and gold of the runs that got to floor 10, as they ended. */
function reportEnd(runs: Run[][]): void {
  const deep = runs.filter((r) => r.some((f) => f.level === 10));
  const gear = deep.flatMap((r) => r.at(-1)!.end.gear);
  const share = (n: number, of: number): number => Math.round((100 * n) / Math.max(of, 1));
  const slots = gear.flat();
  const mean = (values: number[]): number => sum(values) / Math.max(values.length, 1);
  const gold = (of: (f: Run) => number): number =>
    Math.round(mean(deep.map((r) => sum(r.map(of)))));
  console.log(
    `at the end of the ${deep.length} runs that reached floor 10: mean rarity ${mean(slots).toFixed(2)} of 5, ` +
      `legendary ${share(slots.filter((n) => n === 5).length, slots.length)}% of slots, ` +
      `all three for ${share(gear.filter((g) => g.every((n) => n === 5)).length, gear.length)}% of heroes, ` +
      `weakest slot ${mean(gear.map((g) => Math.min(...g))).toFixed(2)}; ` +
      `gold earned ${gold((f) => f.gold.found + f.gold.gear)}, spent ${gold((f) => f.gold.spent)}, ` +
      `left ${Math.round(mean(deep.map((r) => r.at(-1)!.end.gold)))}`,
  );
}

function report(
  title: string,
  size: number,
  runs: Run[][],
  brief: boolean,
  warriors: number,
  last: number,
): void {
  const through = (r: Run[]): boolean => r.length === last && r[last - 1]!.outcome === "cleared";
  const won = runs.filter(through).length;
  const lost = runs.filter((r) => r.at(-1)!.outcome === "wiped").length;
  const length = (r: Run[]): number => sum(r.map((f) => f.seconds)) / 60;
  const minutes = median(runs.map(length));
  const whole = runs.filter(through).map(length);
  console.log(
    `\n${title}: ${last < 10 ? `got through floor ${last}` : "won"} ${won}/${runs.length}, wiped ${lost}, stuck ${runs.filter((r) => r.at(-1)!.outcome === "timeout").length}, ` +
      `median ${Math.round(minutes)} min, of those won ${Math.round(median(whole))} min`,
  );
  const wipes = Array.from({ length: 10 }, (_, i) =>
    runs.filter((r) => r.length === i + 1 && r[i]!.outcome === "wiped"),
  );
  console.log(`wiped by floor, 1 to 10: ${wipes.map((r) => r.length).join(" ")}`);
  const early = wipes.flat().filter((r) => length(r) <= 60).length;
  console.log(`wiped within the first 60 min: ${early}`);
  const calls = runs.map((r) => sum(r.map((f) => f.interventions)));
  if (sum(calls) > 0) console.log(`interventions a run: ${(sum(calls) / runs.length).toFixed(1)}`);
  const staff = runs.map((r) => r.at(-1)!.quests.slice(2));
  if (sum(staff.map(([steps]) => steps!)) > 0) {
    console.log(`King's Staff, steps/favours by run: ${staff.map((s) => s.join("/")).join(" ")}`);
  }
  reportEnd(runs);
  reportFalls(runs, warriors);
  if (brief) return;
  console.table(
    Array.from({ length: 10 }, (_, i) => {
      const here = runs.flatMap((r) => (r[i] ? [r[i]] : []));
      const each = (of: (f: Run) => number): number =>
        Number((sum(here.map(of)) / Math.max(here.length, 1)).toFixed(1));
      const seconds = sum(here.map((f) => f.seconds)) / 60 || 1;
      return {
        floor: i + 1,
        reached: here.length,
        wiped: here.filter((f) => f.outcome === "wiped").length,
        "downs W/C/R": [0, 1, 2].map((c) => each((f) => f.fell[c]!)).join(" / "),
        downs: each((f) => f.downs),
        "with downs %": Math.round(
          (100 * here.filter((f) => f.downs > 0).length) / Math.max(here.length, 1),
        ),
        revives: each((f) => f.revives),
        potions: each((f) => f.potions),
        "lost/min": Math.round(sum(here.flatMap((f) => f.lost)) / seconds),
        "healed/min": Math.round(sum(here.map((f) => f.healed)) / seconds),
        minutes: Number((median(here.map((f) => f.seconds)) / 60).toFixed(1)),
        "gold found/gear": `${Math.round(each((f) => f.gold.found))}/${Math.round(each((f) => f.gold.gear))}`,
        "broken %": Math.round(each((f) => f.broken)),
        spent: Math.round(each((f) => f.gold.spent)),
        "soup/wick/polish %": [0, 1, 2]
          .map((ware) => here.filter((f) => f.bought.includes(ware)).length)
          .map((camps) => Math.round((100 * camps) / Math.max(here.length, 1)))
          .join("/"),
      };
    }),
  );
  const { found, gear, spent } = Object.fromEntries(
    (["found", "gear", "spent"] as const).map((of) => [
      of,
      Math.round(sum(runs.flat().map((f) => f.gold[of])) / runs.length),
    ]),
  );
  const ends = runs.map((r) => r.at(-1)!.quests);
  if (ends.some(([prisoners, doors]) => prisoners + doors > 0)) {
    console.log(
      `freed by run: ${ends.map(([n]) => n).join(" ")}; doors: ${ends.map(([, n]) => n).join(" ")}; ` +
        `both finished ${ends.filter(([n, d]) => n === PRISONERS && d === 3).length}/${ends.length}`,
    );
  }
  const bosses = [3, 6, 9, 10].map((level) => {
    const fights = runs.flatMap((r) => r.filter((f) => f.level === level && f.boss.seconds > 0));
    const beaten = fights.filter((f) => f.outcome === "cleared");
    const minutes = median(beaten.map((f) => f.boss.seconds / 60)).toFixed(1);
    const tough = sum(fights.map((f) => f.boss.tough)) / Math.max(fights.length, 1);
    return `floor ${level} ${minutes} (x${tough.toFixed(1)}, ${beaten.length}/${fights.length} beaten)`;
  });
  console.log(`boss fights, median min of those beaten: ${bosses.join("; ")}`);
  const floors = runs.flat();
  const sought = floors.filter((f) => f.secret.seconds > 0);
  if (sought.length > 0) {
    const kinds = ["wall", "stones", "lamps", "barrels"].map((kind) => {
      const own = sought.filter((f) => f.secret.kind === kind);
      const found = own.filter((f) => f.secret.found);
      return `${kind} ${found.length}/${own.length} in ${Math.round(median(found.map((f) => f.secret.seconds)))} s`;
    });
    const each = runs.map((r) => r.filter((f) => f.secret.found).length);
    const floorsWith = floors.filter((f) => f.secret.kind).length;
    const all = floors.filter((f) => f.secret.found).length;
    console.log(
      `secrets found on ${all}/${floorsWith} floors reached; looked for: ${kinds.join(", ")}; by run: ${each.join(" ")}`,
    );
  }
  const taken = sum(floors.map((f) => f.shrines.taken));
  if (taken > 0) {
    const stood = sum(floors.map((f) => f.shrines.stood));
    const time = sum(floors.map((f) => f.shrines.seconds)) / sum(floors.map((f) => f.seconds));
    console.log(
      `shrines taken ${taken}/${stood}; share of hero time under one ${Math.round((100 * time) / size)}%`,
    );
  }
  console.log(`gold a run: ${found} found, ${gear} for gear, ${spent} spent`);
}

/** One a place: those of floors 1, 4 and 7. */
const SECRETS: Record<string, number> = { all: 511, some: 0b1001001, none: 0, seek: 0 };

const valueOf = (args: string[], name: string, fallback: string): string => {
  const at = args.indexOf(`--${name}`);
  return at >= 0 ? args[at + 1]! : fallback;
};

/** The runs that the arguments ask for, by party. */
function plan(args: string[]): Job[][] {
  const arg = (name: string, fallback: string): string => valueOf(args, name, fallback);
  const whole = (name: string, fallback: string, least: number, most: number): number => {
    const value = Number(arg(name, fallback));
    if (Number.isInteger(value) && value >= least && value <= most) return value;
    throw new Error(`--${name} takes a whole number from ${least} to ${most}`);
  };
  const ids = arg("quests", "").split(",");
  const quests = questMask(ids);
  const found = arg("secrets", "all");
  const secrets = SECRETS[found];
  if (secrets === undefined) throw new Error("--secrets takes all, some, none or seek");
  const shrines = arg("shrines", "off");
  if (shrines !== "on" && shrines !== "off") throw new Error("--shrines takes on or off");
  const about = arg("hazards", "all");
  const HAZARDS: Record<string, number> = {
    ...{ all: ALL_HAZARDS, none: 0 },
    ...{ burrs: Hazard.Burrs, snuffed: Hazard.Snuffed, bell: Hazard.Bell },
    ...{ poison: Hazard.Poison, confuse: Hazard.Confuse },
  };
  const hazards = about.split(",").reduce((mask, name) => {
    const bit = HAZARDS[name];
    if (bit === undefined)
      throw new Error("--hazards takes all, none or burrs,snuffed,bell,poison,confuse");
    return mask | bit;
  }, 0);
  const runs = whole("runs", "20", 1, 10000);
  const first = whole("first", "1", 1, 1e6);
  const floors = whole("floors", "10", 1, 10);
  const difficulty = arg("difficulty", "relaxed");
  if (difficulty !== "relaxed" && difficulty !== "normal")
    throw new Error("--difficulty takes relaxed or normal");
  const groups: Job[][] = [];
  for (const profile of arg("profiles", "casual").split(",")) {
    if (!PROFILES[profile]) throw new Error(`unknown profile ${profile}`);
    for (const party of arg("party", "wcr").split(",")) {
      if (!/^[wcr]+$/.test(party)) throw new Error(`unknown party ${party}`);
      for (const size of arg("sizes", "6").split(",").map(Number)) {
        if (!Number.isInteger(size) || size < 1 || size > 10)
          throw new Error("--sizes takes 1 to 10");
        groups.push(
          Array.from({ length: runs }, (_, i) => ({
            size,
            party,
            profile,
            seed: first + i,
            route: arg("route", "full") as Job["route"],
            difficulty,
            safe: args.includes("--safe"),
            shop: args.includes("--shop"),
            loot: Number(arg("loot", "0")),
            quests,
            seek: args.includes("--seek"),
            secrets,
            hunt: found === "seek",
            shrines: shrines === "on",
            hazards,
            damage: args.includes("--damage"),
            lead: args.includes("--lead"),
            floors,
          })),
        );
      }
    }
  }
  return groups;
}

/** Plays them on several cores. What is not finished after `minutes` is missing from the result. */
async function playAll(
  jobs: Job[],
  workers: number,
  set: string,
  minutes: number,
  finished: (results: Map<Job, Run[]>) => void,
): Promise<{ results: Map<Job, Run[]>; failed?: unknown }> {
  const results = new Map<Job, Run[]>();
  const children: ChildProcess[] = [];
  let next = 0;
  let late = false;
  const timer = setTimeout(() => {
    late = true;
    // Also one that hangs in the middle of a run.
    for (const child of children) child.kill("SIGKILL");
  }, minutes * 60_000);
  const worker = (): Promise<void> =>
    new Promise((done, fail) => {
      const child = fork(process.argv[1]!, ["--worker", "--set", set]);
      children.push(child);
      let job: Job | undefined;
      const more = (): void => {
        job = jobs[next++];
        if (job) child.send(job);
        else child.disconnect();
      };
      child.on("message", (runs: Run[]) => {
        results.set(job!, runs);
        finished(results);
        if (results.size % 8 === 0) console.error(`${results.size} of ${jobs.length} runs done`);
        if (!late) more();
      });
      child.on("exit", (code) =>
        !late && (code !== 0 || job) ? fail(new Error(`worker ended with ${code}`)) : done(),
      );
      more();
    });
  // A run that crashes takes its worker with it; the others go on, and what is done is kept.
  const ends = await Promise.allSettled(
    Array.from({ length: Math.min(workers, jobs.length) }, worker),
  );
  clearTimeout(timer);
  return { results, failed: ends.find((end) => end.status === "rejected")?.reason };
}

function print(args: string[], groups: Job[][], results: Map<Job, Run[]>): void {
  const arg = (name: string, fallback: string): string => valueOf(args, name, fallback);
  const about = `secrets ${arg("secrets", "all")}, shrines ${arg("shrines", "off")}, hazards ${arg("hazards", "all")}`;
  for (const group of groups) {
    const { profile, party, size, route, difficulty } = group[0]!;
    const runs = group.flatMap((job) => (results.has(job) ? [results.get(job)!] : []));
    const title = `${size} heroes (${party}), ${profile}, ${route}, ${difficulty}, ${about}, seeds ${group[0]!.seed}-${group.at(-1)!.seed}`;
    if (runs.length < group.length) {
      console.log(`\n${title}: ONLY ${runs.length} OF ${group.length} RUNS FINISHED`);
      if (runs.length === 0) continue;
    }
    const warriors = Array.from({ length: size }, (_, i) => party[i % party.length]);
    const fighters = warriors.filter((c) => c === "w").length;
    report(title, size, runs, args.includes("--brief"), fighters, group[0]!.floors);
  }
}

function merge(directory: string): void {
  const names = readdirSync(directory).filter((name) => name.endsWith(".json"));
  const read = (name: string): ShardFile =>
    JSON.parse(readFileSync(join(directory, name), "utf8")) as ShardFile;
  const { args, total, done, absent } = mergeShards(names.sort().map(read));
  console.log(`runs.ts ${args.join(" ")}`);
  console.log(`${done.size} of ${total} runs finished`);
  if (done.size < total) {
    console.log("What was cut off are mostly long runs, so the shares below may be too low.");
  }
  if (absent.length > 0) console.log(`No result from shard ${absent.join(", ")}.`);
  const groups = plan(args);
  const jobs = groups.flat();
  print(args, groups, new Map([...done].map(([index, runs]) => [jobs[index]!, runs])));
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const from = valueOf(args, "merge", "");
  if (from) return merge(from);
  const groups = plan(args);
  const all = groups.flat();
  const set = valueOf(args, "set", "{}");
  // A mistake in it should show at once; the workers do this for themselves.
  setNumbers(set);
  const [shard, shards] = valueOf(args, "shard", "1/1").split("/").map(Number);
  const own = shardOf(all.length, shard!, shards!);
  const minutes = Number(valueOf(args, "minutes", "1440"));
  if (!(minutes > 0)) throw new Error("--minutes takes a number above 0");
  const jobs = own.map((index) => all[index]!);
  const out = valueOf(args, "out", "");
  const write = (results: Map<Job, Run[]>): number => {
    const done = own.flatMap((index): ShardFile["done"] => {
      const runs = results.get(all[index]!);
      return runs ? [[index, runs]] : [];
    });
    const file = { args: measured(args), shard: shard!, shards: shards!, total: all.length, done };
    // Not into the file itself: whatever stops this half way must leave a whole one.
    writeFileSync(`${out}.part`, JSON.stringify(file satisfies ShardFile));
    renameSync(`${out}.part`, out);
    return done.length;
  };
  const { results, failed } = await playAll(
    jobs,
    Number(valueOf(args, "jobs", "6")),
    set,
    minutes,
    (sofar) => void (out && write(sofar)),
  );
  // Still an error, after what finished has been written or printed.
  if (failed) {
    console.error(failed);
    process.exitCode = 1;
  }
  if (!out) return print(args, groups, results);
  console.log(`shard ${shard}/${shards}: ${write(results)} of ${own.length} runs finished`);
}

if (process.argv.includes("--worker")) {
  setNumbers(process.argv.at(-1)!);
  process.on("message", (job: Job) => process.send!(simulate(job)));
} else {
  main().catch((error: unknown) => {
    console.error(error);
    process.exit(1);
  });
}
