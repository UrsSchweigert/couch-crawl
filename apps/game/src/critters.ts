/**
 * Small harmless animals of the floor: they sit, potter about their home, and scatter when a hero
 * comes near. Each client moves its own; only where they live is the same for everybody
 * (living.ts). They are no part of the simulation and nobody can hit them. No Phaser.
 */
import type { Point } from "@couch-crawl/sim";

export type CritterKind = "rat" | "mouse" | "beetle" | "frog" | "sparrow";

export interface Home extends Point {
  kind: CritterKind;
  /** Where it slips away to: a crack at the foot of a wall. */
  den: Point;
  /** Of its own habits. */
  seed: number;
}

interface Habits {
  /** World units per second, at ease and in flight. */
  walk: number;
  run: number;
  /** A hero this near frightens it. */
  shy: number;
  /** It moves in leaps this high, in screen pixels. */
  leap?: number;
  /** It takes to the air. */
  flies?: boolean;
}

export const HABITS: Readonly<Record<CritterKind, Habits>> = {
  rat: { walk: 34, run: 165, shy: 85 },
  mouse: { walk: 38, run: 170, shy: 85 },
  beetle: { walk: 11, run: 95, shy: 55 },
  frog: { walk: 45, run: 130, shy: 65, leap: 13 },
  sparrow: { walk: 26, run: 120, shy: 80, leap: 4, flies: true },
};

/** How far from home it goes by itself. */
const ROAM = 34;
/** Its fright lasts this many seconds at most: then it has slipped away, den or no den. */
export const FLIGHT = 1.5;
const FADE = 0.3;
/** It stays away this long, and comes back only when no hero is this near. */
const AWAY = 14;
const QUIET = 250;
const DEN = 7;
/** Screen pixels per second a bird climbs. */
const CLIMB = 150;
/** Leaps per second. */
const LEAPS = 2.6;
/** Radians it turns aside at most when something is in its way. */
const TURNS = [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9];

export class Critter implements Point {
  x: number;
  y: number;
  /** Screen pixels above the floor. */
  z = 0;
  /** The way it looks, in the world. */
  heading: number;
  mood: "sitting" | "walking" | "fleeing" | "gone" = "sitting";
  alpha = 1;
  /** Seconds in this mood, and until it does something else. */
  private age = 0;
  private wait: number;
  private goal: Point;
  private state: number;

  constructor(
    readonly home: Home,
    /** Where it cannot go. */
    private readonly blocked: (x: number, y: number) => boolean,
  ) {
    this.x = home.x;
    this.y = home.y;
    this.goal = home;
    this.state = home.seed >>> 0;
    this.heading = this.random() * Math.PI * 2;
    this.wait = this.random() * 3;
  }

  private random(): number {
    this.state = (Math.imul(this.state, 1664525) + 1013904223) >>> 0;
    return this.state / 0x100000000;
  }

  get moving(): boolean {
    return this.mood === "walking" || this.mood === "fleeing";
  }

  /** How far it is through a leap, 0 to 1. */
  get leap(): number {
    return this.moving ? (this.age * LEAPS) % 1 : 0;
  }

  private turnTo(mood: Critter["mood"], wait = 0): void {
    this.mood = mood;
    this.age = 0;
    this.wait = wait;
  }

  /** True at the moment it takes fright. */
  step(seconds: number, heroes: readonly Point[]): boolean {
    const { home } = this;
    const habits = HABITS[home.kind];
    this.age += seconds;
    const near = nearestTo(this, heroes);
    if (this.mood === "gone") {
      const back = nearestTo(home, heroes);
      if (this.age < AWAY || (back && distance(back, home) < QUIET)) return false;
      this.x = home.x;
      this.y = home.y;
      this.z = 0;
      this.turnTo("sitting", 1 + this.random() * 3);
      return false;
    }
    const startled = this.mood !== "fleeing" && !!near && distance(near, this) < habits.shy;
    if (startled) this.turnTo("fleeing");
    if (this.mood === "fleeing") this.flee(seconds, habits, near);
    else {
      this.alpha = Math.min(1, this.alpha + seconds / FADE);
      this.potter(seconds, habits);
    }
    if (habits.leap && !(habits.flies && this.mood === "fleeing")) {
      this.z = habits.leap * Math.sin(Math.PI * this.leap);
    }
    return startled;
  }

  private flee(seconds: number, habits: Habits, from: Point | undefined): void {
    const { den } = this.home;
    let way = Math.atan2(den.y - this.y, den.x - this.x);
    if (from) {
      const off = Math.atan2(this.y - from.y, this.x - from.x);
      // Not past the hero's feet to get home.
      if (habits.flies || Math.cos(way - off) < -0.2) way = off;
    }
    if (habits.flies) {
      this.heading = way;
      this.x += Math.cos(way) * habits.run * seconds;
      this.y += Math.sin(way) * habits.run * seconds;
      this.z += CLIMB * seconds;
    } else this.go(way, habits.run * seconds);
    const left = distance(this, den) < DEN && !habits.flies ? 0 : FLIGHT - this.age;
    if (left < FADE) this.alpha -= seconds / FADE;
    if (this.alpha <= 0) {
      this.alpha = 0;
      this.turnTo("gone");
    }
  }

  private potter(seconds: number, habits: Habits): void {
    if (this.mood === "sitting") {
      if (this.age < this.wait) return;
      const angle = this.random() * Math.PI * 2;
      const far = ROAM * (0.4 + 0.6 * this.random());
      this.goal = {
        x: this.home.x + Math.cos(angle) * far,
        y: this.home.y + Math.sin(angle) * far,
      };
      this.turnTo("walking", 2.5);
      return;
    }
    const way = Math.atan2(this.goal.y - this.y, this.goal.x - this.x);
    const there = distance(this, this.goal) < 3;
    if (there || this.age > this.wait || !this.go(way, habits.walk * seconds)) {
      this.turnTo("sitting", 0.8 + this.random() * 4);
    }
  }

  /** A step that way, or as near to it as walls let it. False if it is stuck. */
  private go(way: number, by: number): boolean {
    for (const turn of TURNS) {
      const x = this.x + Math.cos(way + turn) * by;
      const y = this.y + Math.sin(way + turn) * by;
      if (this.blocked(x, y)) continue;
      this.x = x;
      this.y = y;
      this.heading = way + turn;
      return true;
    }
    return false;
  }
}

const distance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);

function nearestTo(to: Point, points: readonly Point[]): Point | undefined {
  let best: Point | undefined;
  for (const point of points) if (!best || distance(point, to) < distance(best, to)) best = point;
  return best;
}

/** The nearest of the eight directions that are rendered: 0 is the world's +x, then towards +y. */
export function compass(heading: number): number {
  return ((Math.round(heading / (Math.PI / 4)) % 8) + 8) % 8;
}
