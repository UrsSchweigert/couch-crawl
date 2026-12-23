/**
 * The small light that leads a party to the floor's secret once the map gives it away: along the
 * walking route, never far ahead, and around the parts of the secret when it is there.
 */
import { HeroWays, type Point, type Room } from "@couch-crawl/sim";

/** World units a second: a little faster than a hero walks. */
const SPEED = 110;
/** It waits while nobody is closer than this, */
export const WAIT_RANGE = 200;
/** and comes back to the party if nobody is closer than this. */
export const BACK_RANGE = 600;
/** So close to where it leads, it has arrived. */
const ARRIVED = 40;
const CIRCLE = 34;
const CIRCLE_MS = 1600;
/** How long it stays at one part before it goes on to the next. */
const STAY_MS = 3 * CIRCLE_MS;

const distance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);
const closest = (from: Point, list: readonly Point[]): number =>
  Math.min(...list.map((p) => distance(from, p)));

export class Wisp {
  private readonly ways = new HeroWays(8);
  private room: Room | undefined;
  private at: Point | undefined;
  private part = 0;
  private stayed = 0;

  /**
   * Once per frame. Where the light is, or undefined while there is none to show. `parts` are
   * what is left of the secret.
   */
  step(
    room: Room,
    parts: readonly Point[],
    heroes: readonly Point[],
    ms: number,
  ): Point | undefined {
    if (room !== this.room) {
      [this.room, this.at, this.part, this.stayed] = [room, undefined, 0, 0];
    }
    const goal = parts[this.part % parts.length];
    if (!goal || heroes.length === 0) return (this.at = undefined);
    if (!this.at || closest(this.at, heroes) > BACK_RANGE) {
      // By whoever is furthest along.
      const first = [...heroes].sort((a, b) => distance(a, goal) - distance(b, goal))[0]!;
      this.at = { x: first.x, y: first.y };
      this.stayed = 0;
    }
    if (distance(this.at, goal) <= ARRIVED) {
      this.stayed += ms;
      if (this.stayed >= STAY_MS) [this.part, this.stayed] = [this.part + 1, 0];
      const turn = (this.stayed / CIRCLE_MS) * Math.PI * 2;
      return { x: goal.x + Math.cos(turn) * CIRCLE, y: goal.y + Math.sin(turn) * CIRCLE };
    }
    if (closest(this.at, heroes) <= WAIT_RANGE) this.walk(room, goal, (SPEED * ms) / 1000);
    return this.at;
  }

  private walk(room: Room, goal: Point, far: number): void {
    const at = this.at!;
    const next = this.ways.next(room, at, goal);
    const to = !next || distance(at, goal) <= room.tile * 2 ? goal : next;
    const left = distance(at, to);
    if (left === 0) return;
    const share = Math.min(far / left, 1);
    this.at = { x: at.x + (to.x - at.x) * share, y: at.y + (to.y - at.y) * share };
  }
}
