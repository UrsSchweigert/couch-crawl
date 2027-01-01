/**
 * The names of the elite fiends. They follow from the run's seed, so everybody sees the same ones,
 * and no two elites of a session share one, over `RUNS_APART` runs of it. All are made up for this game, easy to say aloud, and none
 * is a first name on its own: nobody in the party should find themselves among the fiends. The
 * design is in docs/specs/enemies.md, "Elites".
 */
import { ELITE_PACKS, FOUNDRY_ELITES } from "./floor";
import { Rng, shuffled } from "./rng";
import type { Room } from "./room";
import { FOUNDRY, FOUNDRY_FIRST, placeOf } from "./run";

/**
 * By place; enough for the elites of its three floors in `RUNS_APART` runs. For the Foundry there are
 * enough for two: nobody gets there a third time in one session.
 */
export const ELITE_NAMES: readonly (readonly string[])[] = [
  // The Crypt: stone, dust, candles and bones.
  [
    "Cobblechin",
    "Dustwhistle",
    "Candlenose",
    "Old Mortarface",
    "Grumblestone",
    "Lord Cobweb",
    "Lady Rubble",
    "Creakbones",
    "Crumbletoe",
    "Count Rattlelid",
    "Gravelgrin",
    "Wobblebrick",
    "Auntie Dusk",
    "Captain Cellar",
    "Stubblewax",
    "Sir Slab",
    "Uncle Urn",
    "Duke Plinth",
    "Tallowtoes",
    "Marrowmunch",
    "Old Gravestone",
    "Lady Waxwick",
    "Skullpudding",
    "Dame Dustpan",
    "Chalkfingers",
    "Rumblecask",
    "Sir Waxworth",
    "Bonebiscuit",
    "Cindersnout",
    "Count Clatter",
    "Mortarmitten",
    "Grimblewick",
    "Uncle Gargoyle",
    "Pebblejaw",
    "Lord Tombstub",
    "Auntie Ashpan",
    "Lanternlick",
    "Dustbunion",
    "Captain Coffin",
    "Rattleknees",
    "Duke Doorstop",
    "Snuffwick",
    "Crackplaster",
    "Hollowhum",
    "Granitegums",
    "Sir Creaksalot",
    "Baron Brickdust",
    "Waxwhiskers",
  ],
  // The Mossworks: ponds, pipes and everything that grows there.
  [
    "Mosswhisker",
    "Pipegurgle",
    "Old Drizzle",
    "Fernbeard",
    "Lady Duckweed",
    "Squelchwick",
    "Dripsworth",
    "Count Compost",
    "Reedwarble",
    "Sir Sludge",
    "Mulchmaw",
    "Auntie Algae",
    "Captain Gutter",
    "Lichenlip",
    "Lord Lilypad",
    "Uncle Marsh",
    "Bramblechops",
    "Swampsock",
    "Toadbarnacle",
    "Puddlechomp",
    "Old Soggyboots",
    "Lady Nettle",
    "Mildewmop",
    "Sir Splosh",
    "Gurglegut",
    "Count Croaker",
    "Ferncrumpet",
    "Slimewhistle",
    "Uncle Drain",
    "Rootnibbler",
    "Auntie Murk",
    "Bogmitten",
    "Captain Cistern",
    "Sprigsneeze",
    "Duke Dampsock",
    "Weedwobble",
    "Lord Leakpipe",
    "Mushroomnose",
    "Snailspoon",
    "Dame Drizzlecap",
    "Gutterplum",
    "Mudcrumpet",
    "Willowgrump",
    "Spongefoot",
    "Baron Bogwater",
    "Newtnoodle",
    "Peatwhisker",
    "Slugsprocket",
  ],
  // The Icehouse: snow, ice and cold feet.
  [
    "Sleetnose",
    "Old Chilblain",
    "Lady Icicle",
    "Count Coldfeet",
    "Shiverchin",
    "Sir Slush",
    "Crackletooth",
    "Auntie Blizzard",
    "Captain Hailstone",
    "Snowgrumble",
    "Frostbiscuit",
    "Driftbelly",
    "Lord Permafrost",
    "Numbtoes",
    "Duke Snowdrift",
    "Rimebeard",
    "Mittenmuncher",
    "Uncle Zero",
    "Frostnibble",
    "Old Shiverbones",
    "Lady Hoarfrost",
    "Sir Shudder",
    "Icebucket",
    "Count Brrr",
    "Slushpuddle",
    "Chattertusk",
    "Auntie Sorbet",
    "Captain Frostbite",
    "Glaciergrump",
    "Numbnose",
    "Freezerburn",
    "Uncle Flurry",
    "Snowpudding",
    "Duke Thawless",
    "Hailknuckle",
    "Polarwobble",
    "Lord Shiverton",
    "Iciclechin",
    "Dame Frostfern",
    "Blizzardbelly",
    "Sledgesnout",
    "Coldporridge",
    "Frozenpea",
    "Baron Brittle",
    "Sniffleton",
    "Woollysocks",
    "Crunchfrost",
    "Icenoodle",
  ],
  // The Old Foundry: iron, soot and what is too hot to touch.
  [
    "Clinkerjaw",
    "Slagwhistle",
    "Old Crucible",
    "Sootknuckle",
    "Lady Firebrick",
    "Count Furnace",
    "Bellowsbreath",
    "Anvilchin",
    "Sir Scorch",
    "Ironmuffin",
    "Auntie Ember",
    "Ladlefoot",
    "Captain Cokeheap",
    "Rustbucket",
    "Smeltsworth",
    "Uncle Tongs",
    "Hammertoes",
    "Duke Dross",
    "Blisterboot",
    "Pokerface",
    "Lord Ashbucket",
    "Grateling",
    "Cinderbiscuit",
    "Dame Brazier",
    "Ingotnose",
    "Scaldwick",
    "Old Bellows",
    "Moltenmop",
    "Rivetgrin",
    "Baron Boiler",
    "Singebeard",
    "Sir Sizzle",
    "Castironpan",
    "Charknuckle",
    "Lady Smelter",
    "Hotshovel",
    "Count Clinker",
    "Smokewhisker",
    "Flueblocker",
    "Uncle Smithy",
    "Kilnpudding",
    "Overcookie",
    "Captain Chimney",
    "Gasketgums",
    "Scorchcrumpet",
    "Duke Damper",
    "Stokerchops",
    "Blastwobble",
    "Auntie Andiron",
    "Toastrack",
    "Lord Ladle",
    "Burntporridge",
    "Steamwhistle",
    "Dame Doorplate",
    "Fireguard",
    "Old Pigiron",
    "Pourspout",
    "Sir Spatter",
    "Nailbiter",
    "Baron Blowtorch",
  ],
];

const NAME_SALT = 0xe117e;
const FLOORS_PER_PLACE = 3;
/** The names one run takes of a place: two floors of elite packs and the two of the boss floor. */
const PER_RUN = 2 * ELITE_PACKS + 2;
const PER_RUN_FOUNDRY = 2 * FOUNDRY_ELITES;
export const RUNS_APART = 4;

/**
 * From one run of a session to the next. A floor's seed is its run's and its level, so the step is
 * wider than there are levels: no new run walks a floor of an earlier one.
 */
export const RUN_STEP = 16;

/**
 * The seed of a session's first floor, from any random number. Above the step, a byte of a run's
 * seed counts the runs of the session; the rest says whose names they share.
 */
export const firstSeed = (random: number, level: number): number =>
  (((random << 12) >>> 0) + level) >>> 0;

const known = new WeakMap<Room, readonly string[]>();

/** Those of a floor, in the order of its elite packs. */
function namesOn(room: Room): readonly string[] {
  let names = known.get(room);
  if (!names) {
    const level = Math.max(room.level ?? 1, 1);
    const place = placeOf(level);
    // The seed of a floor is that of the run and its level.
    const run = ((room.seed ?? 0) - level) >>> 0;
    const list = shuffled(
      new Rng(((run >>> 12) ^ NAME_SALT) + place * 0x9e37),
      ELITE_NAMES[place]!,
    );
    const nthRun = (run >>> 4) & 0xff;
    const [count, first] =
      place === FOUNDRY
        ? [FOUNDRY_ELITES, nthRun * PER_RUN_FOUNDRY + (level - FOUNDRY_FIRST) * FOUNDRY_ELITES]
        : [ELITE_PACKS, nthRun * PER_RUN + ((level - 1) % FLOORS_PER_PLACE) * ELITE_PACKS];
    names = Array.from({ length: count }, (_, nth) => list[(first + nth) % list.length]!);
    known.set(room, names);
  }
  return names;
}

/** The name of an elite: `nth` counts the elite packs of its floor from 0 (`Enemy.nth`). */
export const eliteName = (room: Room, nth: number): string | undefined => namesOn(room)[nth];
