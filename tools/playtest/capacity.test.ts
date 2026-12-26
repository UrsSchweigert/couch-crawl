import { afterEach, describe, expect, it } from "vitest";
import { failures, lines, load } from "./capacity";
import { Histogram, TickMeter, startCapacityServer, type CapacityServer } from "./capacityServer";

describe("the watch on the ticks", () => {
  it("tells mean, 95th percentile and worst", () => {
    const times = new Histogram();
    for (let i = 1; i <= 100; i++) times.add(i / 10);
    expect(times.times.mean).toBeCloseTo(5.05);
    expect(times.times.p95).toBeCloseTo(9.5);
    expect(times.times.max).toBe(10);
  });

  it("counts late ticks and slow seconds in a row, also those without any tick", () => {
    const meter = new TickMeter(0);
    const step = 1000 / 60;
    for (let i = 0; i < 120; i++) meter.add(i * step, 1);
    expect(meter.report(2000)).toMatchObject({ ticks: 120, late: 0, fewest: 60, slowSeconds: 0 });
    // Three seconds of nothing, then as before.
    for (let i = 0; i < 60; i++) meter.add(5000 + i * step, 1);
    expect(meter.report(6000)).toMatchObject({ ticks: 180, late: 1, fewest: 0, slowSeconds: 3 });
  });
});

describe("load over real sockets", () => {
  let server: CapacityServer | undefined;
  afterEach(() => server?.close());

  it("plays two sessions of ten bots among a hundred enemies", async () => {
    server = await startCapacityServer({ port: 0, statsPort: 0, enemies: 100 });
    const report = await load({
      server: `http://127.0.0.1:${server.port}`,
      figures: `http://127.0.0.1:${server.statsPort}`,
      ...{ sessions: 2, bots: 10, seconds: 4, warmup: 2, floor: 5 },
    });
    expect(report.sessions).toHaveLength(2);
    for (const session of report.sessions) {
      expect(session.playing).toBe(10);
      expect(session.enemies).toBeGreaterThan(70);
      expect(session.roundTrip.mean).toBeGreaterThan(0);
      // Loose: the gate also runs on busy machines.
      expect(session.snapshots).toBeGreaterThan(5);
      expect(session.told?.ticks).toBeGreaterThan(60);
      expect(session.told?.tick.p95).toBeGreaterThan(0);
    }
    expect(lines(report).join("\n")).toContain("late ticks");
  }, 40_000);

  it("says what is wrong", () => {
    const times = { mean: 3, p95: 4.5, max: 9 };
    const told = {
      ...{ tick: times, ticks: 600, late: 9, fewest: 30, slowSeconds: 2 },
      ...{ players: 10, enemies: 100 },
    };
    const session = {
      ...{ playing: 9, snapshots: 20, fewestSnapshots: 19, tickRate: 60, roundTrip: times },
      ...{ enemies: 95, bytes: 1000, told },
    };
    expect(failures({ sessions: [session], told: undefined }, 10)).toHaveLength(3);
    const good = { ...told, tick: { ...times, p95: 1 }, slowSeconds: 1 };
    const passed = { ...session, playing: 10, told: good };
    expect(failures({ sessions: [passed], told: undefined }, 10)).toEqual([]);
    // Never slow for two seconds in a row, but too often, also where the server tells nothing.
    const often = { ...passed, tickRate: 59.4, told: undefined };
    expect(failures({ sessions: [often], told: undefined }, 10)).toEqual([
      "session 1: 59.4 ticks a second over the whole run",
    ]);
    expect(failures({ sessions: [{ ...passed, tickRate: 59.5 }], told: undefined }, 10)).toEqual(
      [],
    );
  });

  it("does not take a throttled machine for one that saves up credits", () => {
    const verdict = (busy: number, stolen: number): string => {
      const minutes = [{ busy, stolen, p95: 2 }];
      const told = { seconds: 60, processors: 2, sessions: {}, minutes };
      return lines({ sessions: [], told }).join("\n");
    };
    expect(verdict(0.3, 0)).toContain("saves up credits");
    expect(verdict(0.38, 0.5)).toContain("uses up its credits");
    expect(verdict(0.38, 0.5)).not.toContain("saves up");
  });
});
