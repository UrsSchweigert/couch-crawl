/** Pictures of a session (docs/specs/pictures.md): their limits, and the check of one sent in. */

/** The best scenes of a session, and as many pictures at most. */
export const PICTURES_PER_SESSION = 10;
export const PICTURE_WIDTH = 1280;
export const PICTURE_HEIGHT = 720;
/** Ten of them go with one mail. */
export const MAX_PICTURE_BYTES = 400 * 1024;
/** They are deleted after this many days. */
export const PICTURE_DAYS = 30;
/** How long a browser has to send the picture it was asked for. */
export const TICKET_MS = 15_000;

/** "none": this session has nowhere to keep them, or its booking has them switched off. */
export const PICTURE_STATES = ["none", "on", "off"] as const;
export type Pictures = (typeof PICTURE_STATES)[number];

const TICKET = /^[0-9a-f]{32}$/;
export const isTicket = (value: unknown): value is string =>
  typeof value === "string" && TICKET.test(value);

const START = 0xd8;
const END = 0xd9;
const SCAN = 0xda;
/** Tables and restart interval. */
const TABLES = new Set([0xdb, 0xc4, 0xdd]);
/** Baseline, extended and progressive: what browsers write. */
const FRAMES = new Set([0xc0, 0xc1, 0xc2]);
/** Browsers write about ten at most. Many more only keep whoever draws the picture busy. */
export const MAX_SCANS = 20;
/** Application data and comments: where a camera or a program would say who and where. */
const isExtra = (marker: number): boolean => (marker >= 0xe0 && marker <= 0xef) || marker === 0xfe;

/**
 * A JPEG with nothing in it but the picture: what a browser sends is not to be trusted. Everything
 * that says something about the file, and whatever follows the picture, is left out. Undefined for
 * anything that is not a JPEG, is too large, or has other sides than a picture of the game.
 */
export function cleanJpeg(bytes: Uint8Array): Uint8Array | undefined {
  if (bytes.length > MAX_PICTURE_BYTES || bytes[0] !== 0xff || bytes[1] !== START) return undefined;
  const kept: Uint8Array[] = [bytes.subarray(0, 2)];
  let framed = false;
  let scans = 0;
  let at = 2;
  while (at + 1 < bytes.length) {
    const marker = bytes[at + 1]!;
    if (bytes[at] !== 0xff) return undefined;
    if (marker === END) {
      if (scans === 0) return undefined;
      kept.push(bytes.subarray(at, at + 2));
      return joined(kept);
    }
    if (at + 4 > bytes.length) return undefined;
    const length = (bytes[at + 2]! << 8) | bytes[at + 3]!;
    let end = at + 2 + length;
    if (length < 2 || end > bytes.length) return undefined;
    if (FRAMES.has(marker)) {
      if (framed || !rightSides(bytes.subarray(at + 4, end))) return undefined;
      framed = true;
    } else if (marker === SCAN) {
      if (!framed || ++scans > MAX_SCANS) return undefined;
      end = endOfScan(bytes, end);
    } else if (!TABLES.has(marker) && !isExtra(marker)) return undefined;
    if (!isExtra(marker)) kept.push(bytes.subarray(at, end));
    at = end;
  }
  return undefined;
}

/** 8 bits, height, width, and grey or three colours. */
function rightSides(frame: Uint8Array): boolean {
  if (frame.length < 6 || frame[0] !== 8 || (frame[5] !== 1 && frame[5] !== 3)) return false;
  const height = (frame[1]! << 8) | frame[2]!;
  const width = (frame[3]! << 8) | frame[4]!;
  return width === PICTURE_WIDTH && height === PICTURE_HEIGHT;
}

/** The next marker that is neither a stuffed byte nor a restart. */
function endOfScan(bytes: Uint8Array, from: number): number {
  let at = from;
  for (; at + 1 < bytes.length; at++) {
    if (bytes[at] !== 0xff) continue;
    const next = bytes[at + 1]!;
    if (next !== 0 && next !== 0xff && !(next >= 0xd0 && next <= 0xd7)) return at;
  }
  return bytes.length;
}

function joined(parts: Uint8Array[]): Uint8Array {
  const whole = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    whole.set(part, at);
    at += part.length;
  }
  return whole;
}
