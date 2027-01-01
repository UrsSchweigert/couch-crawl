/**
 * Which recorded clips stand in for which sound: the files in `public/assets/sfx/` (source and
 * licence in the README there). A sound without a family is always synthesised, and so is one
 * whose clip is not loaded; a fiend's calls (`CALLS`) are silent then. No DOM or Phaser imports, so it is tested in Node.
 */
import { EnemyType, FINAL_FLOOR, bossOf, isBoss } from "@couch-crawl/sim";
import type { SoundName } from "./soundSynth";

/** `gain` sets the families against each other; the files are equally loud but for the taunt. */
/** A fiend's six-or-five sounds, at the same gains for all of them. */
const GAINS = {
  notice: 0.4,
  windup: 0.45,
  attack: 0.55,
  hit: 0.6,
  death: 0.7,
  charge: 0.55,
  shield: 0.7,
} as const;
type Deed = keyof typeof GAINS;
/** The bosses are louder than what they call: each of these is rare and tells the party something. */
const BOSS_GAINS: Record<Deed, number> = {
  notice: 1,
  windup: 0.65,
  attack: 0.75,
  hit: 0.6,
  death: 1,
  charge: 0.7,
  shield: 0.8,
};

const DEEDS = ["notice", "windup", "attack", "hit", "death"] as const;

/** The voice of each fiend and boss, by `EnemyType`, and what it is heard doing. */
const VOICES = {
  [EnemyType.Mudling]: ["mudling", DEEDS],
  [EnemyType.Puffcap]: ["puffcap", DEEDS],
  [EnemyType.Boulderback]: ["boulderback", [...DEEDS, "charge"]],
  [EnemyType.Bramblet]: ["bramblet", DEEDS],
  [EnemyType.Bogbelly]: ["bogbelly", DEEDS],
  [EnemyType.Stumphorn]: ["stumphorn", [...DEEDS, "charge"]],
  [EnemyType.Frostling]: ["frostling", DEEDS],
  [EnemyType.RimeSpitter]: ["rimespitter", DEEDS],
  [EnemyType.Snowroller]: ["snowroller", [...DEEDS, "charge"]],
  [EnemyType.Clapper]: ["clapper", DEEDS],
  [EnemyType.Morel]: ["morel", [...DEEDS, "charge"]],
  [EnemyType.Hog]: ["hog", [...DEEDS, "charge"]],
  [EnemyType.King]: ["finalboss", [...DEEDS, "shield"]],
} as const;
type Voice = (typeof VOICES)[keyof typeof VOICES][0];

const OWN_FAMILIES = {
  "sword-slash": { variants: 3, gain: 0.45 },
  "hero-hurt": { variants: 3, gain: 1 },
  "heal-bloom": { variants: 3, gain: 0.7 },
  /** Louder files than the others. */
  taunt: { variants: 3, gain: 0.5 },
  // The fourth abilities and the ultimates.
  brace: { variants: 1, gain: 0.6 },
  guardian: { variants: 1, gain: 0.8 },
  inspire: { variants: 1, gain: 0.7 },
  "new-dawn": { variants: 1, gain: 0.8 },
  "fire-arrow": { variants: 1, gain: 0.55 },
  "arrow-rain": { variants: 1, gain: 0.7 },
  // The Battlemage and the Rogue. Their basic attacks are heard all the time, so they are quiet.
  orb: { variants: 3, gain: 0.4 },
  "moon-cast": { variants: 1, gain: 0.45 },
  pillar: { variants: 1, gain: 0.7 },
  moonrise: { variants: 1, gain: 0.9 },
  tide: { variants: 1, gain: 0.6 },
  beam: { variants: 1, gain: 0.5 },
  mark: { variants: 1, gain: 0.6 },
  "twin-cut": { variants: 3, gain: 0.4 },
  lunge: { variants: 1, gain: 0.55 },
  trip: { variants: 1, gain: 0.6 },
  soot: { variants: 1, gain: 0.6 },
  "quick-hands": { variants: 1, gain: 0.5 },
  everywhere: { variants: 1, gain: 0.7 },
  "win-pop": { variants: 1, gain: 0.8 },
  "game-over": { variants: 1, gain: 0.9 },
  // The dungeon itself. The files differ in loudness, so the gains even them out.
  "door-creak": { variants: 3, gain: 0.9 },
  "barrel-break": { variants: 3, gain: 0.6 },
  "rat-scurry": { variants: 3, gain: 0.4 },
  "water-drip": { variants: 3, gain: 5 },
  "bog-bubble": { variants: 3, gain: 0.3 },
  "frost-wind": { variants: 3, gain: 0.2 },
  "slag-bubble": { variants: 3, gain: 0.35 },
  // A fallen elite of the Foundry: it hisses, then it bursts.
  "slag-hiss": { variants: 1, gain: 0.5 },
  "slag-burst": { variants: 1, gain: 0.9 },
  // What fiends and bosses leave on a hero, and the Supper bell.
  "burr-shake": { variants: 1, gain: 0.7 },
  burrs: { variants: 1, gain: 0.8 },
  snuffed: { variants: 1, gain: 0.9 },
  relief: { variants: 1, gain: 0.8 },
  poisoned: { variants: 1, gain: 0.8 },
  confused: { variants: 1, gain: 0.8 },
  "bell-warning": { variants: 1, gain: 1 },
  "bell-fall": { variants: 1, gain: 1 },
};

/** What a secret does to the bosses it weakens (screams.ts): one clip each. */
const SCREAMERS = [EnemyType.Clapper, EnemyType.Morel, EnemyType.Hog, EnemyType.King] as const;
const SCREAM = { variants: 1, gain: 1 };
type Scream = `${(typeof VOICES)[(typeof SCREAMERS)[number]][0]}-scream`;

export type ClipFamily = keyof typeof OWN_FAMILIES | `${Voice}-${Deed}` | Scream;

/** `gain` sets the families against each other; the files are equally loud but for the taunt. */
export const CLIP_FAMILIES = {
  ...OWN_FAMILIES,
  ...Object.fromEntries(
    Object.entries(VOICES).flatMap(([type, [voice, deeds]]) =>
      deeds.map((deed) => {
        const gain = (isBoss(Number(type)) ? BOSS_GAINS : GAINS)[deed];
        return [`${voice}-${deed}`, { variants: 3, gain }];
      }),
    ),
  ),
  ...Object.fromEntries(SCREAMERS.map((type) => [`${VOICES[type][0]}-scream`, SCREAM])),
} as Readonly<Record<ClipFamily, { variants: number; gain: number }>>;

/** The families of a boss are large and heard on four floors only: loaded when it is there. */
export const bossFamilies = (type: number): ClipFamily[] => {
  if (!isBoss(type)) return [];
  const [voice, deeds] = VOICES[type as keyof typeof VOICES];
  return deeds.map((deed): ClipFamily => `${voice}-${deed}`);
};
export const screamFamily = (type: number): ClipFamily | undefined => {
  const boss = SCREAMERS.find((each) => each === type);
  return boss && `${VOICES[boss][0]}-scream`;
};
/** The screams that can be heard on a floor with a secret: its place's boss, and the last one. */
export const screamsOn = (level: number): ClipFamily[] =>
  level >= 1 && level < FINAL_FLOOR
    ? [9 + bossOf(level), EnemyType.King].flatMap((type) => screamFamily(type) ?? [])
    : [];
export const isBossFamily = (family: ClipFamily): boolean =>
  family.endsWith("-scream") ||
  Object.values(EnemyType).some((type) => bossFamilies(type).includes(family));

/** What a fiend does that is only heard from a clip: nothing is synthesised for these. */
export const CALLS = ["notice", "windup", "attack", "shield", "scream"] as const;
export type CallName = (typeof CALLS)[number];
/** Heard from a clip only, as the calls are: doors, barrels, small animals and the place itself. */
export const PLACE_SOUNDS = ["creak", "smash", "scurry", "drip", "bubble", "wind", "slag"] as const;
export type PlaceSound = (typeof PLACE_SOUNDS)[number];
/** The same for burrs, a dark lamp, poison, confusion, their end, the Supper bell, and what bursts. */
export const PLIGHT_SOUNDS = [
  "shake",
  "burrs",
  "snuffed",
  "relief",
  "poisoned",
  "confused",
  "bellWarn",
  "bellFall",
  "hiss",
  "burst",
] as const;
export type PlightSound = (typeof PLIGHT_SOUNDS)[number];
export type CueName = SoundName | CallName | PlaceSound | PlightSound;
export const isClipOnly = (name: CueName): name is CallName | PlaceSound | PlightSound =>
  isCall(name) || ([...PLACE_SOUNDS, ...PLIGHT_SOUNDS] as readonly string[]).includes(name);
export const isCall = (name: CueName): name is CallName =>
  (CALLS as readonly string[]).includes(name);

const SOUNDS: Partial<Record<CueName, ClipFamily>> = {
  creak: "door-creak",
  smash: "barrel-break",
  scurry: "rat-scurry",
  drip: "water-drip",
  bubble: "bog-bubble",
  wind: "frost-wind",
  slag: "slag-bubble",
  hiss: "slag-hiss",
  burst: "slag-burst",
  shake: "burr-shake",
  burrs: "burrs",
  snuffed: "snuffed",
  relief: "relief",
  poisoned: "poisoned",
  confused: "confused",
  bellWarn: "bell-warning",
  bellFall: "bell-fall",
  swing: "sword-slash",
  hurt: "hero-hurt",
  heal: "heal-bloom",
  roar: "boulderback-charge",
  taunt: "taunt",
  brace: "brace",
  guardian: "guardian",
  inspire: "inspire",
  newDawn: "new-dawn",
  fireArrow: "fire-arrow",
  arrowRain: "arrow-rain",
  orb: "orb",
  moonCast: "moon-cast",
  pillar: "pillar",
  moonrise: "moonrise",
  tide: "tide",
  beam: "beam",
  mark: "mark",
  twinCut: "twin-cut",
  lunge: "lunge",
  trip: "trip",
  soot: "soot",
  quickHands: "quick-hands",
  everywhere: "everywhere",
  cleared: "win-pop",
  over: "game-over",
};

/** `fiend` is the `EnemyType` of the enemy that makes the sound. */
export function clipFamily(name: CueName, fiend?: number): ClipFamily | undefined {
  if (name === "scream") return fiend === undefined ? undefined : screamFamily(fiend);
  const deed: Deed | undefined =
    name === "kill"
      ? "death"
      : name === "hit" || isCall(name)
        ? name
        : name === "roar" && fiend !== undefined
          ? "charge"
          : undefined;
  if (!deed) return SOUNDS[name];
  const voice = fiend === undefined ? undefined : VOICES[fiend as keyof typeof VOICES];
  if (!voice || !(voice[1] as readonly Deed[]).includes(deed)) return undefined;
  return `${voice[0]}-${deed}`;
}

/** Relative, like the atlas, so it works under any base path. `variant` counts from 0. */
export const clipPath = (family: ClipFamily, variant: number): string =>
  `assets/sfx/${family}-${variant + 1}.mp3`;
