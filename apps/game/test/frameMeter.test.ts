import { describe, expect, it } from "vitest";
import { FrameMeter, WARMUP_FRAMES, WINDOW_FRAMES } from "../src/frameMeter";

function feed(meter: FrameMeter, frames: number, ms: number): void {
  for (let i = 0; i < frames; i++) meter.add(ms);
}

describe("frame meter", () => {
  it("says nothing until the warm-up is over and a window is full", () => {
    const meter = new FrameMeter();
    feed(meter, WARMUP_FRAMES + WINDOW_FRAMES - 1, 40);
    expect(meter.tooSlow()).toBe(false);
    meter.add(40);
    expect(meter.tooSlow()).toBe(true);
  });

  it("keeps lighting at 60 frames a second, a few hitches included", () => {
    const meter = new FrameMeter();
    feed(meter, WARMUP_FRAMES + WINDOW_FRAMES, 16.7);
    feed(meter, 5, 60);
    expect(meter.tooSlow()).toBe(false);
    expect(meter.stats()!.p95).toBeCloseTo(16.7);
  });

  it("starts over after a gap, as from a tab in the background", () => {
    const meter = new FrameMeter();
    feed(meter, WARMUP_FRAMES + WINDOW_FRAMES, 40);
    meter.add(5000);
    expect(meter.stats()).toBeUndefined();
  });
});
