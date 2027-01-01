/** The list of what may be rendered before the game can load it, and the render server's reading of it. */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import manifest from "../manifest.json";
import waiting from "../waiting.json";

interface Entry {
  id: string;
  kind: string;
  script: string;
  status: string;
  layers?: string[];
  shares?: number;
}
const entries: Entry[] = waiting.assets;
const ids = entries.map(({ id }) => id);
const path = (name: string): string => fileURLToPath(new URL(`../../../${name}`, import.meta.url));

/** What the server would be told to render, without one. */
const plan = (...names: string[]) => {
  const run = spawnSync("python3", [path("infra/aws/render.py"), ...names, "--plan"], {
    encoding: "utf8",
    env: { PATH: process.env.PATH, PYTHONDONTWRITEBYTECODE: "1" },
  });
  return { code: run.status, out: run.stdout.trim().split("\n"), err: run.stderr };
};

describe("the waiting entries", () => {
  it("are in no other list, and each only once", () => {
    const all = [...manifest.assets.map(({ id }) => id), ...ids];
    expect(new Set(all).size).toBe(all.length);
  });

  it("are neither rendered for the game nor marked as done", () => {
    for (const { id, status } of entries) {
      expect(status, id).toBe("pending");
      expect(existsSync(path(`apps/game/public/assets/atlas/${id}.json`)), id).toBe(false);
    }
  });

  it("have a script that the renderer knows", () => {
    const renderer = readFileSync(path("tools/blender/render.py"), "utf8");
    for (const { id, script } of entries) {
      expect(existsSync(path(`tools/blender/${script}`)), id).toBe(true);
      // What it builds on: a change there renders it again.
      expect(renderer, id).toContain(`"${script}": [`);
    }
  });
});

describe("the render server", () => {
  it.runIf(ids.length > 0)(
    "renders the waiting entries asked for, each whole, and nothing else",
    () => {
      // Without layers or shares an entry is one job with all its directions.
      const whole = entries.filter(({ layers, shares }) => !layers && !shares).map(({ id }) => id);
      expect(plan(...whole)).toEqual({ code: 0, out: whole.map((id) => `${id}:`), err: "" });
    },
  );

  it("still renders what the manifest lists, a hero by directions", () => {
    const eight = [...Array(8).keys()].map((direction) => `warrior:${direction}`);
    expect(plan("mudling", "warrior").out).toEqual(["mudling:", ...eight]);
  });

  it("refuses what is in neither list", () => {
    const { code, err } = plan("mudling", "nobody");
    expect(code).toBe(1);
    expect(err).toContain("no asset called nobody");
  });
});
