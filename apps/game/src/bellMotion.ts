/**
 * How the Supper bell hangs, swings, falls, stands and is hauled up again (docs/specs/ailments.md).
 * Each pose follows from the ticks left and, once it is down, from the time since, so that every
 * player sees the same; `BellWatch` keeps which of the two it is. No Phaser, so it is tested in Node.
 */
import { BELL_TICKS, TICK_RATE } from "@couch-crawl/sim";
import { BURST_FUSE } from "./effectsEvents";
import { type Point, toScreen } from "./view";

/** Degrees between its pictures `bellSwing0` to `bellSwing4` (tools/blender/bell.py). */
const STEP = 16;
const MIDDLE = 2;
/** Screen pixels a height of 1 in Blender is. */
const TALL = 98;
/** The eye of its yoke, about which it swings, above the lip; and in its pictures above the floor. */
export const EYE_UP = TALL;
export const EYE_IN_PICTURE = 1.25 * TALL;
/** The eye above the floor while it hangs: the lip is over the name of the hero. */
export const HANG_UP = 276;
/** Of a piece of chain, whose ends meet; and where above the floor the chain is lost in the dark. */
export const CHAIN = 0.67 * TALL;
export const DARK_UP = HANG_UP + 1.6 * CHAIN;

/** Let down when it comes, pulled up a little before it falls, and the fall. */
const COMES_TICKS = 15;
const DRAWN_TICKS = 26;
const FALL_TICKS = 11;
const DRAWN_UP = 14;
/** How far it swings, in degrees, and how often a second: at the start, and more towards the fall. */
const WIDE = [10, 36] as const;
const OFTEN = [0.95, 1.7] as const;

/** Milliseconds it stands on the floor, and then until it is up in the dark again. */
export const STANDS_MS = 480;
const HAULED_MS = 520;
export const GONE_MS = STANDS_MS + HAULED_MS;

/** After its fall it is solid for so long, whoever is under it. */
const SOLID_MS = 140;
/** Screen pixels: a figure up to its hat, half its width, and half the width of the bell's lip. */
export const FIGURE_UP = 100;
export const FIGURE_HALF = 16;
const LIP_HALF = 52;
/** It stands before whoever is under it, in world units down the screen. */
export const BEFORE = 14;

export interface BellPose {
  frame: string;
  /** Of the eye above the floor, in screen pixels. */
  up: number;
  /** To be turned about its eye, in radians, on top of what the picture shows. */
  turn: number;
  alpha: number;
  /** 0 to 1: how near the floor, for its shadow. */
  low: number;
  /** On the floor. */
  down: boolean;
  /** Its lip is higher than the figures: drawn over all of them, and among them otherwise. */
  over: boolean;
}

const clamp = (x: number): number => Math.min(Math.max(x, 0), 1);
const ease = (x: number): number => clamp(x) ** 2 * (3 - 2 * clamp(x));
const mix = ([a, b]: readonly [number, number], t: number): number => a + (b - a) * t;

/** The picture nearest to an angle (degrees, to the right), and what is left to turn. */
function swung(degrees: number): Pick<BellPose, "frame" | "turn"> {
  const nth = Math.min(Math.max(Math.round(degrees / STEP) + MIDDLE, 0), 2 * MIDDLE);
  const rest = degrees - (nth - MIDDLE) * STEP;
  // What hangs goes to the right as the picture turns to the left.
  return { frame: `bellSwing${nth}`, turn: (-rest * Math.PI) / 180 };
}

/** `left`: ticks until it falls, also between two of them. `calm`: it hangs still. */
export function hanging(left: number, calm = false): BellPose {
  const age = Math.max(BELL_TICKS - left, 0);
  const near = clamp(age / BELL_TICKS);
  const seconds = age / TICK_RATE;
  // The sum of all the turns so far, so that it never jumps while it goes faster.
  const turns = seconds * (OFTEN[0] + ((OFTEN[1] - OFTEN[0]) * near) / 2);
  const drawn = ease((DRAWN_TICKS - left) / (DRAWN_TICKS - FALL_TICKS));
  const wide = calm ? 0 : mix(WIDE, near) * (1 - drawn);
  const come = clamp(age / COMES_TICKS);
  const fallen = clamp(1 - left / FALL_TICKS) ** 2;
  const high = HANG_UP + (DARK_UP - HANG_UP) * (1 - come) ** 2 + DRAWN_UP * drawn;
  return {
    ...swung(wide * Math.sin(turns * Math.PI * 2)),
    up: high + (EYE_UP - high) * fallen,
    alpha: come,
    low: 0.25 * come + 0.75 * fallen,
    down: false,
    over: true,
  };
}

/** `ms` since it came down; undefined once it is gone. */
export function fallen(ms: number, calm = false): BellPose | undefined {
  if (ms >= GONE_MS) return undefined;
  if (ms < STANDS_MS) {
    // It rocks, and comes to rest.
    const rock = calm ? 0 : 0.05 * Math.sin(ms / 32) * Math.exp(-ms / 130);
    return { frame: "bellDown", up: EYE_UP, turn: rock, alpha: 1, low: 1, down: true, over: false };
  }
  const t = (ms - STANDS_MS) / HAULED_MS;
  const up = EYE_UP + (DARK_UP - EYE_UP) * t ** 1.8;
  const sway = calm ? 0 : 7 * Math.sin(t * 7) * t;
  const over = up - EYE_UP >= FIGURE_UP;
  return { ...swung(sway), up, alpha: clamp((1 - t) * 3), low: 1 - t, down: false, over };
}

/**
 * The ticks left between two that were told: they run down evenly with the time, never far from
 * what was told last. In a pause they run on by 4 at most, and then wait.
 */
export function runsDown(before: number | undefined, told: number, ms: number): number {
  if (before === undefined) return told;
  const next = before - (ms * TICK_RATE) / 1000;
  return Math.max(Math.min(next, told + 1), told - 4, 0);
}

/** Whether a bell with its eye `up` above `bell` hides some of the figure at `hero`. */
export function covers({ up, over }: BellPose, bell: Point, hero: Point): boolean {
  // Whoever stands nearer to the viewer is drawn over it, until it is over all of them.
  if (!over && hero.x + hero.y > bell.x + bell.y + BEFORE) return false;
  const [from, to] = [toScreen(bell.x, bell.y), toScreen(hero.x, hero.y)];
  const eye = from.y - up;
  return (
    Math.abs(to.x - from.x) < LIP_HALF + FIGURE_HALF &&
    to.y > eye &&
    to.y - FIGURE_UP < eye + EYE_UP
  );
}

export interface BellNow {
  at: Point;
  pose: BellPose;
  /** It has come down, and is or was over the own hero, who has to be seen until it is gone. */
  thin?: boolean;
}

/** Whether the bell hangs, has come down or is gone, from what is told of it frame by frame. */
export class BellWatch {
  private last: { id: number; at: Point; told: number; left: number; time: number } | undefined;
  private landed: { at: Point; time: number; thin: boolean } | undefined;

  /** `follows`: where the hero it hangs over is drawn. */
  next(
    bell: (Point & { id: number; fuse: number }) | undefined,
    follows: Point | undefined,
    own: Point | undefined,
    time: number,
    calm = false,
  ): BellNow | undefined {
    const last = this.last;
    if (last && bell?.id !== last.id) {
      // As told and not as drawn, like the dust (effectsEvents.ts): both or neither.
      if (last.told <= BURST_FUSE) this.landed = { at: last.at, time, thin: false };
      this.last = undefined;
    }
    if (bell) {
      const { id, x, y, fuse: told } = bell;
      const before = last?.id === id ? last : undefined;
      const left = runsDown(before?.left, told, time - (before?.time ?? time));
      this.last = { id, at: { x, y }, told, left, time };
      this.landed = undefined;
      return { at: follows ?? { x, y }, pose: hanging(left, calm) };
    }
    const { landed } = this;
    if (!landed) return undefined;
    const since = time - landed.time;
    const pose = fallen(since, calm);
    if (!pose) {
      this.landed = undefined;
      return undefined;
    }
    if (since > SOLID_MS && own && covers(pose, landed.at, own)) landed.thin = true;
    return { at: landed.at, pose, thin: landed.thin };
  }

  forget(): void {
    this.last = undefined;
    this.landed = undefined;
  }
}
