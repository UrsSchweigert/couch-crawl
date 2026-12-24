/**
 * How the places of the run differ to eye and ear: how bright they are, the tint of the stone, what
 * stands, lies and flies about, how they ring, and their trap. No Phaser.
 */
import { FINAL_FLOOR, placeOf } from "@couch-crawl/sim";
import type { CritterKind } from "./critters";
import type { SproutName } from "./living";

export interface Standing {
  frame: string;
  /** World units from the wall's face to its middle. */
  out: number;
}

export interface Lamp {
  frame: string;
  /** Screen pixels from its ground point to its light. */
  dx: number;
  rise: number;
  /** Of the light, and of the halo around it. */
  color: number;
  halo: number;
  /** What rises from it, if anything does. */
  motes?: readonly number[];
}

/** What grows, creeps and drifts about (living.ts), rendered by tools/blender/living.py. */
export interface PlaceLife {
  /** Small plants at the foot of walls, and in the open; repeated by how common they are. */
  byWalls: readonly SproutName[];
  lying: readonly SproutName[];
  /** The share of places by a wall, and of squares in the open, where something grows. */
  often: { byWalls: number; lying: number };
  critters: readonly CritterKind[];
  /** Around fires and lamps, or by themselves near the floor. */
  flyers?: { frame: "moth" | "firefly"; tint: number };
  /** The colour of the fog on the floor. */
  fog: number;
  air?: Air;
  /** Specks of dust that hang about each fire. */
  dust?: number;
  /** Heroes breathe clouds. */
  breath?: boolean;
}

/** What fills the air of a whole place: specks that sink or rise through the view. */
export interface Air {
  /** In a view of 1500 by 900 pixels. */
  many: number;
  /** Screen pixels a second, downwards. */
  fall: number;
  tint: number;
  /** Screen pixels across, at least and at most. */
  size: readonly [number, number];
  alpha: readonly [number, number];
}

/** How bright a place is: what tells the four apart first. */
export interface PlaceLight {
  /** Beyond every lamp. */
  ambient: number;
  /** The light the own hero carries, how far it reaches on screen and how strong it is. */
  hero: number;
  radius: number;
  power: number;
  /** Of the strength of fires and lamps. */
  fires: number;
}

/** How a place rings: for how long, how loud beside the sound itself, and how dull (0 to 1). */
export interface Echo {
  seconds: number;
  level: number;
  dull: number;
}

export interface PlaceLook {
  name: string;
  /** Where its own pictures are; none for the Crypt, whose are always loaded. */
  page?: string;
  /** Multiplied with the tint of the stone. */
  floor: number;
  wall: number;
  light: PlaceLight;
  echo: Echo;
  /** A dark edge under the red of warnings, where the floor is pale. */
  warningEdge?: boolean;
  /** In place of a burning brazier. */
  lamp?: Lamp;
  standing: readonly Standing[];
  onWalls: readonly string[];
  /** Things on the floor, by how common they are, in the open and beside walls. */
  lying: readonly string[];
  byWalls: readonly string[];
  cobwebs: boolean;
  trap: { armed: string; up: string };
  life?: PlaceLife | undefined;
}

const SPIKES = { armed: "trapSpikesArmed", up: "trapSpikesUp" };

/** Nothing here looks as if it held loot: barrels and crates are the simulation's. */
const CRYPT: PlaceLook = {
  name: "The Crypt",
  floor: 0xf0d0a8,
  wall: 0xf0c898,
  // The cellar: short sight, a warm lamp and many candles.
  light: { ambient: 0x1c1310, hero: 0xffcc98, radius: 430, power: 1.85, fires: 1.1 },
  echo: { seconds: 2.6, level: 0.6, dull: 0.7 },
  standing: [
    { frame: "candles", out: 6 },
    { frame: "candles", out: 6 },
    { frame: "urn1", out: 7 },
    { frame: "stump", out: 8 },
  ],
  onWalls: ["banner", "banner", "chains"],
  lying: [
    ...["dirt0", "dirt1", "dirt0", "dirt1", "damp0", "damp1", "damp0"],
    ...["rubble2", "rubble1", "moss0", "bones0", "bones1", "grate"],
  ],
  byWalls: ["rubble0", "rubble1", "moss0", "moss1", "damp1", "rubble2"],
  cobwebs: true,
  trap: SPIKES,
  life: {
    byWalls: ["roots", "roots", "weeds0", "weeds1", "weeds2", "shrooms0", "shrooms1"],
    lying: ["weeds0", "weeds1"],
    often: { byWalls: 0.17, lying: 0.16 },
    critters: ["rat", "rat", "beetle"],
    flyers: { frame: "moth", tint: 0xd8c4a0 },
    fog: 0x988c80,
    dust: 5,
  },
};

const MOSSWORKS: PlaceLook = {
  name: "The Mossworks",
  page: "moss",
  floor: 0x86b068,
  wall: 0xc88468,
  // The walled garden at dusk: dim, but the whole room is seen.
  light: { ambient: 0x4a7470, hero: 0xe8f0d0, radius: 520, power: 2.2, fires: 1 },
  echo: { seconds: 0.5, level: 0.18, dull: 0.9 },
  lamp: {
    frame: "lampMoss",
    dx: 0,
    rise: 72,
    // Bluer than the lamp looks: on the olive floor it turns teal, not the green of healing.
    color: 0x60bcf4,
    halo: 0x2fc8bc,
    motes: [0x9ffff0, 0x4fd8cc],
  },
  standing: [
    { frame: "fern", out: 9 },
    { frame: "planter", out: 9 },
    { frame: "mushroom", out: 11 },
  ],
  onWalls: ["chains"],
  lying: [
    ...["moss0", "moss1", "damp0", "damp1", "damp0", "dirt0", "dirt1"],
    ...["moss0", "rubble1", "bones0", "grate"],
  ],
  byWalls: ["moss0", "moss1", "moss0", "moss1", "damp1", "rubble0"],
  cobwebs: true,
  trap: { armed: "trapBogArmed", up: "trapBogUp" },
  life: {
    byWalls: ["roots", "clover0", "clover1", "weeds0", "weeds2", "shrooms0", "shrooms1"],
    lying: ["clover0", "clover1", "weeds1", "weeds2", "shrooms1"],
    often: { byWalls: 0.28, lying: 0.4 },
    critters: ["frog", "frog", "beetle"],
    flyers: { frame: "firefly", tint: 0xffc860 },
    fog: 0xa0d8c8,
    // Spores, which rise.
    air: { many: 34, fall: -9, tint: 0xd8f0b0, size: [3, 6], alpha: [0.2, 0.45] },
  },
};

const ICEHOUSE: PlaceLook = {
  name: "The Icehouse",
  page: "ice",
  floor: 0xdcf0ff,
  wall: 0xc4e0ff,
  // The winter fair: pale daylight off the snow.
  light: { ambient: 0x465674, hero: 0xf4f4ff, radius: 560, power: 1.1, fires: 0.75 },
  echo: { seconds: 1.4, level: 0.4, dull: 0.2 },
  warningEdge: true,
  lamp: { frame: "lanternIce", dx: -14, rise: 72, color: 0xb4d8ff, halo: 0x86b8ff },
  standing: [
    { frame: "iceBlock", out: 11 },
    { frame: "frozenCrate", out: 13 },
    { frame: "iciclePillar", out: 11 },
  ],
  onWalls: ["chains"],
  lying: ["damp0", "damp1", "damp0", "rubble1", "rubble2", "bones0", "bones1", "grate"],
  byWalls: ["rubble0", "rubble1", "rubble2", "damp1"],
  cobwebs: false,
  trap: { armed: "trapFrostArmed", up: "trapFrostUp" },
  life: {
    byWalls: ["frost", "frost", "frost0", "straw"],
    lying: ["frost0", "straw"],
    often: { byWalls: 0.17, lying: 0.12 },
    critters: ["mouse"],
    flyers: { frame: "moth", tint: 0xc4d8f0 },
    fog: 0xa8bcd8,
    air: { many: 170, fall: 24, tint: 0xe4eeff, size: [6, 11], alpha: [0.3, 0.6] },
    breath: true,
  },
};

const LAST_HALL: PlaceLook = {
  ...CRYPT,
  name: "The Last Hall",
  page: "final",
  // Nothing may distract from the puzzles.
  life: undefined,
  floor: 0xc0b0e0,
  wall: 0xb0a0d8,
  light: { ambient: 0x140c22, hero: 0xe8d0ff, radius: 465, power: 1.6, fires: 1 },
  echo: { seconds: 3.2, level: 0.55, dull: 0.4 },
  lamp: {
    frame: "finalBrazierLit",
    dx: 0,
    rise: 78,
    color: 0xf0a0ff,
    halo: 0xd070f0,
    motes: [0xffd0ff, 0xe080ff],
  },
};

const PLACES = [CRYPT, MOSSWORKS, ICEHOUSE];

export const placeLook = (level: number | undefined): PlaceLook =>
  level === FINAL_FLOOR ? LAST_HALL : PLACES[placeOf(level)]!;
