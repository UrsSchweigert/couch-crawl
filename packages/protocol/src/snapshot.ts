/**
 * The binary world snapshot the server sends each player, 20 times per second.
 *
 * Header (little endian, 12 bytes):
 *   0  u8   protocol version
 *   1  u8   flags (bit 0: ack is set, bit 1: the exit is open, bit 2: the room is cleared,
 *              bit 3: the party is on its way up)
 *   2  u32  server tick
 *   6  u32  seq of the last input of this player the server applied
 *   10 u16  entity count
 * Entity (10 bytes):
 *   0 u8 kind (low 2 bits), bit 2: a hero's action is 16 more or an enemy is marked, bit 3: a hero who
 *     wants to take the stairs or an enemy that burns, and action (high 4 bits: what a hero is doing, 0
 *     for nothing)
 *   1 u16 id   3 u16 x   5 u16 y   7 u8 facing   9 u8 health
 *   8 u8 aim (enemies: their type in bits 0 to 3, and in bits 4 to 7 which elite of its floor, for
 *     its name, counted from 1, or 0: none; projectiles: their radius)
 * A hero's id holds the slot in bits 0 to 3, the class in bits 4 to 6, in bit 7 that a friend is
 * taking their ailment off, Stealth in bit 8, how the weapon and the armour look (0 to 2, `lookOf`
 * in packages/sim) in bits 9 to 10 and 11 to 12, the ailment (`Ailment` in packages/sim) in bits 13
 * to 14, and in bit 15 that the hero is slowed. The action of a projectile says what it is
 * (`Missile` and `Marked` in packages/sim): spore, light, arrow, circle, net and so on; its facing
 * is the way it flies, or, for the Supper bell, the slot of the hero it hangs over. The health of light and arrows is the look (0 to 2) of the
 * weapon they come from.
 * Positions are in eighths of a world unit, angles in 1/256 of a turn.
 */
import { PROTOCOL_VERSION } from "./version";

export const SNAPSHOT_HEADER_BYTES = 12;
export const SNAPSHOT_ENTITY_BYTES = 10;
/** A snapshot stays below one network packet. */
export const MAX_SNAPSHOT_BYTES = 1200;
export const MAX_SNAPSHOT_ENTITIES = Math.floor(
  (MAX_SNAPSHOT_BYTES - SNAPSHOT_HEADER_BYTES) / SNAPSHOT_ENTITY_BYTES,
);
/** Largest coordinate that fits, in world units. */
export const MAX_SNAPSHOT_COORDINATE = 0xffff / 8;

/** The ghost is a kick-off's host: a place, a direction, and nothing else that means anything. */
export const EntityKind = { Hero: 0, Enemy: 1, Projectile: 2, Ghost: 3 } as const;
export type EntityKindValue = (typeof EntityKind)[keyof typeof EntityKind];

export interface SnapshotEntity {
  kind: EntityKindValue;
  /** For heroes the slot, for the ghost `HOST_SLOT`. */
  id: number;
  x: number;
  y: number;
  /** Radians. */
  facing: number;
  aim: number;
  /**
   * Heroes: points. Enemies: 0 to 255 of their maximum. Spores: ticks until the burst. Circles
   * and nets: 0 to 255 of their time. Light and arrows: the look of the weapon, 0 to 2.
   */
  health: number;
  action: number;
  /** Heroes only: has asked to take the stairs. */
  ready?: boolean;
  /** Enemies: their type. Heroes: their class. */
  variant?: number;
  /** Heroes only: in Stealth. */
  hidden?: boolean;
  /** Heroes only: how good weapon and armour look, 0 to 2. */
  looks?: readonly [weapon: number, armour: number];
  /**
   * Heroes only: what a fiend or boss has left on them (0: nothing), and somebody helps. The last
   * kind, 4, is one that nobody helps with by standing by: it comes without `helped`.
   */
  ailment?: number;
  helped?: boolean;
  /** Heroes only: walks at half speed. */
  slowed?: boolean;
  /** Enemies only: a burning arrow has set it on fire. */
  burning?: boolean;
  /** Enemies only: a Battlemage has marked it, so that everybody hurts it more. */
  marked?: boolean;
  elite?: boolean;
  /** Elites only: which one of its floor, 0 to 14. */
  nth?: number;
  /** Projectiles that cover ground: how far, in whole world units up to 255. */
  radius?: number;
}

export interface Snapshot {
  tick: number;
  /** Undefined until the server has applied an input of this player. */
  ackSeq: number | undefined;
  exitOpen?: boolean;
  cleared?: boolean;
  goingUp?: boolean;
  entities: SnapshotEntity[];
}

const FLAG_ACK = 1 << 0;
const FLAG_EXIT_OPEN = 1 << 1;
const FLAG_CLEARED = 1 << 2;
const FLAG_UP = 1 << 3;
const KIND = 0x3;
/** The fifth bit of a hero's action, or an enemy's mark. */
const MORE = 1 << 2;
const READY = 1 << 3;
const TYPE = 0xf;
const NTH_BIT = 4;
/** The most elites a floor can have, each told apart. */
export const MAX_ELITES = 0xf;
const CLASS = 0x7;
const HELPED = 1 << 7;
const HIDDEN = 1 << 8;
/** Where the looks of weapon and armour are in a hero's id, two bits each. */
const LOOK_BITS = [9, 11] as const;
const AILMENT_BIT = 13;
/** "Helped" with no ailment in its two bits: the fifth value, which has no room there. */
const LAST_AILMENT = 4;
const SLOWED = 1 << 15;
const TURN = Math.PI * 2;

const fixed = (v: number): number =>
  Math.round(Math.min(Math.max(v, 0), MAX_SNAPSHOT_COORDINATE) * 8);
const angle = (radians: number): number => Math.round((radians / TURN) * 256) & 0xff;

const looks = ([weapon, armour]: readonly [number, number] = [0, 0]): number =>
  ((weapon & 3) << LOOK_BITS[0]) | ((armour & 3) << LOOK_BITS[1]);

/** A hero's slot in place of the angle of an entity that flies nowhere, and back. */
export const slotAsFacing = (slot: number): number => (slot / 256) * TURN;
export const facingAsSlot = (facing: number): number => angle(facing);

/** What the two bytes of a hero's id say. */
const heroBits = (e: SnapshotEntity): number =>
  (e.id & 0xf) |
  (((e.variant ?? 0) & CLASS) << 4) |
  (e.ailment === LAST_AILMENT || (e.ailment && e.helped) ? HELPED : 0) |
  (e.hidden ? HIDDEN : 0) |
  looks(e.looks) |
  (((e.ailment ?? 0) & 3) << AILMENT_BIT) |
  (e.slowed ? SLOWED : 0);

function ailmentOf(id: number): Pick<SnapshotEntity, "ailment" | "helped"> {
  const ailment = (id >> AILMENT_BIT) & 3;
  const helped = (id & HELPED) !== 0;
  if (ailment === 0) return helped ? { ailment: LAST_AILMENT } : {};
  return helped ? { ailment, helped } : { ailment };
}

/** Entities past the size limit are left out, so list the important ones first. */
export function encodeSnapshot(snapshot: Snapshot): Uint8Array {
  const count = Math.min(snapshot.entities.length, MAX_SNAPSHOT_ENTITIES);
  const bytes = new Uint8Array(SNAPSHOT_HEADER_BYTES + count * SNAPSHOT_ENTITY_BYTES);
  const view = new DataView(bytes.buffer);
  view.setUint8(0, PROTOCOL_VERSION);
  view.setUint8(
    1,
    (snapshot.ackSeq === undefined ? 0 : FLAG_ACK) |
      (snapshot.exitOpen ? FLAG_EXIT_OPEN : 0) |
      (snapshot.cleared ? FLAG_CLEARED : 0) |
      (snapshot.goingUp ? FLAG_UP : 0),
  );
  view.setUint32(2, snapshot.tick >>> 0, true);
  view.setUint32(6, (snapshot.ackSeq ?? 0) >>> 0, true);
  view.setUint16(10, count, true);
  for (let i = 0; i < count; i++) {
    const e = snapshot.entities[i]!;
    const at = SNAPSHOT_HEADER_BYTES + i * SNAPSHOT_ENTITY_BYTES;
    const enemy = e.kind === EntityKind.Enemy;
    const more = (e.kind === EntityKind.Hero && e.action > 0xf) || (enemy && e.marked) ? MORE : 0;
    const ready = e.ready || e.burning ? READY : 0;
    view.setUint8(at, e.kind | more | ready | ((e.action & 0xf) << 4));
    view.setUint16(at + 1, e.kind === EntityKind.Hero ? heroBits(e) : e.id, true);
    view.setUint16(at + 3, fixed(e.x), true);
    view.setUint16(at + 5, fixed(e.y), true);
    view.setUint8(at + 7, angle(e.facing));
    view.setUint8(
      at + 8,
      e.kind === EntityKind.Enemy
        ? ((e.variant ?? 0) & TYPE) | (e.elite ? (((e.nth ?? 0) % MAX_ELITES) + 1) << NTH_BIT : 0)
        : e.kind === EntityKind.Projectile
          ? Math.min(Math.round(e.radius ?? 0), 0xff)
          : angle(e.aim),
    );
    view.setUint8(at + 9, Math.min(Math.max(Math.ceil(e.health), 0), 0xff));
  }
  return bytes;
}

/** Returns undefined for anything that is not a whole snapshot of this protocol version. */
export function decodeSnapshot(bytes: Uint8Array): Snapshot | undefined {
  if (bytes.byteLength < SNAPSHOT_HEADER_BYTES) return undefined;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint8(0) !== PROTOCOL_VERSION) return undefined;
  const count = view.getUint16(10, true);
  if (bytes.byteLength !== SNAPSHOT_HEADER_BYTES + count * SNAPSHOT_ENTITY_BYTES) return undefined;
  const entities: SnapshotEntity[] = [];
  for (let i = 0; i < count; i++) {
    const at = SNAPSHOT_HEADER_BYTES + i * SNAPSHOT_ENTITY_BYTES;
    const first = view.getUint8(at);
    const kind = first & KIND;
    const id = view.getUint16(at + 1, true);
    const hero = kind === EntityKind.Hero;
    const enemy = kind === EntityKind.Enemy;
    if (first & MORE && !hero && !enemy) return undefined;
    entities.push({
      kind: kind as EntityKindValue,
      id: hero ? id & 0xf : id,
      x: view.getUint16(at + 3, true) / 8,
      y: view.getUint16(at + 5, true) / 8,
      facing: (view.getUint8(at + 7) / 256) * TURN,
      aim: !hero ? 0 : (view.getUint8(at + 8) / 256) * TURN,
      ...(enemy ? { variant: view.getUint8(at + 8) & TYPE } : {}),
      ...(enemy && view.getUint8(at + 8) >> NTH_BIT
        ? { elite: true, nth: (view.getUint8(at + 8) >> NTH_BIT) - 1 }
        : {}),
      ...(kind === EntityKind.Projectile ? { radius: view.getUint8(at + 8) } : {}),
      ...(hero ? { variant: (id >> 4) & CLASS } : {}),
      ...(hero ? ailmentOf(id) : {}),
      ...(hero && id & SLOWED ? { slowed: true } : {}),
      ...(hero && id & HIDDEN ? { hidden: true } : {}),
      ...(hero ? { looks: [(id >> LOOK_BITS[0]) & 3, (id >> LOOK_BITS[1]) & 3] as const } : {}),
      health: view.getUint8(at + 9),
      action: (first >> 4) | (hero && first & MORE ? 0x10 : 0),
      ...(enemy && first & MORE ? { marked: true } : {}),
      ...(first & READY ? (enemy ? { burning: true } : { ready: true }) : {}),
    });
  }
  const flags = view.getUint8(1);
  return {
    exitOpen: (flags & FLAG_EXIT_OPEN) !== 0,
    cleared: (flags & FLAG_CLEARED) !== 0,
    goingUp: (flags & FLAG_UP) !== 0,
    tick: view.getUint32(2, true),
    ackSeq: flags & FLAG_ACK ? view.getUint32(6, true) : undefined,
    entities,
  };
}
