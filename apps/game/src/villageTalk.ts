/**
 * Talking to the people of the village: whom one is close enough to, and what they say now. It
 * happens on the own screen only; the server knows nothing of it. No Phaser.
 */
import { isVillager, type Point, type Room, type Villager } from "@couch-crawl/sim";
import { say } from "./keymap";
import type { DoorTarget } from "./mouse";
import { talkOf } from "./villageText";

/** World units from which somebody can be talked to, and from which they still are listened to. */
export const TALK_REACH = 48;
const LISTEN_REACH = 90;
/** World units, each way, from the feet to what is behind the head on the screen. */
const HEAD = 45;
/** Nobody says more at a time than this. */
export const LINE_LENGTH = 150;
/** A line stands long enough to be read slowly. */
const LINE_MS = 4000;
const CHARACTER_MS = 90;

export interface Speech {
  who: Villager;
  at: Point;
  name: string;
  text: string;
  /** Which of how many lines, from 1. */
  nth: number;
  of: number;
}

export interface Person extends Point {
  kind: Villager;
}

export const people = (room: Room): Person[] =>
  (room.landmarks ?? []).flatMap(({ kind, x, y }) => (isVillager(kind) ? [{ kind, x, y }] : []));

/** Clicked like a door: the hero walks up to them and uses them. */
export const folkTarget = ({ x, y }: Point): DoorTarget => ({
  index: -1,
  x,
  y,
  open: true,
  // From the feet to the head as it is seen: up the screen is back in both directions.
  leaf: { hinge: { x, y }, end: { x: x - HEAD, y: y - HEAD } },
  margin: 14,
  reach: TALK_REACH,
});
export const folkTargets = (room: Room): DoorTarget[] => people(room).map(folkTarget);

const apart = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);

export class VillageTalk {
  private person: Person | undefined;
  private until = 0;
  /** What each has said last: whoever comes back hears the next. */
  private readonly said = new Map<Villager, number>();
  private pressed = false;

  /** Whom the hero can talk to where they stand. */
  static near(room: Room, own: Point): Person | undefined {
    return people(room)
      .filter((person) => apart(person, own) <= TALK_REACH)
      .sort((a, b) => apart(a, own) - apart(b, own))[0];
  }

  /** Every tick: whether the key or a click asks for a line. One press, one line. */
  press(down: boolean, room: Room, own: Point, now: number): void {
    const fresh = down && !this.pressed;
    this.pressed = down;
    const person = fresh ? VillageTalk.near(room, own) : undefined;
    if (!person) return;
    const { lines } = talkOf(person.kind);
    const nth = ((this.said.get(person.kind) ?? -1) + 1) % lines.length;
    this.said.set(person.kind, nth);
    this.person = person;
    this.until = now + LINE_MS + lines[nth]!.length * CHARACTER_MS;
  }

  /** What is being said: until it has been read, or the hero walks off. */
  speech(room: Room, own: Point | undefined, now: number): Speech | undefined {
    const { person } = this;
    if (!person) return undefined;
    // On another floor there is nobody.
    const there = people(room).some(({ x, y }) => x === person.x && y === person.y);
    if (!own || !there || now >= this.until || apart(person, own) > LISTEN_REACH) {
      this.person = undefined;
      return undefined;
    }
    const { name, lines } = talkOf(person.kind);
    const nth = this.said.get(person.kind)!;
    return {
      who: person.kind,
      at: person,
      name,
      text: say(lines[nth]!),
      nth: nth + 1,
      of: lines.length,
    };
  }
}
