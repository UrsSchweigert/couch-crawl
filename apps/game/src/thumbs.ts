/**
 * Playing with two thumbs (docs/specs/solo-app.md, "Layout A"): what the stick and the buttons of a
 * phone mean. It makes the same input that a keyboard and a mouse make, so the simulation knows nothing
 * of it. The page's side is thumbView.ts. No DOM and no Phaser, so it is tested in Node.
 */
import { Button, HeroClass, type HeroClassValue } from "@couch-crawl/protocol";
import {
  Action,
  CLASSES,
  DOOR_REACH,
  EARLY_PRESS_TICKS,
  SHRINE_RADIUS,
  STAIR_RADIUS,
  TILE_SIZE,
  type HeroInput,
  type Point,
} from "@couch-crawl/sim";
import { TAP_TICKS } from "./input";
import { SHOT_SLACK, STRIKE_AIM_TICKS, type Target } from "./mouse";
import { screenDirToWorld } from "./view";

const NOWHERE: Point = { x: 0, y: 0 };
const apart = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);
/** From one place to another, with a length of 1; none between two that are the same. */
function towards(from: Point, to: Point): Point | undefined {
  const length = apart(from, to);
  return length > 0 ? { x: (to.x - from.x) / length, y: (to.y - from.y) / length } : undefined;
}

/** A thumb this share of the ring away from where it landed walks: less is a thumb at rest. */
const DEAD = 0.18;
/** Pushed further than this many rings, the thumb takes the stick along, so that turning back is short. */
const LEASH = 1.25;

/** A thumb takes hold of a stick that stays in its place from as far as this, in rings. */
const HOLD = 1.6;

/** The stick: it stands where the thumb landed. In CSS pixels, directions as on the screen. */
export class Stick {
  base: Point | undefined;
  /** It stays where it is, and the thumb has to come to it. */
  private stays = false;
  private thumb: Point = NOWHERE;
  private radius = 1;

  /** `radius`: of the ring. `rest`: where the stick stands, if it stays. False: too far from it. */
  press(at: Point, radius: number, rest?: Point): boolean {
    if (rest && apart(rest, at) > HOLD * radius) return false;
    this.radius = radius;
    this.stays = rest !== undefined;
    this.thumb = at;
    this.base = rest ?? at;
    return true;
  }

  move(at: Point): void {
    if (!this.base) return;
    this.thumb = at;
    if (this.stays) return;
    const long = apart(this.base, at) - LEASH * this.radius;
    const way = towards(this.base, at);
    if (way && long > 0)
      this.base = { x: this.base.x + way.x * long, y: this.base.y + way.y * long };
  }

  release(): void {
    this.base = undefined;
  }

  /** Where the knob is, in rings from the middle: never outside. */
  get knob(): Point {
    if (!this.base) return NOWHERE;
    const [x, y] = [this.thumb.x - this.base.x, this.thumb.y - this.base.y];
    const over = Math.max(Math.hypot(x, y) / this.radius, 1) * this.radius;
    return { x: x / over, y: y / over };
  }

  /** The way the hero goes, at full speed: walking slowly is of no use in this game. */
  get way(): Point | undefined {
    const { knob } = this;
    return Math.hypot(knob.x, knob.y) < DEAD ? undefined : towards(NOWHERE, knob);
  }
}

/** A thumb that rolls a little as it taps does not aim. */
const ROLL = 14;

/**
 * A finger on the window of a skill. "held": not away from it yet, so letting go is a tap. "aimed": let
 * go to use it that way. "back": over the window again, so letting go does nothing.
 */
export class Drag {
  phase: "held" | "aimed" | "back" = "held";
  /** From the window to the finger, on the screen. */
  way: Point = NOWHERE;

  /** `middle` and `radius`: of the window. */
  constructor(
    private readonly landed: Point,
    private readonly middle: Point,
    private readonly radius: number,
  ) {}

  move(at: Point): void {
    if (apart(this.middle, at) <= this.radius) {
      if (this.phase === "aimed") this.phase = "back";
    } else if (this.phase !== "held" || apart(this.landed, at) >= ROLL) this.phase = "aimed";
    this.way = towards(this.middle, at) ?? this.way;
  }
}

/** Turned at most this far from where the stick points, a fiend is where it points. */
const AHEAD = Math.cos(Math.PI / 3);
/** What is under attack stays so until another is this much nearer: no swinging to and fro. */
const LOYAL = 24;

/**
 * Whom an attack is for: the nearest in reach where the stick points, or if nobody is there the nearest
 * all round. `seen`: no wall is between. `reach` counts to the edge of the figure.
 */
export function nearestTarget<T extends Target>(
  from: Point,
  way: Point | undefined,
  targets: readonly T[],
  reach: number,
  seen: (at: Point) => boolean,
  last?: number,
): T | undefined {
  const rated = targets.flatMap((target) => {
    const far = apart(from, target) - target.radius;
    if (far > reach) return [];
    const to = towards(from, target);
    const aside = way && to && to.x * way.x + to.y * way.y < AHEAD;
    return [{ target, rank: far + (aside ? 10_000 : 0) - (target.id === last ? LOYAL : 0) }];
  });
  rated.sort((a, b) => a.rank - b.rank);
  // Looking through the whole room is dear: only until the first that can be seen.
  return rated.find(({ target }) => seen(target))?.target;
}

/** A Warrior who stands still steps up to a fiend this far out of reach. */
const STEP_UP = 70;
/** Barrels and crates are hit only this near, and only with no fiend in reach. */
const THINGS_NEAR = 110;

/** How far the attack gets from the middle of the hero to the edge of whom it is for. */
const attackReach = (heroClass: HeroClassValue): number => {
  const { attack, ranged } = CLASSES[heroClass];
  return attack.range + (ranged ? -SHOT_SLACK : -4);
};

/** What the thumbs have to know of the room. World units. */
export interface Sight {
  hero: Point;
  heroClass: HeroClassValue;
  fiends: readonly Target[];
  /** Barrels and crates still whole. */
  things: readonly Target[];
  /** No wall between the hero and there. */
  seen: (at: Point) => boolean;
  /** Confused: the simulation turns the stick round. */
  turned: boolean;
  /** The way the hero looks, for who does not want the attack to find somebody by itself. */
  looks?: Point;
}

/** Whether a skill goes one way, for somebody, or all round the hero. */
export function kindOf(heroClass: HeroClassValue, skill: number): "way" | "friend" | "round" {
  const { action, cos } = CLASSES[heroClass].skills[skill]!;
  if (action === Action.Mend || action === Action.HealingCircle) return "friend";
  return cos > -1 ? "way" : "round";
}

/** The same, where nobody is there to choose: then a skill for a friend is for oneself. */
export function useOf(
  heroClass: HeroClassValue,
  skill: number,
  friends: number,
): ReturnType<typeof kindOf> {
  const kind = kindOf(heroClass, skill);
  return kind === "friend" && friends === 0 ? "round" : kind;
}

export const SKILL_BUTTONS = [
  Button.Skill1,
  Button.Skill2,
  Button.Skill3,
  Button.Skill4,
  Button.Skill5,
] as const;

/** The input of the thumbs, once per simulation tick. */
export class Thumbs {
  readonly stick = new Stick();
  /** The stick of a game controller, as on the screen (gamepad.ts); the thumb's goes first. */
  padWay: Point | undefined;
  /** Attacks and tapped skills are for a fiend in reach; else they go the way the hero does. */
  finds = true;
  /** Whom the attack under way is for. */
  target: number | undefined;
  /** The fingers on the attack: it goes on until the last is gone. */
  private attackers = 0;
  /** A tap on the attack still has to reach the simulation, and keeps its aim until it strikes. */
  private owed = 0;
  private aiming = 0;
  /** Buttons still to be sent, and for how many ticks. */
  private readonly taps = new Map<number, number>();
  private cast: { skill: number; ticks: number; way?: Point; friend?: number } | undefined;

  /** One finger more on the attack, or one less. */
  attack(down: boolean): void {
    if (down) {
      this.owed = TAP_TICKS;
      this.aiming = STRIKE_AIM_TICKS;
    }
    this.attackers = Math.max(this.attackers + (down ? 1 : -1), 0);
  }

  get attacking(): boolean {
    return this.attackers > 0;
  }

  /** Potion, dodge or use: at once. */
  tap(button: number): void {
    this.taps.set(button, TAP_TICKS);
  }

  /**
   * One of the three skills, 0 to 2. `way`: aimed by hand, as on the screen; else it aims by itself.
   * `friend`: the slot of whom it is for; else the simulation finds the most hurt.
   */
  use(skill: number, { way, friend }: { way?: Point; friend?: number } = {}): void {
    this.tap(SKILL_BUTTONS[skill]!);
    this.cast = {
      skill,
      // A skill pressed during a swing waits in the simulation; it keeps its aim as long.
      ticks: EARLY_PRESS_TICKS,
      ...(way ? { way: screenDirToWorld(way.x, way.y) } : {}),
      ...(friend === undefined ? {} : { friend }),
    };
  }

  /** The thumbs are taken away: a menu, a call, or the hero is down. */
  clear(): void {
    this.stick.release();
    this.padWay = undefined;
    this.attackers = 0;
    this.owed = this.aiming = 0;
    this.taps.clear();
    this.cast = this.target = undefined;
  }

  /** In world directions. */
  sample(sight: Sight): HeroInput {
    const way = this.stick.way ?? this.padWay;
    const stick = way ? screenDirToWorld(way.x, way.y) : NOWHERE;
    const input: HeroInput = { stickX: stick.x, stickY: stick.y, buttons: 0 };
    const ahead = way && towards(NOWHERE, stick);
    // The way one sees the hero go, also if that is the wrong one.
    const facing = ahead && sight.turned ? { x: -ahead.x, y: -ahead.y } : ahead;
    this.strike(input, sight, facing);
    for (const [button, ticks] of this.taps) {
      input.buttons |= button;
      if (ticks > 1) this.taps.set(button, ticks - 1);
      else this.taps.delete(button);
    }
    this.aimSkill(input, sight, facing);
    return input;
  }

  private strike(input: HeroInput, sight: Sight, facing: Point | undefined): void {
    if (this.aiming > 0) this.aiming--;
    if (!this.attacking && this.owed === 0 && this.aiming === 0) {
      this.target = undefined;
      return;
    }
    const { hero, heroClass, fiends, things, seen } = sight;
    const wanted = this.attacking || this.owed > 0;
    if (!this.finds) {
      this.target = undefined;
      aimAt(input, facing ?? sight.looks);
      this.press(input, wanted);
      return;
    }
    const reach = attackReach(heroClass);
    const near = (whom: readonly Target[], far: number): Target | undefined =>
      nearestTarget(hero, facing, whom, far, seen, this.target);
    const target = near(fiends, reach) ?? near(things, Math.min(reach, THINGS_NEAR));
    if (!target && wanted && !facing && !CLASSES[heroClass].ranged) {
      const next = near(fiends, reach + STEP_UP);
      const step = next && towards(hero, next);
      // Out of reach after all this time: then it is a blow in the air.
      if (step && (this.attacking || this.aiming > 0)) {
        this.target = next.id;
        const to = sight.turned ? -1 : 1;
        [input.stickX, input.stickY] = [step.x * to, step.y * to];
        return;
      }
    }
    this.target = target?.id;
    if (target) aimAt(input, towards(hero, target));
    this.press(input, wanted);
  }

  private press(input: HeroInput, wanted: boolean): void {
    if (!wanted) return;
    input.buttons |= Button.Attack;
    if (this.owed > 0) this.owed--;
  }

  private aimSkill(input: HeroInput, sight: Sight, facing: Point | undefined): void {
    const { cast } = this;
    if (!cast) return;
    if (--cast.ticks <= 0) this.cast = undefined;
    if (cast.friend !== undefined) input.target = cast.friend;
    if (kindOf(sight.heroClass, cast.skill) !== "way") return;
    if (!this.finds) {
      aimAt(input, cast.way ?? facing ?? sight.looks);
      return;
    }
    const target = cast.way ? undefined : this.skillTarget(cast.skill, sight, facing);
    aimAt(input, cast.way ?? (target && towards(sight.hero, target)));
  }

  /** Whom a skill that aims by itself is for. */
  private skillTarget(skill: number, sight: Sight, facing: Point | undefined): Target | undefined {
    const { range } = CLASSES[sight.heroClass].skills[skill]!;
    return nearestTarget(sight.hero, facing, sight.fiends, range, sight.seen, this.target);
  }
}

function aimAt(input: HeroInput, way: Point | undefined): void {
  if (way) [input.aimX, input.aimY] = [way.x, way.y];
}

export type UseKind = "down" | "up" | "shrine" | "map" | "nextMap" | "talk" | "shut" | "open";
export const USE_WORDS: Readonly<Record<UseKind, string>> = {
  down: "Go down",
  up: "Go up",
  shrine: "Use the shrine",
  map: "Buy the map",
  nextMap: "Buy the next map",
  talk: "Talk",
  shut: "Shut the door",
  open: "Open the door",
};

/** What can be used, where it can be used now. */
export interface Useful {
  down?: Point | undefined;
  up?: Point | undefined;
  shrines: readonly Point[];
  /** The floorkeeper has this map to sell, and the hero is by him (keeperView.ts). */
  map?: "map" | "nextMap" | undefined;
  people: readonly (Point & { reach: number })[];
  doors: readonly (Point & { open: boolean; cells: readonly Point[] })[];
  /** Everybody who may stand in a doorway: such a door cannot be shut. */
  bodies: readonly (Point & { radius: number })[];
}

const HALF_CELL = TILE_SIZE / 2;
/** How far somebody is from a square. */
const fromCell = (at: Point, cell: Point): number =>
  Math.hypot(
    Math.max(Math.abs(at.x - cell.x) - HALF_CELL, 0),
    Math.max(Math.abs(at.y - cell.y) - HALF_CELL, 0),
  );

/** What the button with words is for where the hero stands; undefined: then there is none. */
export function useNear(
  hero: Point,
  { down, up, shrines, map, people, doors, bodies }: Useful,
): UseKind | undefined {
  const at = (place: Point | undefined, reach: number): boolean =>
    !!place && apart(hero, place) <= reach;
  if (at(down, STAIR_RADIUS)) return "down";
  if (at(up, STAIR_RADIUS)) return "up";
  if (shrines.some((shrine) => at(shrine, SHRINE_RADIUS))) return "shrine";
  if (map) return map;
  if (people.some((person) => at(person, person.reach))) return "talk";
  // The simulation uses the nearest.
  const door = doors
    .filter((d) => at(d, DOOR_REACH))
    .sort((a, b) => apart(hero, a) - apart(hero, b))[0];
  if (!door) return undefined;
  const inside = bodies.some((b) => door.cells.some((cell) => fromCell(b, cell) < b.radius));
  return door.open ? (inside ? undefined : "shut") : "open";
}

/** A healer as a small face with a ring of health. */
export interface Face {
  slot: number;
  heroClass: HeroClassValue;
  health: number;
  /** 0 to 1. */
  share: number;
  low: boolean;
  down: boolean;
  /** Below the face: the health once it matters, or what is wrong. */
  note: string;
  /** A Mend would help them, and gets there. */
  healable: boolean;
}

/** So little health is told in numbers, and over the head. */
export const LOW = 1 / 3;

export function faceOf(
  hero: Point & { slot: number; heroClass: HeroClassValue; health: number; most: number },
  own: Point | undefined,
  { plight = "", treatable = false }: { plight?: string; treatable?: boolean } = {},
): Face {
  const { slot, heroClass, health, most } = hero;
  const share = Math.min(health / Math.max(most, 1), 1);
  const down = health === 0;
  const low = !down && share <= LOW;
  const { range } = CLASSES[HeroClass.Cleric].skills[0];
  return {
    ...{ slot, heroClass, health, share, low, down },
    note: down ? "Down" : low ? String(health) : plight,
    healable: !down && (share < 1 || treatable) && !!own && apart(hero, own) <= range,
  };
}

/** Degrees between two faces that fan out from the Mend, and the middle of the fan. */
const FAN = { between: 42, middle: 100 };

/**
 * The way to each of `count` faces round the window of the Mend, on the screen, with a length of 1.
 * `left`: the buttons are under the left thumb, so the fan opens to the other side.
 */
export function fanWays(count: number, left: boolean): Point[] {
  return Array.from({ length: count }, (_, i) => {
    const degrees = FAN.middle + (count - 1) * (FAN.between / 2);
    const angle = ((degrees - i * FAN.between) * Math.PI) / 180;
    return { x: Math.cos(angle) * (left ? -1 : 1), y: -Math.sin(angle) };
  });
}

/** Which face a finger that slid this way means, however far it went; -1: none. */
export function fanPick(way: Point, ways: readonly Point[]): number {
  let [best, closest] = [-1, Math.cos((0.8 * FAN.between * Math.PI) / 180)];
  ways.forEach((at, i) => {
    const close = at.x * way.x + at.y * way.y;
    if (close > closest) [best, closest] = [i, close];
  });
  return best;
}
