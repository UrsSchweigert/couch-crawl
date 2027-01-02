/// <reference types="node" />
/**
 * Below the King (docs/specs/foundry.md): parties of bots that have beaten him go through the Old
 * Foundry, floors 11 and 12, into the Casting Hall. Where everybody is down they try that floor again
 * with what they had, as the lead can let them. Deterministic: the same arguments print the same numbers.
 *
 *   npx tsx tools/playtest/below.ts --parties parties.json [--party wcr] [--sizes 6]
 *       [--profiles casual,practised] [--runs 16] [--first 1] [--tries 4] [--from 11]
 *       [--healers] [--jobs 4] [--set '{"FLOOR_DAMAGE":[...]}']
 *
 * The way to the King takes the longest and is the same for all numbers below him. So each party plays
 * it once, as casual bots with `--safe --damage --shop --loot 40` of runs.ts, and waits in the file.
 * `--safe` there: every seed gives a party, not only the better half.
 *
 * `--tries`: how often a floor may be tried before the party gives up. `--from`: 12 or 13 sends the
 * parties there at once, with what they had after the King and the boons of the camps in between. `--healers`: only the first hero is a
 * player's, as in the app.
 */
import { fork } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import {
  BOON_STACKS,
  CASTING_HALL,
  FINAL_FLOOR,
  FOUNDRY_FIRST,
  RunResult,
  createWorld,
  gainBoon,
  generateFloor,
  packRun,
  resumeRun,
  rollOffer,
  saveRun,
  unpackRun,
  type KeptHero,
  type SavedRun,
  type World,
} from "@couch-crawl/sim";
import {
  camp,
  countFall,
  median,
  newRun,
  playFloor,
  playRun,
  sum,
  watch,
  watchGold,
  type Run,
  type RunOptions,
} from "./balance";
import { PROFILES, botPicks, newBot, partyOf } from "./bots";
import { setNumbers } from "./numbers";

/** A party as it stood when the King fell. */
interface Ready {
  run: ReturnType<typeof packRun>;
  heroes: (KeptHero | undefined)[];
  /** How long the way to there took, without the camps. */
  minutes: number;
}

interface Job {
  party: string;
  size: number;
  seed: number;
  healers: boolean;
  /** Without it the party first has to beat the King. */
  ready?: Ready | undefined;
  profile: string;
  tries: number;
  from: number;
}

/** The tries of every floor, in order; the last is the one that was cleared, unless all were lost. */
type Way = Run[];

const optionsOf = ({ party, size, seed, healers }: Job, profile: string): RunOptions => ({
  ...{ players: size, party: partyOf(party), floor: seed, profile: PROFILES[profile]! },
  ...{ route: "full", damage: true, shop: true, loot: 40, healers },
});

/** Null for a party of bots that gets stuck on the way. */
function beatTheKing(job: Job): Ready | null {
  let point: SavedRun | undefined;
  const floors = playRun({ ...optionsOf(job, "casual"), safe: true }, (world) => {
    if (world.room.level === FINAL_FLOOR && world.result === RunResult.Won) point = saveRun(world);
  });
  if (!point) return null;
  const minutes = sum(floors.map((run) => run.seconds)) / 60;
  return { run: packRun(point), heroes: point.heroes, minutes };
}

/** The boons of the camps that a party sent ahead has not had. */
function skipped(world: World, camps: number): void {
  for (const hero of world.heroes) {
    if (!hero) continue;
    const { offer } = hero;
    for (let i = 0; i < camps; i++) {
      hero.offer = rollOffer(hero, world.rng);
      gainBoon(hero, hero.offer[botPicks(hero, 0, true)]!);
    }
    hero.offer = offer.filter((boon) => hero.boons[boon]! < BOON_STACKS);
  }
}

function goBelow(job: Job): Way {
  const { ready, size, seed, tries, from } = job;
  const options = optionsOf(job, job.profile);
  const classes = partyOf(job.party);
  let point: SavedRun = { ...unpackRun(ready!.run)!, heroes: ready!.heroes };
  if (from > point.floor) {
    const room = generateFloor(seed * 100, from - 1);
    point = { ...point, floor: from, world: { ...point.world, room } };
  }
  const way: Way = [];
  for (let attempt = 1; attempt <= tries; attempt++) {
    const luck = createWorld((seed * 1000 + size) * 50 + point.floor * 10 + attempt);
    const heroes = Array.from({ length: size }, (_, slot) => ({
      ...{ slot, heroClass: classes[slot % classes.length]!, kept: point.heroes[slot] },
    }));
    const world = resumeRun(point, luck, heroes);
    if (from > FOUNDRY_FIRST && point.floor === from) skipped(world, from - FOUNDRY_FIRST);
    const run = newRun(world.room, size);
    watchGold(world, () => run);
    for (const hero of world.heroes) {
      if (hero)
        watch(
          hero,
          () => run,
          () => countFall(world, hero, run),
        );
    }
    const bots = heroes.map(({ slot }) => newBot(luck.seed * 7919 + slot + 1));
    run.bought.push(...camp(world, bots, options));
    playFloor(world, bots, run, options);
    way.push(run);
    if (run.outcome !== "cleared") continue;
    if (world.result === RunResult.Won) break;
    // The stairs are taken: from here on the next floor is where to go back to.
    point = saveRun(world);
    attempt = 0;
  }
  return way;
}

/** On several cores; the results are in the order of the jobs, so the numbers stay the same. */
async function playAll<T>(jobs: Job[], workers: number, set: string): Promise<T[]> {
  const results: T[] = [];
  let next = 0;
  const worker = (): Promise<void> =>
    new Promise((done, fail) => {
      const child = fork(process.argv[1]!, ["--worker", set]);
      let at = -1;
      const more = (): void => {
        at = next++;
        if (jobs[at]) child.send(jobs[at]!);
        else child.disconnect();
      };
      child.on("message", (result: T) => {
        results[at] = result;
        more();
      });
      child.on("exit", (code) =>
        code !== 0 || jobs[at] ? fail(new Error(`worker ended with ${code}`)) : done(),
      );
      more();
    });
  await Promise.all(Array.from({ length: Math.min(workers, jobs.length) }, worker));
  return results;
}

const share = (n: number, of: number): string => `${n} of ${of}`;
const one = (n: number): string => n.toFixed(1);

function report(title: string, ways: Way[], from: number): void {
  const won = ways.filter((way) => way.at(-1)!.outcome === "cleared");
  const first = won.filter((way) => way.every((run) => run.outcome === "cleared"));
  const minutes = (way: Way): number => sum(way.map((run) => run.seconds)) / 60;
  console.log(
    `\n${title}: all floors at the first try ${share(first.length, ways.length)}, ` +
      `in the end ${share(won.length, ways.length)}, ` +
      `median minutes ${one(median(first.map(minutes)))} and ${one(median(won.map(minutes)))}`,
  );
  const rows = [];
  for (let level = from; level <= CASTING_HALL; level++) {
    const tries = ways.map((way) => way.filter((run) => run.level === level));
    const reached = tries.filter((runs) => runs.length > 0);
    const all = reached.flat();
    const cleared = all.filter((run) => run.outcome === "cleared");
    const lost = all.filter((run) => run.outcome === "wiped");
    const elites = all.flatMap((run) => run.fallsTo.elite.filter((n) => typeof n === "number"));
    const mean = (values: number[]): number => sum(values) / Math.max(values.length, 1);
    rows.push({
      floor: level,
      parties: reached.length,
      "first try": reached.filter(([run]) => run!.outcome === "cleared").length,
      "in the end": cleared.length,
      tries: all.length,
      endless: all.filter((run) => run.outcome === "timeout").length,
      "min cleared": one(median(cleared.map((run) => run.seconds / 60))),
      "min lost": one(median(lost.map((run) => run.seconds / 60))),
      "packs beaten of a lost try": `${one(mean(lost.map((run) => run.packsBeaten)))} of ${one(mean(all.map((run) => run.packs)))}`,
      "falls a try": one(mean(all.map((run) => run.downs))),
      "falls by an elite pack": mean(elites).toFixed(2),
      "packs at once": one(mean(all.map((run) => run.together))),
    });
  }
  console.table(rows);
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const arg = (name: string, fallback: string): string => {
    const at = args.indexOf(`--${name}`);
    return at >= 0 ? args[at + 1]! : fallback;
  };
  const number = (name: string, fallback: number): number => Number(arg(name, String(fallback)));
  const file = arg("parties", "");
  if (!file) throw new Error("--parties <file>: where the parties that beat the King are kept");
  const [workers, set] = [number("jobs", 4), arg("set", "{}")];
  const [runs, first] = [number("runs", 16), number("first", 1)];
  const from = number("from", FOUNDRY_FIRST);
  const healers = args.includes("--healers");
  const groups = arg("party", "wcr")
    .split(",")
    .flatMap((party) => {
      const sizes = arg("sizes", "6").split(",").map(Number);
      return sizes.map((size) => ({ party, size }));
    });
  const kept = new Map<string, Ready | null>(
    existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as [string, Ready | null][]) : [],
  );
  const nameOf = (job: Job): string => [job.party, job.size, job.seed, job.healers].join();
  const jobs = groups.map((group) =>
    Array.from({ length: runs }, (_, i) => ({
      ...{ ...group, seed: first + i, healers, from },
      ...{ profile: "casual", tries: number("tries", 4) },
    })),
  );
  const absent = jobs.flat().filter((job) => !kept.has(nameOf(job)));
  for (let i = 0; i < absent.length; i += 16) {
    const some = absent.slice(i, i + 16);
    (await playAll<Ready | null>(some, workers, "{}")).forEach((r, k) =>
      kept.set(nameOf(some[k]!), r),
    );
    writeFileSync(file, JSON.stringify([...kept]));
    console.error(`${i + some.length} of ${absent.length} parties have beaten the King`);
  }
  for (const group of jobs) {
    const ready = group.flatMap((job) => {
      const party = kept.get(nameOf(job));
      return party ? [{ ...job, ready: party }] : [];
    });
    const gear = ready.flatMap((job) => job.ready.heroes.flatMap((hero) => hero?.gear ?? []));
    console.log(
      `\n${group[0]!.size} heroes (${group[0]!.party}${healers ? ", one player" : ""}), seeds ${first} to ` +
        `${first + runs - 1}${ready.length < runs ? `, ${runs - ready.length} of them stuck above the King` : ""}: the way to the King ${one(median(ready.map((job) => job.ready.minutes)))} min, ` +
        `then mean rarity ${(sum(gear) / gear.length).toFixed(2)} of 5`,
    );
    for (const profile of arg("profiles", "casual").split(",")) {
      const ways = await playAll<Way>(
        ready.map((job) => ({ ...job, profile })),
        workers,
        set,
      );
      report(profile, ways, from);
    }
  }
}

if (process.argv[2] === "--worker") {
  setNumbers(process.argv[3]!);
  process.on("message", (job: Job) => process.send!(job.ready ? goBelow(job) : beatTheKing(job)));
} else if (process.argv[1]?.endsWith("below.ts")) {
  main().catch((error: unknown) => {
    console.error(error);
    process.exit(1);
  });
}
