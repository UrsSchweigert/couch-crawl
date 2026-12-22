import { MAX_SNAPSHOT_BYTES } from "@couch-crawl/protocol";
import { describe, expect, it } from "vitest";
import { soak } from "./soak";

describe("soak with 10 bot clients over a lossy link", () => {
  it("keeps everyone playing, snapshots small and prediction close", () => {
    const report = soak({
      players: 10,
      seconds: 20,
      link: { latencyMs: 60, jitterMs: 30, loss: 0.02 },
      enemies: 100,
    });
    expect(report.playing).toBe(10);
    expect(report.enemiesSeen).toBeGreaterThanOrEqual(90);
    expect(report.snapshot.max).toBeLessThanOrEqual(MAX_SNAPSHOT_BYTES);
    expect(report.enemiesSent).toBeGreaterThanOrEqual(90);
    expect(report.samples).toBeGreaterThan(3000);
    // Surrounded heroes get little further than a few steps.
    expect(report.leastTravel).toBeGreaterThan(20);
    expect(report.predictionError.p95).toBeLessThan(16);
    // Loose: the gate also runs on busy machines. `npm run soak` reports the real figure.
    expect(report.tickMs.mean).toBeLessThan(16);
  }, 60_000);
});
