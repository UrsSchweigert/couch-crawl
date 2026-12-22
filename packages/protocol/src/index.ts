/**
 * Shared protocol between the game server and its peers (players and the admin page).
 * Keep this package free of DOM, Node and Phaser imports.
 */

export * from "./transport";

export const PROTOCOL_VERSION = 1;
export const MAX_PLAYERS = 10;
export const INPUT_PACKET_BYTES = 16;

/** Button bit flags carried in every input packet. */
export const Button = {
  Attack: 1 << 0,
  Skill1: 1 << 1,
  Skill2: 1 << 2,
  Skill3: 1 << 3,
  Dodge: 1 << 4,
  Potion: 1 << 5,
  Talk: 1 << 6,
} as const;

export type ButtonMask = number;

/** One player input sample. Stick is a vector inside the unit circle. */
export interface InputPacket {
  /** Monotonic sequence number per player; the server keeps only the newest. */
  seq: number;
  stickX: number;
  stickY: number;
  buttons: ButtonMask;
}

export const NEUTRAL_INPUT: Readonly<InputPacket> = Object.freeze({
  seq: 0,
  stickX: 0,
  stickY: 0,
  buttons: 0,
});

/**
 * Binary layout (little endian, 16 bytes):
 *   0  u8   protocol version
 *   1  u8   reserved (0)
 *   2  u16  buttons
 *   4  u32  seq
 *   8  f32  stickX
 *   12 f32  stickY
 */
export function encodeInput(packet: InputPacket): ArrayBuffer {
  const buffer = new ArrayBuffer(INPUT_PACKET_BYTES);
  const view = new DataView(buffer);
  const stick = clampStick(packet.stickX, packet.stickY);
  view.setUint8(0, PROTOCOL_VERSION);
  view.setUint8(1, 0);
  view.setUint16(2, packet.buttons & 0xffff, true);
  view.setUint32(4, packet.seq >>> 0, true);
  view.setFloat32(8, stick.x, true);
  view.setFloat32(12, stick.y, true);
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
  return {
    ok: true,
    packet: {
      seq: view.getUint32(4, true),
      stickX: stick.x,
      stickY: stick.y,
      buttons: view.getUint16(2, true),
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

/** Fixed player colours, colour-blind safe (Okabe-Ito based), indexed by slot 0..9. */
export const PLAYER_COLORS: readonly number[] = [
  0xe69f00, 0x56b4e9, 0x009e73, 0xf0e442, 0x0072b2, 0xd55e00, 0xcc79a7, 0xffffff, 0x999999,
  0x8b5cf6,
];
