/**
 * How the places of the run differ to the eye: the page of the atlas with their own pictures, the
 * tint of the Crypt's stone, their light, what stands and lies about, and their trap. No Phaser.
 */
import { FINAL_FLOOR, placeOf } from "@couch-crawl/sim";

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

export interface PlaceLook {
  name: string;
  /** Where its own pictures are; none for the Crypt, whose are always loaded. */
  page?: string;
  /** Multiplied with the tint of the stone. */
  floor: number;
  wall: number;
  /** The light the own hero carries; warm if left out. */
  heroLight?: number;
  /** In place of a burning brazier. */
  lamp?: Lamp;
  standing: readonly Standing[];
  onWalls: readonly string[];
  /** Things on the floor, by how common they are, in the open and beside walls. */
  lying: readonly string[];
  byWalls: readonly string[];
  cobwebs: boolean;
  trap: { armed: string; up: string };
}

const SPIKES = { armed: "trapSpikesArmed", up: "trapSpikesUp" };

/** Nothing here looks as if it held loot: barrels and crates are the simulation's. */
const CRYPT: PlaceLook = {
  name: "The Crypt",
  floor: 0xffffff,
  wall: 0xffffff,
  standing: [
    { frame: "urn1", out: 7 },
    { frame: "stump", out: 8 },
    { frame: "candles", out: 6 },
  ],
  onWalls: ["banner", "banner", "chains"],
  lying: [
    ...["dirt0", "dirt1", "dirt0", "dirt1", "damp0", "damp1", "damp0"],
    ...["rubble2", "rubble1", "moss0", "bones0", "bones1", "grate"],
  ],
  byWalls: ["rubble0", "rubble1", "moss0", "moss1", "damp1", "rubble2"],
  cobwebs: true,
  trap: SPIKES,
};

const MOSSWORKS: PlaceLook = {
  name: "The Mossworks",
  page: "moss",
  floor: 0x9cb470,
  wall: 0xc0826c,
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
};

const ICEHOUSE: PlaceLook = {
  name: "The Icehouse",
  page: "ice",
  floor: 0x9ac0ff,
  wall: 0xc8e0ff,
  heroLight: 0xdce8ff,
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
};

const LAST_HALL: PlaceLook = {
  ...CRYPT,
  name: "The Last Hall",
  page: "final",
  floor: 0xc0b0e0,
  wall: 0xb0a0d8,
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
