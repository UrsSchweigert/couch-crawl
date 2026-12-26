import { describe, expect, it } from "vitest";
import {
  Frames,
  SIXTY,
  browserName,
  cells,
  drawsWithoutChip,
  remarks,
  report,
  stretchLine,
  verdict,
  type Machine,
  type Stretch,
} from "../src/frames";

function frames(...times: [count: number, ms: number][]): Frames {
  const all = new Frames();
  for (const [count, ms] of times) for (let i = 0; i < count; i++) all.add(ms);
  return all;
}
const stretch = (floor: number, lit: boolean, ms: number): Stretch => ({
  floor,
  lit,
  sharp: true,
  frames: frames([100, ms]),
});
const MACHINE: Machine = {
  loadSeconds: 6.24,
  downloadedMB: 8.31,
  chip: "ANGLE (Intel, Intel(R) Iris(R) Xe Graphics)",
  compressed: true,
  window: "1536 x 730",
  drawn: "1280 x 720",
  browser: "Edge 143 on Windows",
  power: "on battery",
  pace: 16.7,
};

describe("frame times of a floor", () => {
  it("gives mean, 95th percentile and the slowest", () => {
    const all = frames([95, 16.7], [4, 33.3], [1, 120]);
    expect(all.mean).toBeCloseTo((95 * 16.7 + 4 * 33.3 + 120) / 100);
    expect(all.p95).toBeCloseTo(16.7);
    expect(all.worst).toBe(120);
    expect(frames([94, 16.7], [6, 33.3]).p95).toBeCloseTo(33.3);
  });

  it("knows frames longer than its table", () => {
    expect(frames([10, 2400]).p95).toBe(2400);
  });

  it("counts as 60 only if mean and percentile both hold", () => {
    expect(frames([100, SIXTY.mean]).sixty).toBe(true);
    expect(frames([100, SIXTY.mean + 0.1]).sixty).toBe(false);
    // The mean holds, but every tenth frame is late.
    const uneven = frames([90, 14], [10, 33]);
    expect(uneven.mean).toBeLessThan(SIXTY.mean);
    expect(uneven.sixty).toBe(false);
    expect(new Frames().sixty).toBe(false);
  });
});

describe("the result in words", () => {
  const good = [stretch(1, true, 16.7), stretch(1, false, 16.7)];

  it("says yes only if every floor holds", () => {
    expect(verdict(good, MACHINE)).toBe("60 frames a second: yes");
    expect(verdict([...good, stretch(9, true, 21), stretch(9, false, 16.7)], MACHINE)).toBe(
      "60 frames a second: only without the lights",
    );
    expect(verdict([...good, stretch(9, true, 30), stretch(9, false, 21)], MACHINE)).toBe(
      "60 frames a second: no",
    );
  });

  it("does not blame the game for a browser that shows 30 pictures a second", () => {
    const saving = { ...MACHINE, pace: 33.3 };
    expect(verdict([stretch(1, true, 33.3)], saving)).toBe(
      "60 frames a second: cannot be told here",
    );
    expect(remarks(saving).join()).toContain("only 30 pictures a second");
    expect(remarks(MACHINE)).toEqual([]);
  });

  it("says that a session cannot tell an energy saver from a slow game", () => {
    const { pace, ...session } = MACHINE;
    expect(pace).toBeDefined();
    expect(remarks(session).join()).toContain("with ?measure");
  });

  it("says when the graphics chip is not used", () => {
    expect(drawsWithoutChip(MACHINE.chip)).toBe(false);
    for (const chip of [
      "ANGLE (Google, Vulkan (SwiftShader Device))",
      "Microsoft Basic Render Driver",
    ])
      expect(remarks({ ...MACHINE, chip })).toHaveLength(1);
  });

  it("has all figures in the text to copy", () => {
    const text = report("Title", good, MACHINE, ["A remark."]);
    for (const part of [
      "Floor 1, lights on: mean 16.7 ms, p95 16.7 ms, slowest 16.7 ms, 60 a second: yes",
      "Loading: 6.2 s, 8.3 MB downloaded",
      `Graphics chip: ${MACHINE.chip}`,
      "Compressed art: yes",
      "Window: 1536 x 730, game drawn at 1280 x 720",
      "Browser: Edge 143 on Windows",
      "Power: on battery",
      "Browser and screen show: 60 pictures a second",
      "A remark.",
    ])
      expect(text).toContain(part);
  });

  it("says when a session has given up sharpness", () => {
    const blurred = { ...stretch(7, true, 20), sharp: false };
    expect(stretchLine(blurred)).toContain("Floor 7, lights on, less sharp: ");
    expect(cells(blurred)).toHaveLength(6);
  });
});

describe("the browser's name", () => {
  const chrome = "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";
  const windows = `Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${chrome}`;
  it.each([
    [`${windows} Edg/143.0.0.0`, "Edge 143 on Windows"],
    [windows, "Chrome 143 on Windows"],
    [
      "Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0",
      "Firefox 140 on Linux",
    ],
    [
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15",
      "Safari 18 on macOS",
    ],
    ["curl", "Another browser on another system"],
  ])("%s", (userAgent, name) => expect(browserName(userAgent)).toBe(name));
});
