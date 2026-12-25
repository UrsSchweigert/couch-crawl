/**
 * Spreads a measurement (`runs.ts`) over several machines and puts it together again. The runs of
 * a measurement are numbered; every shard takes every so many-th, so all sizes are in each of them
 * and no run is in two.
 */
import type { Run } from "./balance";

export interface ShardFile {
  /** What was measured: the arguments, without what only this shard was told. */
  args: string[];
  shard: number;
  shards: number;
  /** Runs in the whole measurement. */
  total: number;
  /** By number of the run. Those that are not here were cut off by the time limit. */
  done: [index: number, floors: Run[]][];
}

/** The numbers of the runs of one shard, counted from 1. */
export function shardOf(total: number, shard: number, shards: number): number[] {
  const whole = [shard, shards].every(Number.isInteger);
  if (!whole || shards < 1 || shard < 1 || shard > shards) {
    throw new Error(`there is no shard ${shard}/${shards}`);
  }
  return Array.from({ length: total }, (_, i) => i).filter((i) => i % shards === shard - 1);
}

/** Arguments that say how to measure and not what, each with its value. */
const OWN = ["--shard", "--out", "--minutes", "--jobs"];
export const measured = (args: string[]): string[] =>
  args.filter((arg, i) => !OWN.includes(arg) && !OWN.includes(args[i - 1] ?? ""));

/** All runs by number, and which shards there is no file of. */
export function mergeShards(files: ShardFile[]): {
  args: string[];
  total: number;
  done: Map<number, Run[]>;
  absent: number[];
} {
  const [first] = files;
  if (!first) throw new Error("no shards to merge");
  const { args, shards, total } = first;
  const done = new Map<number, Run[]>();
  const seen = new Set<number>();
  for (const file of files) {
    const same = JSON.stringify([file.args, file.shards, file.total]);
    if (same !== JSON.stringify([args, shards, total])) {
      throw new Error(`shard ${file.shard} is of another measurement`);
    }
    if (seen.has(file.shard)) throw new Error(`shard ${file.shard} is there twice`);
    seen.add(file.shard);
    const own = new Set(shardOf(total, file.shard, shards));
    for (const [index, floors] of file.done) {
      if (!own.delete(index)) throw new Error(`run ${index} is not of shard ${file.shard}`);
      done.set(index, floors);
    }
  }
  const absent = Array.from({ length: shards }, (_, i) => i + 1).filter((n) => !seen.has(n));
  return { args, total, done, absent };
}
