/**
 * Mouse controls: click the ground to walk, click an enemy to walk up and attack it, right
 * click to use a skill at the pointer. It only produces the same input a keyboard would, so
 * the simulation and the server know nothing about it. No Phaser, so it is tested in Node.
 */
import { Button } from "@couch-crawl/protocol";
import {
  DOOR_REACH,
  EARLY_PRESS_TICKS,
  HERO_RADIUS,
  SWING,
  collide,
  distanceMap,
  lineOfSight,
  nextStep,
  type HeroInput,
  type Point,
  type Room,
} from "@couch-crawl/sim";

export interface DoorTarget {
  index: number;
  /** The middle of the doorway. */
  x: number;
  y: number;
  /** Its leaf as it stands now. */
  leaf: { hinge: Point; end: Point };
  open: boolean;
  /** How close to the line a click has to be; a door's leaf is thin. */
  margin?: number;
}

export interface Target extends Point {
  id: number;
  radius: number;
}

/** A click this close to an enemy's edge means the enemy, in world units. */
const PICK_MARGIN = 16;
/** And this close to a door's leaf means the door. */
const DOOR_MARGIN = 10;
/** Close enough to the place clicked. */
const ARRIVED = 5;
/** A click is sent for this many ticks, so that one lost packet does not swallow it. */
export const CAST_TICKS = 4;
/** Keys 1 and 2 aim at the pointer if it moved within this many ticks, else by themselves. */
export const POINTER_FRESH_TICKS = 180;
/** A walking hero who has not moved for this long has run into something. */
const STUCK_TICKS = 30;
/** A hero moved this far in one tick was put there: a restart, not a walk. */
const JUMP = 120;
const SKILLS = [Button.Skill1, Button.Skill2, Button.Skill3] as const;

export class MouseControl {
  /** Where the hero is walking to. */
  destination: Point | undefined;
  /** The enemy the hero is after. */
  target: number | undefined;
  /** The door the hero is off to use. */
  private door: DoorTarget | undefined;
  private using = 0;
  private leftDown = false;
  private pointer: Point = { x: 0, y: 0 };
  private fresh = 0;
  private casting = 0;
  /** A skill pressed during a swing waits in the simulation; it keeps its aim as long. */
  private castAim = 0;
  private castAt: Point = { x: 0, y: 0 };
  private stuck = 0;
  private hero: Point | undefined;
  /** The skill of the right button: the last one used from the keys. */
  private skill: number = Button.Skill1;

  /** Which skill the right button uses, 0 to 2. */
  get rightSkill(): number {
    return SKILLS.indexOf(this.skill as (typeof SKILLS)[number]);
  }

  /** The pointer is at this world position. */
  move(at: Point): void {
    this.pointer = at;
    this.fresh = POINTER_FRESH_TICKS;
  }

  /** The world under a resting pointer changes as the camera moves. */
  track(at: Point): void {
    this.pointer = at;
  }

  /** `body`: where the click lands at chest height, which is what one aims at on a figure. */
  leftPress(
    at: Point,
    enemies: readonly Target[],
    body: Point = at,
    doors: readonly DoorTarget[] = [],
    hero?: Point,
  ): void {
    this.move(at);
    this.leftDown = true;
    const hit = pick(body, enemies) ?? pick(at, enemies);
    this.target = hit?.id;
    this.destination = hit ? undefined : at;
    this.door = undefined;
    const door = hit
      ? undefined
      : doors.find((d) => Math.min(toLeaf(at, d), toLeaf(body, d)) <= (d.margin ?? DOOR_MARGIN));
    if (door) {
      // A click on a door is not a walk that follows the held button.
      this.leftDown = false;
      this.destination = { x: door.x, y: door.y };
      const atHand = hero && Math.hypot(door.x - hero.x, door.y - hero.y) <= DOOR_REACH;
      // A shut door further off opens by itself as the hero arrives.
      if (door.open || atHand) this.door = door;
    }
    this.stuck = 0;
  }

  leftRelease(): void {
    this.leftDown = false;
  }

  rightPress(at: Point): void {
    this.move(at);
    this.casting = CAST_TICKS;
    // A Taunt goes all round: a swing under way keeps its aim.
    this.castAim = this.skill === Button.Skill3 ? 0 : EARLY_PRESS_TICKS;
    this.castAt = at;
  }

  stop(): void {
    this.destination = undefined;
    this.target = undefined;
    this.leftDown = false;
    this.door = undefined;
    this.using = 0;
    this.casting = 0;
    this.castAim = 0;
  }

  /** Once per simulation tick: what the hero does, keys and mouse together. */
  input(keys: HeroInput, hero: Point, enemies: readonly Target[], room: Room): HeroInput {
    const moved = this.hero ? Math.hypot(hero.x - this.hero.x, hero.y - this.hero.y) : 0;
    this.stuck = moved < 0.5 ? this.stuck + 1 : 0;
    this.hero = { x: hero.x, y: hero.y };
    if (moved > JUMP) this.stop();
    const input: HeroInput = { ...keys };
    if (this.fresh > 0) this.fresh--;
    for (const skill of SKILLS) if (keys.buttons & skill) this.skill = skill;
    // Keys that move take over from the mouse.
    const walking = keys.stickX !== 0 || keys.stickY !== 0;
    if (walking) {
      this.door = undefined;
      this.destination = undefined;
      this.target = undefined;
    } else if (this.leftDown && this.target === undefined) {
      this.destination = this.pointer;
    }
    // A click into the void or a wall means the nearest place one can stand.
    if (this.destination) {
      const { x, y } = this.destination;
      this.destination = collide(room, x, y, HERO_RADIUS);
    }

    let aimAt: Point | undefined;
    const enemy = enemies.find((e) => e.id === this.target);
    if (this.target !== undefined && !enemy) this.target = undefined;
    if (enemy) {
      const reach = SWING.range + enemy.radius - 4;
      if (
        Math.hypot(enemy.x - hero.x, enemy.y - hero.y) <= reach &&
        lineOfSight(room, hero, enemy)
      ) {
        input.buttons |= Button.Attack;
        aimAt = enemy;
      } else {
        Object.assign(input, heading(room, hero, enemy));
      }
    } else if (this.destination) {
      const left = Math.hypot(this.destination.x - hero.x, this.destination.y - hero.y);
      const blocked = this.stuck > STUCK_TICKS && !this.leftDown;
      if (left <= ARRIVED || blocked) this.destination = undefined;
      else Object.assign(input, heading(room, hero, this.destination));
    }

    if (this.door && Math.hypot(this.door.x - hero.x, this.door.y - hero.y) <= DOOR_REACH - 4) {
      this.door = undefined;
      this.destination = undefined;
      this.using = 1;
      input.stickX = input.stickY = 0;
    }
    if (this.using > 0) {
      this.using--;
      input.buttons |= Button.Use;
    }

    if (this.casting > 0) {
      this.casting--;
      input.buttons |= this.skill;
    }
    if (this.castAim > 0) {
      this.castAim--;
      aimAt = this.castAt;
    } else if (this.fresh > 0 && keys.buttons & (Button.Attack | Button.Skill1 | Button.Skill2)) {
      aimAt = this.pointer;
    }
    if (aimAt) {
      const x = aimAt.x - hero.x;
      const y = aimAt.y - hero.y;
      if (Math.hypot(x, y) > HERO_RADIUS / 2) {
        input.aimX = x;
        input.aimY = y;
      }
    }
    return input;
  }
}

/** How far a place is from a door's leaf. */
function toLeaf(at: Point, { leaf: { hinge, end } }: DoorTarget): number {
  const [dx, dy] = [end.x - hinge.x, end.y - hinge.y];
  const along = ((at.x - hinge.x) * dx + (at.y - hinge.y) * dy) / (dx * dx + dy * dy);
  const t = Math.min(Math.max(along, 0), 1);
  return Math.hypot(at.x - hinge.x - t * dx, at.y - hinge.y - t * dy);
}

/** The nearest enemy the click means, if any. */
function pick(at: Point, enemies: readonly Target[]): Target | undefined {
  let best: Target | undefined;
  let gap = PICK_MARGIN;
  for (const enemy of enemies) {
    const edge = Math.hypot(enemy.x - at.x, enemy.y - at.y) - enemy.radius;
    if (edge <= gap) [best, gap] = [enemy, edge];
  }
  return best;
}

/** The stick towards a place, around walls. */
function heading(room: Room, from: Point, to: Point): { stickX: number; stickY: number } {
  let goal = to;
  // Doors do not stop the way: walking up to one opens it.
  const paths = { ...room, solid: room.walls as boolean[] };
  if (!lineOfSight(room, from, to)) goal = nextStep(paths, distanceMap(paths, to), from) ?? to;
  const x = goal.x - from.x;
  const y = goal.y - from.y;
  const length = Math.hypot(x, y);
  return length > 0 ? { stickX: x / length, stickY: y / length } : { stickX: 0, stickY: 0 };
}
