/**
 * The stairs between floors, as far as they are looks: how high the steps carry a figure, how
 * much of the party has gathered, and what the sign says. The simulation decides who leaves
 * (stepExit in packages/sim/src/world.ts). No Phaser.
 */
import { STAIR_GATHER, type Point, type Room } from "@couch-crawl/sim";
import { STAIRS_DE } from "./german/stairs";
import { say } from "./keymap";
import { fill, inLanguage, namedBoss } from "./language";

/** World units per unit of tools/blender/stairs.py, whose sizes the numbers below repeat. */
const UNIT = 40;
/** Pixels on screen per unit of height. */
const HIGH = 98;
/** Half the opening of the stairs down. */
const SHAFT = { x: 0.76 * UNIT, y: 0.52 * UNIT };
const SLOPE_DOWN = (9 * 0.075 * HIGH) / (2 * SHAFT.x);
/** Deeper than this a figure's feet would show in front of the rim. */
const DEEPEST = 24;
const UP_HALF = 0.46 * UNIT;
const UP_FOOT = 0.66 * UNIT;
const UP_HEAD = 0.75 * UNIT;
const SLOPE_UP = (0.085 * HIGH) / (0.2 * UNIT);
const HIGHEST = 6 * 0.085 * HIGH;
/** From the side a figure gets on and off within this many units. */
const SIDE = 7;

/** The low stage of the yard (village.py). */
const STAGE_HALF = UNIT;
const STAGE_HIGH = 0.15 * HIGH;

const within = (value: number, low: number, high: number): number =>
  Math.max(low, Math.min(high, value));

/** Pixels by which whoever stands here is drawn higher (or lower) than the floor. */
export function stepHeight(room: Room, open: boolean, { x, y }: Point): number {
  const { exit, up, stage } = room;
  if (stage) {
    // Up over the edge, all round.
    const inside = STAGE_HALF - Math.max(Math.abs(x - stage.x), Math.abs(y - stage.y));
    if (inside > 0) return STAGE_HIGH * within(inside / SIDE, 0, 1);
  }
  if (exit && open) {
    const [dx, dy] = [x - exit.x, y - exit.y];
    const inside = within((SHAFT.y - Math.abs(dy)) / SIDE, 0, 1);
    if (inside > 0 && Math.abs(dx) < SHAFT.x) {
      const end = within((SHAFT.x - dx) / SIDE, 0, 1);
      return -Math.min((dx + SHAFT.x) * SLOPE_DOWN, DEEPEST) * inside * end;
    }
  }
  if (up) {
    const [dx, dy] = [x - up.x, y - up.y];
    const inside = within((UP_HALF + SIDE - Math.abs(dx)) / SIDE, 0, 1);
    if (inside > 0 && dy < UP_FOOT && dy > -UP_HEAD) {
      return within((UP_FOOT - dy) * SLOPE_UP, 0, HIGHEST) * inside;
    }
  }
  return 0;
}

/** At the stairs: the sign shows, and the practice is content. World units. */
export const STAIRS_NEAR = 190;

export interface Gathering {
  /** Standing heroes near the stairs, and how many there are: all have to be near. */
  near: number;
  party: number;
  /** How many have used the stairs, and how many have to: more than half. */
  here: number;
  needed: number;
}

export function gathering(
  at: Point,
  heroes: readonly (Point & { health: number; ready?: boolean })[],
): Gathering {
  const standing = heroes.filter((h) => h.health > 0);
  const near = standing.filter((h) => Math.hypot(h.x - at.x, h.y - at.y) <= STAIR_GATHER).length;
  return {
    near,
    party: standing.length,
    here: standing.filter((h) => h.ready).length,
    needed: Math.floor(standing.length / 2) + 1,
  };
}

/** The sign at the stairs. */
export function stairsSign(
  way: "up" | "down",
  open: boolean,
  { near, party, here, needed }: Gathering,
  joined: boolean,
  boss?: string,
): string {
  if (!open && boss) return `Stairs down: beat ${boss} to open them`;
  if (!open) return "Stairs down: they open when the run starts";
  const wait = near < party ? `everyone close: ${near} of ${party}` : "everyone is here";
  const count = `${Math.min(here, needed)} of ${needed}`;
  if (joined) return `Stairs ${way}: you are in (${count}), ${wait}`;
  return `Stairs ${way}: ${say("click them or press {use}")} to go (${count}), ${wait}`;
}

/** Only this sign has a German version (german/stairs.ts): with the secrets it is a story text. */
export const LAST_STAIRS = {
  beat: "Stairs down: beat {boss} to open them",
  shut: "Stairs down: they open when the run starts",
  leaving: "Going down: at once when everyone is close ({near} of {party})",
  down: "Down to the last hall: click or press {use}. All go, and there is no way back",
  casting: "Down to the Casting Hall: click or press {use}. All go, and there is no way back",
} as const;
const lastStairs = inLanguage(LAST_STAIRS, STAIRS_DE);

/**
 * The same at the stairs to the last hall, or to the `casting` one, which one hero is enough to take
 * for everybody.
 * `missing` is what they would leave behind (`missingLine`, `cardLine`).
 */
export function lastStairsSign(
  open: boolean,
  { near, party }: Gathering,
  departing: boolean,
  boss?: string,
  missing = "",
  casting = false,
): string {
  const words = lastStairs();
  if (!open) return boss ? fill(words.beat, { boss: namedBoss(boss) }) : words.shut;
  if (departing) return fill(words.leaving, { near, party });
  const line = say(casting ? words.casting : words.down);
  return missing ? `${line}\n${missing}` : line;
}

/** At stairs up that lead nowhere: those of the last hall, or while the party is going down. */
export const lockedSign = (departing: boolean): string =>
  departing ? "The party is about to go down" : "The door is locked: there is no way back";
