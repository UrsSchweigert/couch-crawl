/// <reference types="node" />
/** `npm run audio:check`: the measured values of every effect; fails when one is off. */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { CLIP_FAMILIES, clipPath, type ClipFamily } from "../../apps/game/src/soundClips";
import { checkAll, measure, problems } from "./loudness";

const reports = checkAll();
for (const r of reports) {
  console.log(
    `${r.name.padEnd(8)} ${r.rate} Hz  ${r.seconds.toFixed(2)} s  peak ${r.peakDb.toFixed(1)}` +
      `  loudest ${r.loudestDb.toFixed(1)} dBFS  ${r.problems.join(", ") || "ok"}`,
  );
}
let failed = reports.some((r) => r.problems.length > 0);

/** The longest clip of a fiend and of a boss, in seconds. */
const MAX_CLIP_SECONDS = 1.5;
const MAX_BOSS_SECONDS = 2.8;
// Only the clips of fiends and bosses; the older ones are as they came. Decoded by macOS or ffmpeg.
const mac = process.platform === "darwin";
if (mac || hasFfmpeg()) {
  const scratch = mkdtempSync(join(tmpdir(), "cc-audio-"));
  const wav = join(scratch, "clip.wav");
  for (const [family, { variants }] of Object.entries(CLIP_FAMILIES)) {
    const voice =
      /^(mudling|puffcap|boulderback|bramblet|bogbelly|stumphorn|frostling|rimespitter|snowroller|burr|bell|slag)-|^(burrs|snuffed|relief|poisoned|confused|brace|guardian|inspire|new-dawn|fire-arrow|arrow-rain|moon-cast|pillar|moonrise|tide|beam|mark|lunge|trip|soot|quick-hands|everywhere|orb|twin-cut)(-\d)?$/;
    const boss = /^(clapper|morel|hog|finalboss)-/.test(family);
    if (!boss && !voice.test(family)) continue;
    for (let variant = 0; variant < variants; variant++) {
      const path = clipPath(family as ClipFamily, variant);
      const file = fileURLToPath(new URL(`../../apps/game/public/${path}`, import.meta.url));
      if (mac) execFileSync("afconvert", ["-f", "WAVE", "-d", "LEI16", "-c", "1", file, wav]);
      else execFileSync("ffmpeg", ["-v", "error", "-y", "-i", file, "-ac", "1", wav]);
      const { samples, rate } = readWav(readFileSync(wav));
      const found = problems(measure(samples, rate), boss ? MAX_BOSS_SECONDS : MAX_CLIP_SECONDS);
      if (found.length === 0) continue;
      console.log(`${path}  ${found.join(", ")}`);
      failed = true;
    }
  }
  rmSync(scratch, { recursive: true });
  console.log("fiend clips checked");
} else console.log("fiend clips not checked: needs macOS or ffmpeg");
if (failed) process.exitCode = 1;

function hasFfmpeg(): boolean {
  try {
    execFileSync("ffmpeg", ["-version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

/** 16-bit mono, as it is written above. */
function readWav(bytes: Buffer): { samples: Float32Array; rate: number } {
  let rate = 0;
  let samples = new Float32Array(0);
  for (let at = 12; at < bytes.length;) {
    const id = bytes.toString("ascii", at, at + 4);
    const size = bytes.readUInt32LE(at + 4);
    if (id === "fmt ") rate = bytes.readUInt32LE(at + 12);
    if (id === "data") {
      samples = Float32Array.from({ length: size / 2 }, (_, i) => {
        return bytes.readInt16LE(at + 8 + 2 * i) / 32768;
      });
    }
    at += 8 + size + (size & 1);
  }
  return { samples, rate };
}
