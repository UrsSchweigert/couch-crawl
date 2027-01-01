/**
 * Every sound effect synthesised in code: pure functions that fill a `Float32Array`, so they
 * play through the Web Audio API in the browser and are measured in Node. Some have recorded
 * clips (soundClips.ts); these then are the fallback.
 */
import { Rng } from "@couch-crawl/sim";

/** A new one goes to the end: its place is the seed of its noise, so the others would sound different. */
export const SOUND_NAMES = [
  "swing",
  "skill",
  "dodge",
  "hit",
  "kill",
  "hurt",
  "heal",
  "downed",
  "revived",
  "coin",
  "item",
  "click",
  "exit",
  "cleared",
  "over",
  "roar",
  "taunt",
  "bolt",
  "mend",
  "circle",
  "flash",
  "shot",
  "volley",
  "snare",
  "stealth",
  "surprise",
  "softBell",
  "page",
  "press",
  "brace",
  "guardian",
  "inspire",
  "newDawn",
  "fireArrow",
  "arrowRain",
  "orb",
  "moonCast",
  "pillar",
  "moonrise",
  "tide",
  "beam",
  "mark",
  "twinCut",
  "lunge",
  "trip",
  "soot",
  "quickHands",
  "everywhere",
] as const;
export type SoundName = (typeof SOUND_NAMES)[number];

/** Nothing is louder than this, so that several at once stay below full scale. */
export const PEAK_LIMIT = 0.89;
const FADE_IN_SECONDS = 0.002;
const FADE_OUT_SECONDS = 0.01;

type Wave = "sine" | "triangle" | "square";

/** One layer: a tone that may glide, or filtered noise, with a falling envelope. */
interface Layer {
  wave: Wave | "noise";
  /** Start and end pitch in Hz; for noise the cutoff of its low-pass filter. */
  from: number;
  to: number;
  /** Seconds from the start of the sound. */
  at?: number;
  seconds: number;
  level: number;
  /** How fast it dies away: the higher, the more percussive. */
  decay: number;
  /** Seconds to reach full level. */
  attack?: number;
}

/** A short tune: one layer per note, a step apart. */
function notes(
  pitches: readonly number[],
  step: number,
  seconds: number,
  wave: Wave = "triangle",
): Layer[] {
  return pitches.map((pitch, i) => ({
    wave,
    from: pitch,
    to: pitch,
    at: i * step,
    seconds,
    level: 1,
    decay: 4,
  }));
}

/** `level`: loudness in dBFS of the loudest 50 ms; frequent sounds are the quieter ones. */
const RECIPES: Record<SoundName, { level: number; layers: Layer[] }> = {
  swing: {
    level: -23,
    layers: [
      { wave: "noise", from: 900, to: 4000, seconds: 0.13, level: 1, decay: 3, attack: 0.04 },
    ],
  },
  skill: {
    level: -18,
    layers: [
      { wave: "noise", from: 500, to: 3000, seconds: 0.3, level: 0.7, decay: 3, attack: 0.08 },
      { wave: "triangle", from: 180, to: 520, seconds: 0.3, level: 0.6, decay: 3 },
    ],
  },
  dodge: {
    level: -24,
    layers: [
      { wave: "noise", from: 2500, to: 400, seconds: 0.16, level: 1, decay: 3, attack: 0.03 },
    ],
  },
  hit: {
    level: -18,
    layers: [
      { wave: "noise", from: 3500, to: 600, seconds: 0.07, level: 0.8, decay: 6 },
      { wave: "sine", from: 190, to: 80, seconds: 0.1, level: 1, decay: 5 },
    ],
  },
  kill: {
    level: -16,
    layers: [
      { wave: "square", from: 320, to: 55, seconds: 0.24, level: 0.5, decay: 4 },
      { wave: "noise", from: 2000, to: 150, seconds: 0.26, level: 0.9, decay: 4 },
    ],
  },
  hurt: {
    level: -15,
    layers: [
      { wave: "square", from: 220, to: 130, seconds: 0.18, level: 0.6, decay: 3 },
      { wave: "noise", from: 1200, to: 300, seconds: 0.1, level: 0.5, decay: 5 },
    ],
  },
  heal: { level: -20, layers: notes([523, 659, 784], 0.06, 0.18, "sine") },
  downed: {
    level: -14,
    layers: [
      { wave: "triangle", from: 392, to: 98, seconds: 0.6, level: 1, decay: 2 },
      { wave: "sine", from: 196, to: 49, seconds: 0.7, level: 0.7, decay: 2 },
    ],
  },
  revived: { level: -17, layers: notes([392, 523, 659, 784], 0.08, 0.22) },
  coin: {
    level: -21,
    layers: [
      { wave: "square", from: 988, to: 988, seconds: 0.06, level: 0.5, decay: 2 },
      { wave: "square", from: 1319, to: 1319, at: 0.055, seconds: 0.2, level: 0.5, decay: 5 },
    ],
  },
  item: { level: -18, layers: notes([659, 880, 1109, 1319], 0.05, 0.2) },
  click: {
    level: -24,
    layers: [{ wave: "triangle", from: 1100, to: 700, seconds: 0.04, level: 1, decay: 4 }],
  },
  // Under a thumb, again and again: short, low and quiet, a wooden latch.
  press: {
    level: -26,
    layers: [
      { wave: "sine", from: 420, to: 240, seconds: 0.05, level: 1, decay: 6 },
      { wave: "noise", from: 2400, to: 900, seconds: 0.02, level: 0.35, decay: 6 },
    ],
  },
  exit: { level: -18, layers: notes([440, 660], 0.14, 0.45, "sine") },
  cleared: { level: -16, layers: notes([523, 659, 784, 1047], 0.13, 0.5) },
  over: { level: -16, layers: notes([330, 262, 220, 165], 0.22, 0.45) },
  roar: {
    level: -20,
    layers: [
      { wave: "square", from: 110, to: 65, seconds: 0.6, level: 0.5, decay: 2, attack: 0.08 },
      { wave: "noise", from: 700, to: 200, seconds: 0.6, level: 1, decay: 2, attack: 0.1 },
    ],
  },
  bolt: {
    level: -23,
    layers: [
      { wave: "sine", from: 620, to: 1240, seconds: 0.16, level: 1, decay: 3, attack: 0.01 },
      { wave: "noise", from: 5000, to: 2000, seconds: 0.12, level: 0.3, decay: 4 },
    ],
  },
  mend: { level: -20, layers: notes([587, 880], 0.07, 0.3, "sine") },
  circle: { level: -19, layers: notes([392, 494, 587, 784], 0.09, 0.4, "sine") },
  flash: {
    level: -17,
    layers: [
      { wave: "noise", from: 6000, to: 700, seconds: 0.3, level: 0.9, decay: 3 },
      { wave: "triangle", from: 1200, to: 300, seconds: 0.25, level: 0.6, decay: 3 },
    ],
  },
  // The string, then the arrow through the air.
  shot: {
    level: -22,
    layers: [
      { wave: "triangle", from: 240, to: 150, seconds: 0.09, level: 1, decay: 4 },
      { wave: "noise", from: 4500, to: 1500, at: 0.02, seconds: 0.12, level: 0.6, decay: 3 },
    ],
  },
  volley: {
    level: -19,
    layers: [0, 0.035, 0.07].flatMap((at): Layer[] => [
      { wave: "triangle", from: 250, to: 150, at, seconds: 0.09, level: 1, decay: 4 },
      { wave: "noise", from: 4500, to: 1300, at, seconds: 0.18, level: 0.7, decay: 3 },
    ]),
  },
  snare: {
    level: -20,
    layers: [
      { wave: "noise", from: 700, to: 2600, seconds: 0.2, level: 0.8, decay: 2, attack: 0.06 },
      { wave: "noise", from: 900, to: 250, at: 0.18, seconds: 0.15, level: 1, decay: 5 },
    ],
  },
  stealth: {
    level: -22,
    layers: [
      { wave: "noise", from: 3000, to: 300, seconds: 0.5, level: 1, decay: 2, attack: 0.1 },
      { wave: "sine", from: 500, to: 180, seconds: 0.45, level: 0.5, decay: 2, attack: 0.05 },
    ],
  },
  // A small chime for a holiday surprise, soft and high above the noise of a fight.
  surprise: {
    level: -25,
    layers: [784, 988, 1175, 1568].map((pitch, i): Layer => ({
      wave: "sine",
      from: pitch,
      to: pitch,
      at: i * 0.09,
      seconds: 0.55,
      level: 1 - i * 0.12,
      decay: 4,
      attack: 0.012,
    })),
  },
  // The practice bells: one large and soft, then two small ones. DONG. Ding, ding.
  softBell: {
    level: -22,
    layers: [
      ...[1, 2.76, 5.4].map((over, i): Layer => ({
        ...{ wave: "sine", from: 220 * over, to: 219 * over, seconds: 1.1 },
        ...{ level: 0.9 / (1 + 1.6 * i), decay: 3.5 + 2 * i, attack: 0.008 },
      })),
      ...[0.6, 0.85].flatMap((at) =>
        [1, 2.76].map((over, i): Layer => ({
          ...{ wave: "sine", from: 990 * over, to: 988 * over, at, seconds: 0.5 },
          ...{ level: 0.4 / (1 + 2 * i), decay: 5, attack: 0.004 },
        })),
      ),
    ],
  },
  // A stiff page is lifted, turns over and lies down.
  page: {
    level: -26,
    layers: [
      { wave: "noise", from: 2200, to: 6500, seconds: 0.2, level: 0.8, decay: 1, attack: 0.08 },
      { wave: "noise", from: 6000, to: 1800, at: 0.17, seconds: 0.2, level: 1, decay: 3 },
      { wave: "noise", from: 900, to: 300, at: 0.33, seconds: 0.09, level: 0.7, decay: 5 },
    ],
  },
  // Iron plates close: two short clanks.
  brace: {
    level: -20,
    layers: [0, 0.09].flatMap((at, i): Layer[] => [
      {
        wave: "square",
        from: 330 - 60 * i,
        to: 300 - 60 * i,
        at,
        seconds: 0.16,
        level: 0.4,
        decay: 5,
      },
      { wave: "triangle", from: 912, to: 900, at, seconds: 0.22, level: 0.6, decay: 5 },
      { wave: "noise", from: 3500, to: 900, at, seconds: 0.08, level: 0.8, decay: 5 },
    ]),
  },
  // A great shield is struck on the floor and rings out.
  guardian: {
    level: -15,
    layers: [
      { wave: "noise", from: 900, to: 120, seconds: 0.35, level: 1, decay: 4 },
      { wave: "triangle", from: 130, to: 65, seconds: 0.5, level: 1, decay: 3 },
      ...[1, 1.5, 2.67].map((over, i): Layer => ({
        ...{ wave: "triangle", from: 294 * over, to: 292 * over, at: 0.03, seconds: 1 },
        ...{ level: 0.6 / (1 + i), decay: 3 + i, attack: 0.006 },
      })),
    ],
  },
  // A rising call that stays up.
  inspire: { level: -19, layers: notes([392, 587, 784, 784], 0.08, 0.36) },
  // Everything gets light: a wide chord that opens slowly, and bells over it.
  newDawn: {
    level: -15,
    layers: [
      ...[262, 330, 392, 523].map((pitch, i): Layer => ({
        ...{ wave: "sine", from: pitch, to: pitch, at: i * 0.05, seconds: 1.1 },
        ...{ level: 0.7, decay: 1.8, attack: 0.18 },
      })),
      ...notes([1047, 1319, 1568, 2093], 0.12, 0.45, "sine").map((l) => ({ ...l, level: 0.35 })),
    ],
  },
  // The string, and a flame that flares up behind the arrow.
  fireArrow: {
    level: -20,
    layers: [
      { wave: "triangle", from: 240, to: 150, seconds: 0.09, level: 1, decay: 4 },
      { wave: "noise", from: 500, to: 2600, seconds: 0.3, level: 0.8, decay: 2, attack: 0.05 },
      { wave: "noise", from: 1800, to: 300, at: 0.14, seconds: 0.35, level: 0.7, decay: 3 },
    ],
  },
  // Many strings at once, then the whistle of what comes down.
  arrowRain: {
    level: -16,
    layers: [
      ...[0, 0.03, 0.06, 0.09, 0.12].flatMap((at): Layer[] => [
        { wave: "triangle", from: 260, to: 150, at, seconds: 0.09, level: 0.8, decay: 4 },
        { wave: "noise", from: 4500, to: 1300, at, seconds: 0.16, level: 0.5, decay: 3 },
      ]),
      {
        wave: "noise",
        from: 6500,
        to: 1200,
        at: 0.3,
        seconds: 0.7,
        level: 0.7,
        decay: 1.5,
        attack: 0.15,
      },
      ...[0.55, 0.66, 0.74, 0.86, 0.95].map((at): Layer => ({
        ...{ wave: "noise", from: 1400, to: 300, at, seconds: 0.07, level: 0.8, decay: 6 },
      })),
    ],
  },
  // A soft glassy whoosh.
  orb: {
    level: -23,
    layers: [
      { wave: "sine", from: 520, to: 760, seconds: 0.18, level: 0.9, decay: 3 },
      { wave: "noise", from: 1400, to: 3200, seconds: 0.16, level: 0.5, decay: 3, attack: 0.02 },
    ],
  },
  // Something high up begins to shine.
  moonCast: {
    level: -23,
    layers: [
      { wave: "sine", from: 660, to: 990, seconds: 0.45, level: 0.8, decay: 2, attack: 0.05 },
      {
        wave: "triangle",
        from: 1320,
        to: 1980,
        at: 0.08,
        seconds: 0.35,
        level: 0.35,
        decay: 2,
        attack: 0.05,
      },
    ],
  },
  // Light strikes down: a bright crack over a deep thump.
  pillar: {
    level: -17,
    layers: [
      { wave: "noise", from: 6500, to: 700, seconds: 0.35, level: 0.9, decay: 4 },
      { wave: "triangle", from: 170, to: 60, seconds: 0.35, level: 1, decay: 3 },
      { wave: "sine", from: 1480, to: 1240, seconds: 0.4, level: 0.35, decay: 3 },
    ],
  },
  // The same, much larger, and it rings.
  moonrise: {
    level: -14,
    layers: [
      { wave: "noise", from: 5200, to: 160, seconds: 0.9, level: 1, decay: 3 },
      { wave: "triangle", from: 120, to: 38, seconds: 0.9, level: 1, decay: 2.5 },
      { wave: "sine", from: 740, to: 700, seconds: 1.1, level: 0.45, decay: 2 },
      { wave: "sine", from: 1110, to: 1060, at: 0.05, seconds: 1, level: 0.3, decay: 2 },
    ],
  },
  // A wave rolls outwards.
  tide: {
    level: -18,
    layers: [
      { wave: "noise", from: 500, to: 2600, seconds: 0.28, level: 0.9, decay: 2, attack: 0.05 },
      { wave: "noise", from: 2400, to: 300, at: 0.2, seconds: 0.3, level: 0.7, decay: 3 },
      { wave: "sine", from: 220, to: 110, seconds: 0.35, level: 0.7, decay: 3 },
    ],
  },
  // A thin ray: high, steady, gone.
  beam: {
    level: -20,
    layers: [
      { wave: "triangle", from: 1760, to: 1320, seconds: 0.34, level: 0.7, decay: 2 },
      { wave: "sine", from: 880, to: 660, seconds: 0.36, level: 0.7, decay: 2 },
      { wave: "noise", from: 7000, to: 3000, seconds: 0.25, level: 0.4, decay: 3 },
    ],
  },
  // Two notes, like a small bell that points at somebody.
  mark: {
    level: -20,
    layers: [
      { wave: "sine", from: 988, to: 988, seconds: 0.25, level: 0.9, decay: 4 },
      { wave: "sine", from: 1480, to: 1480, at: 0.12, seconds: 0.4, level: 0.9, decay: 3 },
    ],
  },
  // Two short, light blades.
  twinCut: {
    level: -23,
    layers: [
      { wave: "noise", from: 5200, to: 1800, seconds: 0.07, level: 1, decay: 4 },
      { wave: "noise", from: 6200, to: 2200, at: 0.08, seconds: 0.08, level: 1, decay: 4 },
      { wave: "triangle", from: 2100, to: 1700, at: 0.08, seconds: 0.06, level: 0.3, decay: 5 },
    ],
  },
  // Cloth and a blade, there and back.
  lunge: {
    level: -20,
    layers: [
      { wave: "noise", from: 900, to: 4200, seconds: 0.12, level: 0.9, decay: 2, attack: 0.02 },
      { wave: "noise", from: 5200, to: 900, at: 0.11, seconds: 0.16, level: 0.8, decay: 3 },
      { wave: "triangle", from: 1900, to: 1500, at: 0.1, seconds: 0.07, level: 0.4, decay: 5 },
    ],
  },
  // A low sweep over stone, and a stumble.
  trip: {
    level: -20,
    layers: [
      { wave: "noise", from: 700, to: 1900, seconds: 0.16, level: 1, decay: 2, attack: 0.03 },
      { wave: "triangle", from: 150, to: 80, at: 0.14, seconds: 0.14, level: 0.9, decay: 4 },
      { wave: "triangle", from: 120, to: 65, at: 0.25, seconds: 0.14, level: 0.8, decay: 4 },
    ],
  },
  // A muffled puff.
  soot: {
    level: -20,
    layers: [
      { wave: "noise", from: 1500, to: 160, seconds: 0.4, level: 1, decay: 3 },
      { wave: "triangle", from: 190, to: 70, seconds: 0.16, level: 0.6, decay: 4 },
    ],
  },
  // Two daggers ring against each other, faster and faster.
  quickHands: {
    level: -21,
    layers: [
      { wave: "triangle", from: 1900, to: 1750, seconds: 0.09, level: 0.7, decay: 5 },
      { wave: "triangle", from: 2060, to: 1910, at: 0.1, seconds: 0.09, level: 0.7, decay: 5 },
      { wave: "triangle", from: 2220, to: 2070, at: 0.18, seconds: 0.09, level: 0.7, decay: 5 },
      { wave: "triangle", from: 2380, to: 2230, at: 0.24, seconds: 0.09, level: 0.7, decay: 5 },
    ],
  },
  // A flurry from all sides.
  everywhere: {
    level: -17,
    layers: [
      { wave: "noise", from: 5600, to: 1500, at: 0.06, seconds: 0.1, level: 0.9, decay: 4 },
      { wave: "noise", from: 5300, to: 1500, at: 0.18, seconds: 0.1, level: 0.9, decay: 4 },
      { wave: "noise", from: 5000, to: 1500, at: 0.3, seconds: 0.1, level: 0.9, decay: 4 },
      { wave: "noise", from: 5600, to: 1500, at: 0.42, seconds: 0.1, level: 0.9, decay: 4 },
      { wave: "noise", from: 5300, to: 1500, at: 0.54, seconds: 0.1, level: 0.9, decay: 4 },
      { wave: "noise", from: 5000, to: 1500, at: 0.66, seconds: 0.1, level: 0.9, decay: 4 },
      { wave: "noise", from: 5600, to: 1500, at: 0.78, seconds: 0.1, level: 0.9, decay: 4 },
      { wave: "noise", from: 5300, to: 1500, at: 0.9, seconds: 0.1, level: 0.9, decay: 4 },
      { wave: "noise", from: 400, to: 2600, seconds: 0.5, level: 0.5, decay: 2, attack: 0.2 },
    ],
  },
  // "Hey, you!": two barks, the second one longer and falling.
  taunt: {
    level: -17,
    layers: [
      { wave: "square", from: 170, to: 260, seconds: 0.13, level: 0.6, decay: 1.5, attack: 0.02 },
      { wave: "noise", from: 1500, to: 900, seconds: 0.13, level: 0.6, decay: 2, attack: 0.02 },
      { wave: "square", from: 300, to: 190, at: 0.17, seconds: 0.32, level: 0.7, decay: 2.5 },
      { wave: "noise", from: 1800, to: 500, at: 0.17, seconds: 0.32, level: 0.6, decay: 3 },
    ],
  },
};

const wave = (shape: Wave, phase: number): number => {
  const turn = phase - Math.floor(phase);
  if (shape === "sine") return Math.sin(turn * Math.PI * 2);
  if (shape === "triangle") return 1 - 4 * Math.abs(turn - 0.5);
  return turn < 0.5 ? 1 : -1;
};

function addLayer(out: Float32Array, layer: Layer, rate: number, rng: Rng): void {
  const first = Math.round((layer.at ?? 0) * rate);
  const length = Math.round(layer.seconds * rate);
  const attack = Math.max(layer.attack ?? 0, FADE_IN_SECONDS);
  let phase = 0;
  let filtered = 0;
  for (let i = 0; i < length && first + i < out.length; i++) {
    const share = i / length;
    // Pitches are heard in ratios, so the glide is exponential.
    const pitch = layer.from * (layer.to / layer.from) ** share;
    let value: number;
    if (layer.wave === "noise") {
      const keep = Math.exp((-2 * Math.PI * pitch) / rate);
      filtered = keep * filtered + (1 - keep) * (rng.next() * 2 - 1);
      value = filtered;
    } else {
      phase += pitch / rate;
      value = wave(layer.wave, phase);
    }
    const rise = Math.min(i / rate / attack, 1);
    const tail = Math.min((length - i) / rate / FADE_OUT_SECONDS, 1);
    out[first + i]! += value * layer.level * rise * tail * Math.exp(-layer.decay * share);
  }
}

/** The loudest stretch of `seconds`, as a root mean square. */
export function loudestRms(samples: Float32Array, rate: number, seconds = 0.05): number {
  const window = Math.max(Math.round(seconds * rate), 1);
  let sum = 0;
  let best = 0;
  for (let i = 0; i < samples.length; i++) {
    sum += samples[i]! ** 2;
    if (i >= window) sum -= samples[i - window]! ** 2;
    best = Math.max(best, sum);
  }
  // A sound shorter than the window counts as if silence followed it, as it is heard.
  return Math.sqrt(best / window);
}

/** The same name and rate give the same samples every time. */
export function renderSound(name: SoundName, rate: number): Float32Array {
  const { level, layers } = RECIPES[name];
  const seconds = Math.max(...layers.map((l) => (l.at ?? 0) + l.seconds));
  const out = new Float32Array(Math.round(seconds * rate));
  const rng = new Rng(SOUND_NAMES.indexOf(name) + 1);
  for (const layer of layers) addLayer(out, layer, rate, rng);
  const peak = out.reduce((max, v) => Math.max(max, Math.abs(v)), 0);
  const gain = Math.min(10 ** (level / 20) / loudestRms(out, rate), PEAK_LIMIT / peak);
  for (let i = 0; i < out.length; i++) out[i]! *= gain;
  return out;
}
