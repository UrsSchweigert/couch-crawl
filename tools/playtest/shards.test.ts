import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { Run } from "./balance";
import { measured, mergeShards, shardOf, type ShardFile } from "./shards";

const runs = (n: number): Run[] => [{ seconds: n } as Run];
const file = (shard: number, shards = 3, total = 10): ShardFile => ({
  args: ["--sizes", "4,6"],
  shard,
  shards,
  total,
  done: shardOf(total, shard, shards).map((i) => [i, runs(i)]),
});

describe("shards", () => {
  it("have every run between them, and none twice", () => {
    for (const [total, shards] of [
      [10, 3],
      [224, 16],
      [3, 8],
      [1, 1],
    ] as const) {
      const all = Array.from({ length: shards }, (_, i) => shardOf(total, i + 1, shards)).flat();
      expect(all.sort((a, b) => a - b)).toEqual(Array.from({ length: total }, (_, i) => i));
    }
  });

  it("are only those there are", () => {
    for (const [shard, shards] of [
      [0, 3],
      [4, 3],
      [1.5, 3],
      [NaN, 3],
      [1, 0],
    ] as const) {
      expect(() => shardOf(10, shard, shards)).toThrow("no shard");
    }
  });

  it("know what was measured, whatever each was told for itself", () => {
    const own = ["--shard", "2/3", "--out", "a.json", "--minutes", "5", "--jobs", "4"];
    expect(measured(["--runs", "4", ...own, "--damage"])).toEqual(["--runs", "4", "--damage"]);
  });
});

describe("merging", () => {
  it("puts all runs together in any order", () => {
    const { done, absent, total } = mergeShards([file(3), file(1), file(2)]);
    expect([done.size, absent, total]).toEqual([10, [], 10]);
    for (let i = 0; i < 10; i++) expect(done.get(i)).toEqual(runs(i));
  });

  it("says what is missing", () => {
    const cut = file(1);
    cut.done.pop();
    const { done, absent } = mergeShards([cut, file(3)]);
    expect([done.size, absent]).toEqual([6, [2]]);
  });

  it("refuses the same shard twice, a run of another shard and another measurement", () => {
    expect(() => mergeShards([])).toThrow("no shards");
    expect(() => mergeShards([file(1), file(1)])).toThrow("twice");
    expect(() => mergeShards([file(1), { ...file(2), done: file(1).done }])).toThrow("not of");
    expect(() => mergeShards([file(1), { ...file(2), args: [] }])).toThrow("another measurement");
    expect(() => mergeShards([file(1), file(2, 4)])).toThrow("another measurement");
  });
});

describe("runs.ts", () => {
  const play = (...args: string[]): string =>
    execFileSync("npx", ["tsx", "tools/playtest/runs.ts", ...args], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
  const what = ["--runs", "2", "--sizes", "1,2", "--floors", "1", "--brief"];

  it("prints the same table from two shards as in one go", { timeout: 120_000 }, () => {
    const dir = mkdtempSync(join(tmpdir(), "shards-"));
    try {
      for (const n of [1, 2]) {
        const own = ["--shard", `${n}/2`, "--out", join(dir, `${n}.json`), "--jobs", "1"];
        play(...what, ...own);
      }
      const merged = play("--merge", dir);
      expect(merged).toContain("4 of 4 runs finished");
      expect(merged.slice(merged.indexOf("\n\n"))).toBe(
        play(...what, "--jobs", "1").replace(/^\n/, "\n\n"),
      );
    } finally {
      rmSync(dir, { recursive: true });
    }
  });

  it("ends at its time limit and says so", { timeout: 60_000 }, () => {
    const dir = mkdtempSync(join(tmpdir(), "shards-"));
    try {
      mkdirSync(join(dir, "out"));
      const out = join(dir, "out", "1.json");
      play("--runs", "2", "--sizes", "8,9", "--minutes", "0.02", "--jobs", "1", "--out", out);
      const merged = play("--merge", join(dir, "out"));
      expect(merged).toContain("0 of 4 runs finished");
      expect(merged).toContain("ONLY 0 OF 2 RUNS FINISHED");
    } finally {
      rmSync(dir, { recursive: true });
    }
  });

  it("refuses numbers it does not know", { timeout: 60_000 }, () => {
    expect(() => play(...what, "--set", '{"NOTHING":[1]}')).toThrow("--set does not know NOTHING");
    expect(() => play("--sizes", "11")).toThrow("--sizes takes 1 to 10");
  });
});
