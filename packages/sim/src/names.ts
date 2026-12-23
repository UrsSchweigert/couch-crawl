/**
 * The names of the elite fiends. They follow from the run's seed, so everybody sees the same ones,
 * and no two elites of a run share one. All are made up for this game, easy to say aloud, and none
 * is a first name on its own: nobody in the party should find themselves among the fiends. The
 * design is in docs/specs/enemies.md, "Elites".
 */
import { ELITE_PACKS } from "./floor";
import { Rng, shuffled } from "./rng";
import type { Room } from "./room";
import { placeOf } from "./run";

/** By place; more than the elites of its three floors. */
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
  ],
];

const NAME_SALT = 0xe117e;
const FLOORS_PER_PLACE = 3;

const known = new WeakMap<Room, readonly string[]>();

/** Those of a floor, in the order of its elite packs. */
function namesOn(room: Room): readonly string[] {
  let names = known.get(room);
  if (!names) {
    const level = Math.max(room.level ?? 1, 1);
    const place = placeOf(level);
    // The seed of a floor is that of the run and its level.
    const run = ((room.seed ?? 0) - level) >>> 0;
    const first = ((level - 1) % FLOORS_PER_PLACE) * ELITE_PACKS;
    names = shuffled(new Rng((run ^ NAME_SALT) + place * 0x9e37), ELITE_NAMES[place]!).slice(
      first,
      first + ELITE_PACKS,
    );
    known.set(room, names);
  }
  return names;
}

/** The name of an elite: `nth` counts the elite packs of its floor from 0 (`Enemy.nth`). */
export const eliteName = (room: Room, nth: number): string | undefined => namesOn(room)[nth];
