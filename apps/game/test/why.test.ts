import { describe, expect, it } from "vitest";
import { Frames, type Machine } from "../src/frames";
import { Run } from "../src/measure";
import { Costs, WHY_HEAD, WHY_TIMES, whyCells, whyParts, whyReport } from "../src/why";

const FRAME = 20;
const names = (lights: boolean, scale: number) => whyParts(lights, scale).map((p) => p.name);

describe("the parts that tell what a frame takes", () => {
  it("begin and end with nothing changed, all on one floor", () => {
    const all = whyParts(true, 1.875);
    expect(all).toHaveLength(17);
    for (const at of [0, all.length - 1]) {
      expect(all[at]!.cuts).toEqual([]);
      expect(all[at]!.lit).toBe(true);
    }
    expect(new Set(all.map(({ floor }) => floor)).size).toBe(1);
    expect(new Set(all.map(({ name }) => name)).size).toBe(all.length);
  });

  it("leave out what would change nothing here", () => {
    expect(names(true, 1.2).filter((name) => name.startsWith("Drawn"))).toEqual([
      "Drawn at 1280 x 720",
    ]);
    expect(names(true, 1).filter((name) => name.startsWith("Drawn"))).toEqual([]);
    expect(names(false, 1).join()).not.toContain("ights");
  });

  it("try the cheaper light only where there is light, and never by itself in the game", () => {
    const trials = (lights: boolean, scale: number) =>
      names(lights, scale).filter((name) => name.startsWith("Trial")).length;
    expect([trials(true, 2), trials(true, 1.2), trials(false, 2)]).toEqual([2, 1, 0]);
  });

  it("take four and a half minutes at most, a minute of loading included", () => {
    expect(new Run(whyParts(true, 2), WHY_TIMES).secondsLeft).toBeLessThanOrEqual(210);
  });
});

describe("the course with a time after the counting", () => {
  it("keeps the frames of that time out of the frame times", () => {
    const run = new Run(whyParts(true, 1).slice(0, 2), { settle: 100, count: 200, after: 100 });
    const seen: string[] = [];
    while (run.done.length < 1) {
      seen.push(run.phase);
      run.frame(run.phase === "after" ? 50 : FRAME, true);
    }
    expect(seen.filter((phase) => phase === "settling")).toHaveLength(5);
    expect(seen.filter((phase) => phase === "counting")).toHaveLength(10);
    expect(seen.filter((phase) => phase === "after")).toHaveLength(2);
    expect(run.done[0]!.frames.count).toBe(10);
    expect(run.done[0]!.frames.worst).toBe(FRAME);
    expect(run.done[0]!.name).toBe("Nothing changed");
    expect(run.phase).toBe("settling");
  });
});

describe("what a part has cost", () => {
  const costs = new Costs();
  costs.work(1, 2, 3);
  costs.work(3, 2, 5);
  costs.frame(20, 6, 0, 0);
  costs.frame(175, 160, 2, 1);
  costs.frame(30, 6, 0, 0);
  for (const ms of [90, 12, 14]) costs.wait(ms);

  it("is the page's time by what it went on, and the usual wait for the chip", () => {
    expect(costs.perFrame).toEqual({ work: 8, fight: 2, prepare: 2, hand: 4 });
    expect(costs.chip).toBe(14);
    expect(costs.slowest).toBe("page 160.0, 2 new shaders, 1 new pictures");
    expect(new Costs().chip).toBeUndefined();
  });

  it("is all in the text to copy", () => {
    const frames = new Frames();
    frames.add(40);
    const done = [{ ...whyParts(true, 1)[0]!, sharp: true, frames }];
    expect(whyCells(done[0]!, costs)).toHaveLength(WHY_HEAD.length);
    const machine = { loadSeconds: 1, downloadedMB: 1, chip: "Apple GPU" } as Machine;
    const text = whyReport("Title", done, [costs], machine, ["A remark."]);
    for (const part of [
      "Nothing changed: mean 40.0, p95 40.0, slowest 40.0 (page 160.0, 2 new shaders",
      "page 8.0 (fight 2.0, planning 2.0, handing over 4.0); chip 14.0",
      "Graphics chip: Apple GPU",
      "A remark.",
    ])
      expect(text).toContain(part);
  });
});
