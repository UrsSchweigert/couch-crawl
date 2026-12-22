/// <reference types="node" />
/** `npm run soak`: prints what a session costs the server and how good prediction is. */
import { TICK_RATE } from "@couch-crawl/sim";
import { soak, type SoakReport, type Stats } from "./soak";

const link = { latencyMs: 60, jitterMs: 30, loss: 0.02 };
const line = (name: string, s: Stats, unit: string): string =>
  `  ${name.padEnd(18)} mean ${s.mean.toFixed(2)}  p95 ${s.p95.toFixed(2)}  max ${s.max.toFixed(2)} ${unit}`;

function print(title: string, r: SoakReport): void {
  const budget = 1000 / TICK_RATE;
  console.log(
    `${title}: ${r.playing} still playing, up to ${r.enemiesSeen} enemies, ${r.restarts} restarts`,
  );
  console.log(line("server tick", r.tickMs, "ms"));
  console.log(line("snapshot", r.snapshot, "bytes"));
  console.log(line("prediction error", r.predictionError, "units"));
  console.log(line("reliable message", r.reliable, "bytes"));
  console.log(
    `  per player         ${(r.bytesPerSecond / 1024).toFixed(1)} KiB/s snapshots,` +
      ` ${(r.reliablePerSecond / 1024).toFixed(1)} KiB/s reliable`,
  );
  console.log(
    `  sessions per core  about ${Math.floor(budget / r.tickMs.mean)} by the mean tick,` +
      ` ${Math.floor(budget / r.tickMs.p95)} by the 95th percentile`,
  );
}

const seconds = Number(process.argv[2] ?? 120);
console.log(`link: ${link.latencyMs} ms one way, ${link.jitterMs} ms jitter, 2% loss`);
print("play", soak({ players: 10, seconds, link, enemies: 0 }));
print("worst case", soak({ players: 10, seconds, link, enemies: 100 }));
