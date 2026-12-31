/**
 * Shared protocol between the game server and its peers (players and the admin page).
 * Keep this package free of DOM, Node and Phaser imports.
 */

import { PROTOCOL_VERSION } from "./version";

export * from "./cancelling";
export * from "./check";
export * from "./classes";
export * from "./levels";
export * from "./messages";
export * from "./colors";
export * from "./failed";
export * from "./holidays";
export * from "./invitations";
export * from "./pictures";
export * from "./played";
export * from "./refused";
export * from "./reports";
export * from "./snapshot";
export * from "./stays";
export * from "./tariffs";
export * from "./voice";
export * from "./transport";
export * from "./websocket";

export { PROTOCOL_VERSION };
export const MAX_PLAYERS = 10;
/** The number of a kick-off's host in the roster, the chat and the calls: after every player's. */
export const HOST_SLOT = MAX_PLAYERS;
export const INPUT_PACKET_BYTES = 18;

/** Button bit flags carried in every input packet. */
export const Button = {
  Attack: 1 << 0,
  Skill1: 1 << 1,
  Skill2: 1 << 2,
  Skill3: 1 << 3,
  Dodge: 1 << 4,
  Potion: 1 << 5,
  Talk: 1 << 6,
  /** Opens or closes the door at hand. */
  Use: 1 << 7,
  /** The fourth ability of the class, and its ultimate. */
  Skill4: 1 << 8,
  Skill5: 1 << 9,
} as const;

export type ButtonMask = number;

/** One player input sample. Stick is a vector inside the unit circle. */
export interface InputPacket {
  /** Monotonic sequence number per player; the server keeps only the newest. */
  seq: number;
  stickX: number;
  stickY: number;
  buttons: ButtonMask;
  /** Aim direction of a mouse user. Zero vector or absent: the simulation aims. */
  aimX?: number;
  aimY?: number;
  /** The slot of the hero the player points at, for skills that help one. */
  target?: number;
}

export const NEUTRAL_INPUT: Readonly<InputPacket> = Object.freeze({
  seq: 0,
  stickX: 0,
  stickY: 0,
  buttons: 0,
});

const FLAG_AIM = 1 << 0;
/** Bits 1 to 4 of the flags: the slot pointed at plus one, 0 for nobody. */
const TARGET_SHIFT = 1;
const ANGLE_STEPS = 0x10000;

/**
 * Binary layout (little endian, 18 bytes):
 *   0  u8   protocol version
 *   1  u8   flags (bit 0: aim angle is set, bits 1 to 4: slot pointed at plus one)
 *   2  u16  buttons
 *   4  u32  seq
 *   8  f32  stickX
 *   12 f32  stickY
 *   16 u16  aim angle, full turn = 65536
 */
export function encodeInput(packet: InputPacket): ArrayBuffer {
  const buffer = new ArrayBuffer(INPUT_PACKET_BYTES);
  const view = new DataView(buffer);
  const stick = clampStick(packet.stickX, packet.stickY);
  const aimX = packet.aimX ?? 0;
  const aimY = packet.aimY ?? 0;
  const hasAim = Number.isFinite(aimX) && Number.isFinite(aimY) && (aimX !== 0 || aimY !== 0);
  view.setUint8(0, PROTOCOL_VERSION);
  const { target = -1 } = packet;
  const pointed = target >= 0 && target < MAX_PLAYERS ? target + 1 : 0;
  view.setUint8(1, (hasAim ? FLAG_AIM : 0) | (pointed << TARGET_SHIFT));
  view.setUint16(2, packet.buttons & 0xffff, true);
  view.setUint32(4, packet.seq >>> 0, true);
  view.setFloat32(8, stick.x, true);
  view.setFloat32(12, stick.y, true);
  if (hasAim) {
    const turns = Math.atan2(aimY, aimX) / (Math.PI * 2);
    view.setUint16(16, Math.round(turns * ANGLE_STEPS) & 0xffff, true);
  }
  return buffer;
}

export type DecodeResult =
  { ok: true; packet: InputPacket } | { ok: false; reason: "length" | "version" | "nan" };

/** Decodes and sanitises a packet from an untrusted client. */
export function decodeInput(buffer: ArrayBuffer): DecodeResult {
  if (buffer.byteLength !== INPUT_PACKET_BYTES) return { ok: false, reason: "length" };
  const view = new DataView(buffer);
  if (view.getUint8(0) !== PROTOCOL_VERSION) return { ok: false, reason: "version" };
  const rawX = view.getFloat32(8, true);
  const rawY = view.getFloat32(12, true);
  if (!Number.isFinite(rawX) || !Number.isFinite(rawY)) return { ok: false, reason: "nan" };
  const stick = clampStick(rawX, rawY);
  const hasAim = (view.getUint8(1) & FLAG_AIM) !== 0;
  const pointed = (view.getUint8(1) >> TARGET_SHIFT) & 0xf;
  const angle = (view.getUint16(16, true) / ANGLE_STEPS) * Math.PI * 2;
  return {
    ok: true,
    packet: {
      seq: view.getUint32(4, true),
      stickX: stick.x,
      stickY: stick.y,
      buttons: view.getUint16(2, true),
      aimX: hasAim ? Math.cos(angle) : 0,
      aimY: hasAim ? Math.sin(angle) : 0,
      ...(pointed > 0 && pointed <= MAX_PLAYERS ? { target: pointed - 1 } : {}),
    },
  };
}

/** Clamps a stick vector to the unit circle. */
export function clampStick(x: number, y: number): { x: number; y: number } {
  const length = Math.hypot(x, y);
  if (length <= 1 || length === 0) return { x, y };
  return { x: x / length, y: y / length };
}

/** True when `candidate` is newer than `current`, tolerating u32 wrap-around. */
export function isNewerSeq(candidate: number, current: number): boolean {
  const diff = (candidate - current) >>> 0;
  return diff !== 0 && diff < 0x80000000;
}
export * from "./billing";
export * from "./feedback";
export * from "./mailTemplate";
export * from "./signals";
