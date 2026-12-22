/// <reference types="node" />
/** `npm run audio:check`: the measured values of every effect; fails when one is off. */
import { checkAll } from "./loudness";

const reports = checkAll();
for (const r of reports) {
  console.log(
    `${r.name.padEnd(8)} ${r.rate} Hz  ${r.seconds.toFixed(2)} s  peak ${r.peakDb.toFixed(1)}` +
      `  loudest ${r.loudestDb.toFixed(1)} dBFS  ${r.problems.join(", ") || "ok"}`,
  );
}
if (reports.some((r) => r.problems.length > 0)) process.exitCode = 1;
