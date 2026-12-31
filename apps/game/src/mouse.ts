/**
 * Mouse controls: click the ground to walk, click an enemy to walk up and attack it once,
 * hold to go on attacking (with `auto` a click is enough), Ctrl or Cmd with the left button to attack
 * towards the pointer without walking, right click to use a skill at the pointer. Each button can be
 * given a skill of its own. It only produces the same input a keyboard would, so the simulation and the server know nothing about it. No Phaser, so it is tested in Node.
 */
import { Button, HeroClass, type HeroClassValue } from "@couch-crawl/protocol";
import {
  CLASSES,
  DOOR_REACH,
  EARLY_PRESS_TICKS,
  HERO_RADIUS,
  HeroWays,
  TICK_RATE,
  collide,
  isSolidAt,
  lineOfSight,
  type HeroInput,
  type Point,
  type Room,
} from "@couch-crawl/sim";
import type { ButtonSkill } from "./mouseButtons";
import { TAP_TICKS } from "./input";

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
  /** How close the hero has to be to use it; a door unless said. */
  reach?: number;
}

export interface Target extends Point {
  /** Below 0: a barrel or crate, which is only attacked if it is clicked. */
  id: number;
  radius: number;
}

/** Another hero, who can be pointed at: `id` is the slot. */
export interface Friend extends Target {
  hurt: boolean;
}

/** The skills that go where the pointer is; the others go all round or find somebody. */
const AIMED: Record<HeroClassValue, number> = {
  [HeroClass.Warrior]: Button.Skill1 | Button.Skill2,
  [HeroClass.Cleric]: 0,
  [HeroClass.Ranger]: Button.Skill1 | Button.Skill2 | Button.Skill4 | Button.Skill5,
};
/** How much nearer than its range a clicked enemy is shot at: it may step back. */
export const SHOT_SLACK = 20;

/** A click this close to an enemy's edge means the enemy, in world units. */
const PICK_MARGIN = 16;
/** And this close to a door's leaf means the door. */
const DOOR_MARGIN = 10;
/** Close enough to the place clicked. */
const ARRIVED = 5;
/** A click is sent for this many ticks, so that one lost packet does not swallow it. */
export const CAST_TICKS = TAP_TICKS;
/** An attack that has to wait for the last one keeps its aim this long. */
export const STRIKE_AIM_TICKS = 48;
/** Attack and aimed skill keys aim at the pointer if it moved within this many ticks, else by themselves. */
export const POINTER_FRESH_TICKS = 180;
/** A walking hero who has not moved for this long has run into something. */
const STUCK_TICKS = 30;
/**
 * So long the auto-attack waits for a fiend in reach once the hero stands, after a walk, a dodge or a
 * fall of the last.
 */
export const GO_ON_TICKS = 3 * TICK_RATE;
/**
 * So long the hero attacks by itself without a sign of the player, who may have left: then it rests, so
 * that the server sees nobody is there (`watchIdle` in services/game/src/session.ts).
 */
export const QUIET_TICKS = 25 * TICK_RATE;
/** Another skill just pressed is left alone by the skill of the left button for as long as it can wait. */
const OTHER_TICKS = EARLY_PRESS_TICKS + CAST_TICKS;
/** A hero moved this far in one tick was put there: a restart, not a walk. */
const JUMP = 120;
const SKILLS = [Button.Skill1, Button.Skill2, Button.Skill3, Button.Skill4, Button.Skill5] as const;

export class MouseControl {
  /** Where the hero is walking to. */
  destination: Point | undefined;
  /** The enemy the hero is after. */
  target: number | undefined;
  /** With `auto`: the fiend last attacked, and how much longer the attack may go on by itself. */
  private last: { id: number; ticks: number } | undefined;
  /** `target` was not clicked but taken by itself: the hero does not walk after it. */
  private byItself = false;
  /** The door the hero is off to use. */
  private door: DoorTarget | undefined;
  private using = 0;
  /** The walk under way leads to a door, whose own tile is solid while it is shut. */
  private toDoor = false;
  /** With `auto` off: whether the click has led to its attack, and what is still to be sent. */
  private struck = false;
  private strike = 0;
  private strikeAim = 0;
  private strikeAt: Point = { x: 0, y: 0 };
  /** Whether Ctrl or Cmd is down: the left button then attacks where the hero stands. */
  stand = false;
  /** The buttons of the last tick. */
  private sent = 0;
  private readonly ways = new HeroWays();
  /** `slack`: so much further from a thing a press still means it, for fingers. */
  constructor(private readonly slack = 0) {}

  private leftDown = false;
  private pointer: Point = { x: 0, y: 0 };
  /** The pointer at chest height, where a figure is pointed at. */
  private pointerBody: Point = { x: 0, y: 0 };
  private heroClass: HeroClassValue = HeroClass.Warrior;
  private hidden = false;
  private fresh = 0;
  private casting = 0;
  /** A skill pressed during a swing waits in the simulation; it keeps its aim as long. */
  private castAim = 0;
  private castAt: Point = { x: 0, y: 0 };
  /** Clicked below the game, and for how many ticks it is still to be sent. */
  private pressed = 0;
  private pressing = 0;
  private castSkill: number = Button.Skill1;
  /** The friend a click meant. */
  private castFriend: number | undefined;
  private stuck = 0;
  /** Confused: a click walks as far the other way. */
  private turned = false;
  private hero: Point | undefined;
  /** The skill of the right button: the last one used from the keys, the ultimate left out. */
  private skill: number = Button.Skill1;

  /** Chosen for a button by the player (mouseButtons.ts); undefined: as usual. */
  leftSkill: ButtonSkill;
  rightChoice: ButtonSkill;
  /** The click on a fiend still owes it the skill of the left button. */
  private owed = false;
  /** With the button held on a fiend: ticks until that skill is pressed once more. */
  private again = 0;
  /** Ticks for which another skill the player has pressed may still be waiting in the simulation. */
  private other = 0;
  /** The skill keys of the last tick. */
  private keysDown = 0;
  /** The fiend the skill of the left button is on its way to; undefined: any other skill. */
  private castOn: number | undefined;
  /** Ticks since the player last did anything. */
  private quiet = 0;

  private goesOn = false;

  /** Whether one click on an enemy is enough to attack it until it falls. */
  get auto(): boolean {
    return this.goesOn;
  }

  set auto(on: boolean) {
    this.goesOn = on;
    if (on) return;
    this.last = undefined;
    if (!this.leftDown) this.target = undefined;
  }

  /** Which skill the right button uses, 0 to 4. */
  get rightSkill(): number {
    return this.rightChoice ?? SKILLS.indexOf(this.skill as (typeof SKILLS)[number]);
  }

  /** The own hero's class, and whether it is in Stealth, which ends the attack under way. */
  as(heroClass: HeroClassValue, hidden: boolean): void {
    if (hidden && !this.hidden) {
      this.target = this.last = undefined;
      this.strike = this.strikeAim = 0;
    }
    this.heroClass = heroClass;
    this.hidden = hidden;
  }

  /** The player is there: a key, the mouse or a finger has done something, whatever it was. */
  present(): void {
    this.quiet = 0;
  }

  /** The pointer is at this world position. */
  move(at: Point, body: Point = at): void {
    this.pointer = at;
    this.pointerBody = body;
    this.fresh = POINTER_FRESH_TICKS;
  }

  /** The world under a resting pointer changes as the camera moves. */
  track(at: Point, body: Point = at): void {
    this.pointer = at;
    this.pointerBody = body;
  }

  /** `body`: where the click lands at chest height, which is what one aims at on a figure. */
  leftPress(
    at: Point,
    enemies: readonly Target[],
    body: Point = at,
    doors: readonly DoorTarget[] = [],
    hero?: Point,
    friends: readonly Friend[] = [],
  ): void {
    this.present();
    this.move(at, body);
    const hit = pick(body, enemies, this.slack) ?? pick(at, enemies, this.slack);
    const friend = hit ? undefined : (pick(body, friends) ?? pick(at, friends));
    // A Cleric's click on somebody hurt heals them; the walk or attack under way goes on.
    if (this.heroClass === HeroClass.Cleric && friend?.hurt) {
      this.cast(Button.Skill1, at, friend.id);
      return;
    }
    this.leftDown = true;
    if (this.stand) {
      // One attack even if the button is up again before the next tick.
      this.destination = this.target = this.door = this.last = undefined;
      this.struck = true;
      this.strike = CAST_TICKS;
      this.strikeAim = STRIKE_AIM_TICKS;
      this.strikeAt = hit ?? at;
      return;
    }
    this.struck = false;
    this.letGo();
    this.target = hit?.id;
    this.byItself = false;
    this.owed = this.leftSkill !== undefined && !!hit && hit.id >= 0;
    this.again = 0;
    this.destination = hit ? undefined : this.meant(at);
    this.door = undefined;
    this.goTo(hit ? undefined : this.doorAt(at, body, doors), hero);
  }

  /**
   * A tap by somebody who walks with a stick (thumbs.ts): it means a door, stairs, a shrine or, for a
   * Cleric, somebody hurt, and never the floor or a fiend. False if there is none of them.
   */
  tap(
    at: Point,
    body: Point,
    doors: readonly DoorTarget[],
    hero: Point | undefined,
    friends: readonly Friend[],
  ): boolean {
    const friend = pick(body, friends) ?? pick(at, friends);
    if (this.heroClass === HeroClass.Cleric && friend?.hurt) {
      this.cast(Button.Skill1, at, friend.id);
      return true;
    }
    const door = this.doorAt(at, body, doors);
    if (!door) return false;
    this.stop();
    this.goTo(door, hero);
    return true;
  }

  private doorAt(at: Point, body: Point, doors: readonly DoorTarget[]): DoorTarget | undefined {
    return doors.find(
      (d) => Math.min(toLeaf(at, d), toLeaf(body, d)) <= (d.margin ?? DOOR_MARGIN) + this.slack,
    );
  }

  /** Off to a door that was clicked, if one was. */
  private goTo(door: DoorTarget | undefined, hero: Point | undefined): void {
    const atHand =
      hero && door && Math.hypot(door.x - hero.x, door.y - hero.y) <= (door.reach ?? DOOR_REACH);
    // Confused one still opens what is at hand, but walks away from what is not.
    this.toDoor = door !== undefined && (!this.turned || atHand === true);
    if (door && this.toDoor) {
      // A click on a door is not a walk that follows the held button.
      this.leftDown = false;
      this.destination = { x: door.x, y: door.y };
      // A shut door further off opens by itself as the hero arrives.
      if (door.open || atHand) this.door = door;
    }
    this.stuck = 0;
  }

  leftRelease(): void {
    this.leftDown = false;
    if (!this.auto && this.struck) this.target = undefined;
  }

  rightPress(at: Point, body: Point = at, friends: readonly Friend[] = []): void {
    this.move(at, body);
    this.cast(SKILLS[this.rightSkill]!, at, (pick(body, friends) ?? pick(at, friends))?.id);
  }

  /**
   * A skill, the potion or the dodge clicked below the game, for who plays without keys. The pointer
   * is not on the floor then, so a skill finds its own aim; the right button has it from now on, unless it is the
   * ultimate.
   */
  use(button: number): void {
    this.present();
    if (SKILLS.some((skill) => skill === button)) {
      this.remember(button);
      this.givesWay();
    }
    this.pressed = button;
    this.pressing = CAST_TICKS;
  }

  /** For the right button, but never an ultimate: a right click must not use it up unmeant. */
  private remember(skill: number): void {
    if (skill !== Button.Skill5) this.skill = skill;
  }

  /** Heals this friend: a click on their row in the party list. */
  mend(friend: Friend): void {
    if (this.heroClass === HeroClass.Cleric) this.cast(Button.Skill1, friend, friend.id);
  }

  private cast(skill: number, at: Point, friend: number | undefined): void {
    this.present();
    this.givesWay();
    this.aimCast(skill, at, friend);
  }

  /** The player has pressed another skill: the one of the left button must not take its place. */
  private givesWay(): void {
    this.other = OTHER_TICKS;
    if (this.castOn === undefined) return;
    this.castOn = undefined;
    this.casting = this.castAim = 0;
  }

  private aimCast(skill: number, at: Point, friend: number | undefined): void {
    this.castSkill = skill;
    this.casting = CAST_TICKS;
    // What goes all round, like a Taunt, leaves an attack under way its aim.
    this.castAim = AIMED[this.heroClass] & skill ? EARLY_PRESS_TICKS : 0;
    this.castAt = at;
    this.castFriend = friend;
  }

  /** Off to a place that was not clicked on the floor. */
  walkTo({ x, y }: Point): void {
    this.present();
    this.stop();
    this.toDoor = false;
    this.destination = this.meant({ x, y });
    this.stuck = 0;
  }

  /** Where a click on this place sends the hero: a confused one as far the other way. */
  private meant(at: Point): Point {
    return this.turned && this.hero ? behind(this.hero, at) : at;
  }

  /**
   * As the hero is confused, the way under way turns round with them; as that ends they stop, so
   * that nobody runs on to where they never meant to go.
   */
  private turn(turned: boolean, hero: Point): void {
    if (turned === this.turned) return;
    this.turned = turned;
    this.door = undefined;
    this.toDoor = false;
    const { destination } = this;
    this.destination = turned && destination ? behind(hero, destination) : undefined;
  }

  stop(): void {
    this.destination = undefined;
    this.target = this.last = undefined;
    this.leftDown = false;
    this.door = undefined;
    this.using = 0;
    this.casting = 0;
    this.castOn = undefined;
    this.pressing = 0;
    this.castAim = 0;
    this.strike = this.strikeAim = 0;
  }

  /** The attack under way ends, for a walk or since its fiend has fallen: it may go on after that. */
  private letGo(): void {
    if (this.auto && this.target !== undefined && this.target >= 0) {
      this.last = { id: this.target, ticks: GO_ON_TICKS };
    }
    this.target = undefined;
  }

  /** How far from the middle of a fiend the hero can strike it. */
  private reach(enemy: Target): number {
    const { attack, ranged } = CLASSES[this.heroClass];
    return attack.range + (ranged ? -SHOT_SLACK : enemy.radius - 4);
  }

  /**
   * The skill of the left button, for the fiend that was clicked: once it is near enough, and with the
   * button held over and over, so that it comes as soon as it is ready. A press waits in the simulation
   * and the newest takes the place of the one before, so it lets another skill go first. True while the
   * hero has to go nearer for it than for an attack.
   */
  private useLeft(hero: Point, enemy: Target, room: Room): boolean {
    if (this.again > 0) this.again--;
    if (this.leftSkill === undefined || enemy.id < 0 || this.byItself) return false;
    if (!this.owed && (!this.leftDown || this.again > 0)) return false;
    const { range } = CLASSES[this.heroClass].skills[this.leftSkill];
    const away = Math.hypot(enemy.x - hero.x, enemy.y - hero.y) - enemy.radius;
    const near = range > 0 ? away <= range : this.inReach(hero, enemy, room);
    if (!near || !lineOfSight(room, hero, enemy)) return this.owed;
    if (this.other > 0) return false;
    this.aimCast(SKILLS[this.leftSkill]!, { x: enemy.x, y: enemy.y }, undefined);
    this.castOn = enemy.id;
    this.owed = false;
    this.again = EARLY_PRESS_TICKS;
    return false;
  }

  private inReach(hero: Point, enemy: Target, room: Room): boolean {
    const away = Math.hypot(enemy.x - hero.x, enemy.y - hero.y);
    return away <= this.reach(enemy) && lineOfSight(room, hero, enemy);
  }

  /** Whom the attack goes on with where the hero stands: the last one, else the nearest. */
  private next(hero: Point, enemies: readonly Target[], room: Room): Target | undefined {
    const rank = (e: Target): number =>
      e.id === this.last?.id ? -1 : Math.hypot(e.x - hero.x, e.y - hero.y);
    return enemies
      .filter((e) => e.id >= 0)
      .sort((a, b) => rank(a) - rank(b))
      .find((e) => this.inReach(hero, e, room));
  }

  /**
   * Once per simulation tick: what the hero does, keys and mouse together. `turned`: the hero is
   * confused, and the simulation turns the stick round. Keys go there as they are; a way of the mouse
   * is reckoned here, round the walls, and handed over so that it comes out right.
   */
  input(
    keys: HeroInput,
    hero: Point,
    enemies: readonly Target[],
    room: Room,
    friends: readonly Friend[] = [],
    turned = false,
  ): HeroInput {
    const moved = this.hero ? Math.hypot(hero.x - this.hero.x, hero.y - this.hero.y) : 0;
    this.stuck = moved < 0.5 ? this.stuck + 1 : 0;
    this.hero = { x: hero.x, y: hero.y };
    if (moved > JUMP) this.stop();
    this.turn(turned, hero);
    const input: HeroInput = { ...keys };
    if (this.fresh > 0) this.fresh--;
    if (this.other > 0) this.other--;
    for (const skill of SKILLS) {
      if (!(keys.buttons & skill)) continue;
      this.remember(skill);
      if (!(this.keysDown & skill)) this.givesWay();
    }
    this.keysDown = keys.buttons;
    // Keys that move take over from the mouse.
    const walking = keys.stickX !== 0 || keys.stickY !== 0;
    if (walking) {
      this.door = undefined;
      this.destination = undefined;
      this.letGo();
    }
    // Whoever holds something down is there.
    if (walking || keys.buttons || this.leftDown) this.present();
    else this.quiet++;
    const rests = this.quiet > QUIET_TICKS;
    // What was clicked is taken up again when the player is back, but not walked after.
    if (rests && this.target !== undefined) this.byItself = true;
    const standing = this.stand && this.leftDown;
    if (standing) {
      this.destination = this.target = this.door = undefined;
    } else if (!walking && this.leftDown && this.target === undefined) {
      this.destination = this.meant(this.pointer);
    }
    // Held over a wall or the dark beyond it, the button means "that way": a way searched for a
    // place inside a wall would swing to and fro.
    const straight =
      !walking &&
      this.leftDown &&
      this.destination !== undefined &&
      isSolidAt(room, this.destination.x, this.destination.y);
    // A click into the void or a wall means the nearest place one can stand.
    if (this.destination && !straight) {
      // Not short of a door: from the side, the way to it runs inside the wall.
      const { x, y } = this.toDoor ? this.destination : short(room, hero, this.destination);
      this.destination = collide(room, x, y, HERO_RADIUS);
    }

    let aimAt: Point | undefined;
    let gap = false;
    let enemy = enemies.find((e) => e.id === this.target);
    if (this.target !== undefined && !enemy) this.letGo();
    const idle = !walking && !this.leftDown && !this.destination && !this.door;
    // On the way somewhere the time does not run.
    if (this.last && idle && --this.last.ticks <= 0) this.last = undefined;
    if (this.last && !enemy && idle && !rests) {
      enemy = this.next(hero, enemies, room);
      if (enemy) [this.target, this.byItself] = [enemy.id, true];
    }
    if (enemy && !rests) {
      const nearer = this.useLeft(hero, enemy, room);
      if (!nearer && this.inReach(hero, enemy, room)) {
        aimAt = enemy;
        if (this.auto || this.struck) input.buttons |= Button.Attack;
        // A press that follows another at once needs a tick without in between.
        else if (this.sent & Button.Attack) gap = true;
        else {
          this.struck = true;
          this.strike = CAST_TICKS;
          this.strikeAim = STRIKE_AIM_TICKS;
          this.strikeAt = { x: enemy.x, y: enemy.y };
          if (!this.leftDown) this.target = undefined;
        }
      } else if (this.byItself) this.letGo();
      else {
        const away = turned && short(room, hero, behind(hero, enemy));
        if (!away) Object.assign(input, heading(this.ways, room, hero, enemy));
        else if (Math.hypot(away.x - hero.x, away.y - hero.y) > ARRIVED) {
          Object.assign(input, heading(this.ways, room, hero, away));
        }
      }
    } else if (this.destination) {
      const left = Math.hypot(this.destination.x - hero.x, this.destination.y - hero.y);
      const blocked = this.stuck > STUCK_TICKS && !this.leftDown;
      if (straight && left > ARRIVED) {
        // The walls stop the hero, or let them slide along.
        input.stickX = (this.destination.x - hero.x) / left;
        input.stickY = (this.destination.y - hero.y) / left;
      } else if (left <= ARRIVED || blocked) this.destination = undefined;
      else Object.assign(input, heading(this.ways, room, hero, this.destination));
    }

    if (turned && !walking) [input.stickX, input.stickY] = [-input.stickX, -input.stickY];
    if (
      this.door &&
      Math.hypot(this.door.x - hero.x, this.door.y - hero.y) <= (this.door.reach ?? DOOR_REACH) - 4
    ) {
      this.door = undefined;
      this.destination = undefined;
      this.using = 1;
      input.stickX = input.stickY = 0;
    }
    if (this.using > 0) {
      this.using--;
      input.buttons |= Button.Use;
    }

    // Whom a skill that helps should go to; the simulation chooses if nobody is pointed at.
    let friend: number | undefined;
    if (this.fresh > 0) {
      friend = (pick(this.pointerBody, friends) ?? pick(this.pointer, friends))?.id;
    }
    if (this.casting > 0) {
      this.casting--;
      input.buttons |= this.castSkill;
      friend = this.castFriend;
    }
    if (this.pressing > 0) {
      this.pressing--;
      input.buttons |= this.pressed;
    }
    if (friend !== undefined) input.target = friend;
    if (gap) this.strike = 0;
    if (this.strike > 0) {
      this.strike--;
      input.buttons |= Button.Attack;
    }
    const aimed = this.fresh > 0;
    if (aimed && keys.buttons & Button.Attack && !(this.sent & Button.Attack)) {
      this.strikeAim = STRIKE_AIM_TICKS;
      this.strikeAt = this.pointer;
    }
    if (this.strikeAim > 0) {
      this.strikeAim--;
      aimAt ??= this.strikeAt;
    }
    if (this.castOn !== undefined) {
      // A fiend walks on while the skill waits, and the attacks meanwhile have the same aim.
      const on = enemies.find((e) => e.id === this.castOn);
      if (on) this.castAt = { x: on.x, y: on.y };
      else this.castAim = 0;
    }
    if (this.castAim > 0) {
      this.castAim--;
      aimAt = this.castAt;
    } else if (aimed && keys.buttons & (Button.Attack | AIMED[this.heroClass])) {
      aimAt = this.pointer;
    }
    if (standing) {
      input.buttons |= Button.Attack;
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
    if (gap) input.buttons &= ~Button.Attack;
    this.sent = input.buttons;
    return input;
  }
}

/** As far from the hero as this place, on the other side. */
const behind = (hero: Point, at: Point): Point => ({ x: 2 * hero.x - at.x, y: 2 * hero.y - at.y });

/** The place itself, or if it lies in a wall the last one before it that does not. */
function short(room: Room, from: Point, to: Point): Point {
  if (!isSolidAt(room, to.x, to.y)) return to;
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  for (let back = 4; back < length; back += 4) {
    const t = 1 - back / length;
    const at = { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
    if (!isSolidAt(room, at.x, at.y)) return at;
  }
  return from;
}

/** How far a place is from a door's leaf. */
function toLeaf(at: Point, { leaf: { hinge, end } }: DoorTarget): number {
  const [dx, dy] = [end.x - hinge.x, end.y - hinge.y];
  const along = ((at.x - hinge.x) * dx + (at.y - hinge.y) * dy) / (dx * dx + dy * dy);
  const t = Math.min(Math.max(along, 0), 1);
  return Math.hypot(at.x - hinge.x - t * dx, at.y - hinge.y - t * dy);
}

/** The nearest figure the click means, if any. */
function pick<T extends Target>(at: Point, enemies: readonly T[], slack = 0): T | undefined {
  let best: T | undefined;
  let gap = PICK_MARGIN + slack;
  for (const enemy of enemies) {
    const edge = Math.hypot(enemy.x - at.x, enemy.y - at.y) - enemy.radius;
    if (edge <= gap) [best, gap] = [enemy, edge];
  }
  return best;
}

/** The stick towards a place, around walls. */
function heading(
  ways: HeroWays,
  room: Room,
  from: Point,
  to: Point,
): { stickX: number; stickY: number } {
  let goal = to;
  // Doors do not stop the way: walking up to one opens it.
  if (!lineOfSight(room, from, to)) goal = ways.next(room, from, to) ?? to;
  const x = goal.x - from.x;
  const y = goal.y - from.y;
  const length = Math.hypot(x, y);
  return length > 0 ? { stickX: x / length, stickY: y / length } : { stickX: 0, stickY: 0 };
}

/**
 * Calls `present` whenever the player does anything on the page, also beside the game. A pointer at rest
 * is no sign, although some browsers report a move when the page changes under it.
 */
export function watchPresence(page: EventTarget, present: () => void): void {
  for (const type of ["keydown", "pointerdown", "touchstart", "wheel"]) {
    page.addEventListener(type, present, { capture: true, passive: true });
  }
  let last = "";
  const moved = (event: Event): void => {
    const { screenX, screenY } = event as MouseEvent;
    const at = `${screenX},${screenY}`;
    if (at !== last) present();
    last = at;
  };
  page.addEventListener("pointermove", moved, { capture: true, passive: true });
}
