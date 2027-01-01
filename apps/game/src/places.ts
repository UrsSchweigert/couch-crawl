/**
 * How the places of the run differ to eye and ear: how bright they are, the tint of the stone, what
 * stands, lies and flies about, how they ring, and their trap. No Phaser.
 */
import { CASTING_HALL, FINAL_FLOOR, FOUNDRY, placeOf } from "@couch-crawl/sim";
import type { CritterKind } from "./critters";
import type { SproutName } from "./living";
import type { PlacePage } from "./pages";

export interface Standing {
  frame: string;
  /** World units from the wall's face to its middle. */
  out: number;
  /** Fits only walls that run along x. */
  alongX?: boolean;
}

/** What glows by itself without being a light: lights cost frame time, and these are many. */
export interface Glow {
  /** Of the halo, and the least brightness of the thing itself. */
  color: number;
  own: number;
  /** Screen pixels from the ground point up to its middle; its size, across and down. */
  rise: number;
  scale: readonly [number, number];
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
  /** No torches on the walls besides. */
  alone?: boolean;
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
  /** Where its floors, walls and own props are. */
  page: PlacePage;
  light: PlaceLight;
  echo: Echo;
  /** What its floors and walls are tinted with, where not like everywhere else (`STONE_TINT`). */
  stone?: number;
  /** A dark edge under the red of warnings, where the floor is bright or green. */
  warningEdge?: boolean;
  /** In place of a burning brazier. */
  lamp?: Lamp;
  standing: readonly Standing[];
  onWalls: readonly string[];
  /** Hangs all along the walls, one after the other. */
  wallRow?: string;
  /** Stands in place of `share` of the four pillars of a chamber. */
  pillar?: { frame: string; share: 1 | 2 };
  /** Large and flat, three by two cells in the open, in this share of the chambers. */
  spread?: { frame: string; often: number } | undefined;
  /** The quiet sound that is always there (`assets/sfx/`). */
  bed: string;
  /** Things on the floor, by how common they are, in the open and beside walls. */
  lying: readonly string[];
  byWalls: readonly string[];
  cobwebs: boolean;
  /** `stone`: its plate is a slab of the floor, and as dark. */
  trap: { armed: string; up: string; stone?: boolean };
  life?: PlaceLife | undefined;
}

export const GLOWS: Readonly<Record<string, Glow>> = {
  candles: { color: 0xffa040, own: 0xc09060, rise: 16, scale: [0.55, 0.55] },
  wallLampsx: { color: 0xffb050, own: 0xd0b080, rise: 60, scale: [0.75, 0.55] },
  wallLampsy: { color: 0xffb050, own: 0xd0b080, rise: 60, scale: [0.75, 0.55] },
  // Of the Foundry: melt, which shines by itself.
  lampFoundry: { color: 0xff9a3c, own: 0x8a7a6a, rise: 60, scale: [0.9, 0.7] },
  castingBed: { color: 0xff8a2c, own: 0x9a8a7a, rise: 0, scale: [1.3, 0.6] },
  castFontLit: { color: 0xffa040, own: 0xb0a090, rise: 70, scale: [1, 0.8] },
  furnaceMouthx: { color: 0xff8a2c, own: 0xa89480, rise: 30, scale: [0.9, 0.9] },
  furnaceMouthy: { color: 0xff8a2c, own: 0xa89480, rise: 30, scale: [0.9, 0.9] },
};

const SPIKES = { armed: "trapSpikesArmed", up: "trapSpikesUp", stone: true };

/** Nothing here looks as if it held loot: barrels and crates are the simulation's. */
const CRYPT: PlaceLook = {
  name: "The Crypt",
  page: "crypt",
  // The cellar: short sight, a warm lamp and many candles.
  light: { ambient: 0x1c1310, hero: 0xffcc98, radius: 430, power: 1.85, fires: 1.1 },
  echo: { seconds: 2.6, level: 0.6, dull: 0.7 },
  standing: [
    { frame: "candles", out: 6 },
    { frame: "candles", out: 6 },
    { frame: "urn1", out: 7 },
    { frame: "stump", out: 8 },
    { frame: "sheet0", out: 10 },
    { frame: "sheet1", out: 8 },
  ],
  onWalls: ["banner", "banner", "chains"],
  pillar: { frame: "statue", share: 1 },
  spread: { frame: "rug", often: 0.45 },
  bed: "bed-crypt",
  lying: [
    ...["dirt0", "dirt1", "dirt0", "dirt1", "damp0", "damp1", "damp0"],
    ...["rubble2", "rubble1", "bones0", "bones1", "grate"],
  ],
  byWalls: ["rubble0", "rubble1", "damp1", "rubble2"],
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
  // The walled garden at dusk: dim, but the whole room is seen.
  light: { ambient: 0x4a7470, hero: 0xe8f0d0, radius: 520, power: 2.2, fires: 1 },
  echo: { seconds: 0.5, level: 0.18, dull: 0.9 },
  warningEdge: true,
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
  pillar: { frame: "gardenTree", share: 1 },
  spread: { frame: "pool", often: 0.4 },
  bed: "bed-moss",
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
  // The winter fair: pale daylight off the snow.
  light: { ambient: 0x465674, hero: 0xf4f4ff, radius: 560, power: 1.1, fires: 0.75 },
  echo: { seconds: 1.4, level: 0.4, dull: 0.2 },
  warningEdge: true,
  lamp: { frame: "lanternIce", dx: -14, rise: 72, color: 0xb4d8ff, halo: 0x86b8ff },
  standing: [
    { frame: "iceBlock", out: 11 },
    { frame: "frozenCrate", out: 13 },
    { frame: "iciclePillar", out: 11 },
    { frame: "drift", out: 9, alongX: true },
    { frame: "drift", out: 9, alongX: true },
  ],
  onWalls: ["flags", "flags", "chains"],
  pillar: { frame: "iceStack", share: 2 },
  bed: "bed-ice",
  // No stains, whose brown looks like mud on the snow.
  lying: ["rubble2", "bones0", "bones1"],
  byWalls: ["rubble2"],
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
  standing: [],
  onWalls: [],
  lying: [],
  byWalls: [],
  spread: undefined,
  wallRow: "wallLamps",
  bed: "bed-final",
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

const FOUNDRY_LOOK: PlaceLook = {
  name: "The Old Foundry",
  page: "foundry",
  // As dark as elsewhere with lighting, and warm without.
  stone: 0xc8beb6,
  // Dark stone between lakes of light.
  light: { ambient: 0x3a3236, hero: 0xffe2c0, radius: 480, power: 1.7, fires: 1.1 },
  echo: { seconds: 2, level: 0.45, dull: 0.35 },
  warningEdge: true,
  lamp: {
    ...{ frame: "lampFoundry", dx: 0, rise: 64, alone: true },
    ...{ color: 0xffa548, halo: 0xff8a2c, motes: [0xffd060, 0xff7a20] },
  },
  standing: [
    { frame: "pigs", out: 12 },
    { frame: "cokeHeap", out: 12 },
    { frame: "lampRack", out: 9 },
    { frame: "anvil", out: 11 },
    { frame: "mouldBoxes", out: 12 },
  ],
  onWalls: ["tools", "hoist"],
  bed: "bed-foundry",
  lying: ["deadSlag0", "deadSlag1"],
  byWalls: ["deadSlag0", "deadSlag1"],
  cobwebs: false,
  trap: { armed: "trapSlagArmed", up: "trapSlagUp" },
  life: {
    ...{ byWalls: [], lying: [], often: { byWalls: 0, lying: 0 } },
    critters: ["rat", "rat", "beetle"],
    fog: 0x8a7868,
    // Sparks, which rise.
    air: { many: 40, fall: -18, tint: 0xffa858, size: [3, 6], alpha: [0.25, 0.6] },
    dust: 4,
  },
};

/** Bright, for four bosses and their warnings are to be told apart from the whole floor. */
const CASTING_HALL_LOOK: PlaceLook = {
  ...LAST_HALL,
  name: "The Casting Hall",
  page: "casting",
  wallRow: "furnaceMouth",
  stone: 0xf4e6d2,
  light: { ambient: 0x7c5426, hero: 0xffd48c, radius: 620, power: 1.7, fires: 1.3 },
  warningEdge: true,
  lamp: {
    frame: "castFontLit",
    dx: 0,
    rise: 70,
    color: 0xffb050,
    halo: 0xf08a28,
    motes: [0xffd890, 0xffa040],
  },
};

const PLACES = [CRYPT, MOSSWORKS, ICEHOUSE, FOUNDRY_LOOK];

/** Whose colours fiends and traps have on a floor (`EffectFrame.place`): in the Casting Hall the Foundry's. */
export const effectPlace = (level: number | undefined): number =>
  level === FINAL_FLOOR ? 0 : level === CASTING_HALL ? FOUNDRY : placeOf(level);

export const placeLook = (level: number | undefined): PlaceLook =>
  level === CASTING_HALL
    ? CASTING_HALL_LOOK
    : level === FINAL_FLOOR
      ? LAST_HALL
      : PLACES[placeOf(level)]!;
