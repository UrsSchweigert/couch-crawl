/**
 * Measures the synthesised effects against the limits of `manifest.json`: length, peak,
 * loudness, no silence at the start and no click at either end. Nobody hears this; it only
 * catches what numbers can catch.
 */
import {
  SOUND_NAMES,
  loudestRms,
  renderSound,
  type SoundName,
} from "../../apps/game/src/soundSynth";
import manifest from "./manifest.json" with { type: "json" };

export const RATES = [44100, 48000];

export interface Measure {
  seconds: number;
  peakDb: number;
  /** The loudest 50 ms. */
  loudestDb: number;
  leadingSilenceMs: number;
  /** The larger of the first and last sample: a jump there is heard as a click. */
  edgeLevel: number;
}

const db = (level: number): number => 20 * Math.log10(level);
/** Below this a sample counts as silence. */
const SILENCE = 10 ** (-50 / 20);

export function measure(samples: Float32Array, rate: number): Measure {
  let peak = 0;
  let first = -1;
  samples.forEach((v, i) => {
    peak = Math.max(peak, Math.abs(v));
    if (first < 0 && Math.abs(v) > SILENCE) first = i;
  });
  return {
    seconds: samples.length / rate,
    peakDb: db(peak),
    loudestDb: db(loudestRms(samples, rate)),
    leadingSilenceMs: (1000 * (first < 0 ? samples.length : first)) / rate,
    edgeLevel: Math.max(Math.abs(samples[0] ?? 0), Math.abs(samples.at(-1) ?? 0)),
  };
}

/** What is wrong with a sound; empty when nothing is. */
export function problems(m: Measure, maxSeconds: number): string[] {
  const { peakDb, loudestDb, leadingSilenceMs, edgeLevel } = manifest.limits;
  const [quietest, loudest] = loudestDb as [number, number];
  const found: string[] = [];
  if (!(m.seconds > 0 && m.seconds <= maxSeconds)) found.push(`length ${m.seconds.toFixed(2)} s`);
  if (!(m.peakDb <= peakDb)) found.push(`peak ${m.peakDb.toFixed(1)} dBFS`);
  if (!(m.loudestDb >= quietest && m.loudestDb <= loudest)) {
    found.push(`loudness ${m.loudestDb.toFixed(1)} dBFS`);
  }
  if (!(m.leadingSilenceMs <= leadingSilenceMs)) {
    found.push(`${m.leadingSilenceMs.toFixed(0)} ms of silence at the start`);
  }
  if (!(m.edgeLevel <= edgeLevel)) found.push("click at an end");
  return found;
}

export interface Report extends Measure {
  name: SoundName;
  rate: number;
  problems: string[];
}

export function checkAll(): Report[] {
  return RATES.flatMap((rate) =>
    SOUND_NAMES.map((name) => {
      const measured = measure(renderSound(name, rate), rate);
      const { maxSeconds } = manifest.effects[name];
      return { name, rate, ...measured, problems: problems(measured, maxSeconds) };
    }),
  );
}
