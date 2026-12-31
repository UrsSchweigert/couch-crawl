/**
 * One secret on every dungeon floor: where it is, how it is solved and what has been found. It is
 * never in the way of the stairs. The design is in docs/specs/secrets.md.
 */
import type { SecretProgress } from "@couch-crawl/protocol";
import { TICK_RATE } from "./constants";
import { floorTicks } from "./hints";
import { hasFloorMap } from "./keeper";
import { Rng, shuffled } from "./rng";
import { FINAL_FLOOR } from "./run";
import { openSecret, type Point, type SecretKind } from "./room";
import type { Hero, World } from "./world";

const SECRET_SALT = 0x5ec2e7;
/** So long on a floor, and the map shows where the secret is. */
export const SECRET_HINT_TICKS = 5 * 60 * TICK_RATE;
export const STONE_RADIUS = 24;
/** So close to the pale wall one leans on it, and so long until it falls in. */
export const WALL_RANGE = 30;
export const WALL_TICKS = (3 * TICK_RATE) / 2;
export const CHEST_RANGE = 30;
export const STONE_TICKS = TICK_RATE / 2;
export const LAMP_RANGE = 30;
/** How long a lamp burns: all three have to burn at once. */
export const LAMP_TICKS = 8 * TICK_RATE;
/** Four kinds, three to a place, so that none has one twice. */
const KINDS: readonly SecretKind[] = ["wall", "stones", "lamps", "barrels"];

export interface SecretState {
  /** Stones trodden in their order; 1 once a hollow wall has fallen in. */
  step: number;
  /** By slot: the stone a hero stands on, or -1, and for how long. */
  stands: [spot: number, ticks: number][];
  /** By lamp: ticks left of its light. */
  lit: number[];
  /** How long the hollow wall has been leant on. */
  lean: number;
}

export const newSecretState = (): SecretState => ({
  step: 0,
  stands: [],
  lit: [0, 0, 0],
  lean: 0,
});

/** Which kind the floor of this level gets: by the run's seed, which is its seed less the level. */
export function secretKind(seed: number, level: number): SecretKind | undefined {
  if (level < 1 || level >= FINAL_FLOOR) return undefined;
  const place = Math.floor((level - 1) / 3);
  const rng = new Rng((((seed - level) >>> 0) ^ SECRET_SALT) + place * 0x9e37);
  return shuffled(rng, KINDS)[(level - 1) % 3];
}

const bit = (level: number): number => 1 << (level - 1);

/** The secrets that count for a boss, by its `EnemyType`: its place's three, or all nine. */
export function secretsOf(found: number, boss: number): { found: number; of: number } {
  if (boss === LAST_BOSS) return { found: foundCount(found), of: FINAL_FLOOR - 1 };
  return { found: foundCount(found & (0b111 << ((boss - FIRST_BOSS) * 3))), of: 3 };
}

/** So much tougher for each secret missing: 2.5 times at most for a place's boss, 5.5 the last. */
const TOUGH_A_SECRET = 0.5;

/** How many times as tough the secrets still missing make a boss, by its `EnemyType`. */
export function toughness(found: number, boss: number): number {
  const secrets = secretsOf(found, boss);
  return 1 + TOUGH_A_SECRET * (secrets.of - secrets.found);
}
const FIRST_BOSS = 10;
const LAST_BOSS = 13;
/** Every secret of the run. */
export const ALL_SECRETS = (1 << (FINAL_FLOOR - 1)) - 1;

/** The floor's secret has been found, in this visit or an earlier one. */
export const secretFound = (world: World): boolean =>
  !!world.room.secret && (world.found & bit(world.room.level!)) !== 0;

export const foundCount = (found: number): number => {
  let count = 0;
  for (let left = found; left > 0; left &= left - 1) count++;
  return count;
};

/** The map shows where to look. */
export const secretHinted = (world: World): boolean =>
  !!world.room.secret &&
  !secretFound(world) &&
  (floorTicks(world) >= SECRET_HINT_TICKS || hasFloorMap(world));

const near = (hero: Hero, at: Point, range: number): boolean =>
  Math.hypot(hero.x - at.x, hero.y - at.y) <= range;

/** Once per tick, after the heroes have moved and struck. */
export function stepSecret(world: World): void {
  const { secret } = world.room;
  if (!secret || secretFound(world)) return;
  // Downed heroes and those nobody steers count for nothing.
  const able = world.heroes.filter((h): h is Hero => !!h && h.health > 0 && !h.away);
  const state = world.secret;
  let solved: boolean;
  if (secret.kind === "wall") {
    if (state.step === 0) {
      const leant = able.some((h) => near(h, secret.spots[0]!, WALL_RANGE));
      state.lean = leant ? state.lean + 1 : 0;
      if (state.lean >= WALL_TICKS) {
        state.step = 1;
        world.room = openSecret(world.room);
      }
    }
    solved = state.step === 1 && able.some((h) => near(h, secret.chest!, CHEST_RANGE));
  } else if (secret.kind === "barrels") {
    solved = secret.containers.every((i) => world.broken[i]);
  } else if (secret.kind === "lamps") {
    secret.spots.forEach((spot, i) => {
      const touched = able.some((h) => near(h, spot, LAMP_RANGE));
      state.lit[i] = touched ? LAMP_TICKS : Math.max(state.lit[i]! - 1, 0);
    });
    solved = state.lit.every((left) => left > 0);
  } else {
    for (const hero of able) {
      const spot = secret.spots.findIndex((s) => near(hero, s, STONE_RADIUS));
      const before = state.stands[hero.slot];
      const ticks = before?.[0] === spot ? before[1] + 1 : 1;
      state.stands[hero.slot] = [spot, ticks];
      // Once for each time they step onto it.
      if (spot < 0 || ticks !== STONE_TICKS) continue;
      const dots = secret.order[spot]!;
      if (dots === state.step + 1) state.step++;
      else if (dots > state.step + 1) state.step = Math.max(state.step - 1, 0);
    }
    solved = state.step === secret.spots.length;
  }
  if (solved) world.found |= bit(world.room.level!);
}

/** What the players are shown of all this; the server sends it. */
export const secretProgress = (world: World): SecretProgress => ({
  found: world.found,
  beaten: world.bossesBeaten,
  step: world.secret.step,
  lit: world.secret.lit.map((left) => Math.ceil((10 * left) / LAMP_TICKS)),
  hint: secretHinted(world),
});
