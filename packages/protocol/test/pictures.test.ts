import { describe, expect, it } from "vitest";
import {
  MAX_PICTURE_BYTES,
  MAX_SCANS,
  PICTURE_HEIGHT,
  PICTURE_WIDTH,
  cleanJpeg,
  decodeAdminMessage,
  decodeServerMessage,
  encodeMessage,
} from "../src";
import { END, SCAN, frame, jpeg, segment } from "./jpeg";

const text = (value: string): number[] => [...new TextEncoder().encode(value)];

describe("a picture that is sent in", () => {
  it("passes as it is", () => {
    const plain = jpeg();
    expect(cleanJpeg(plain)).toEqual(plain);
  });

  it("loses all that says something about it, and what follows it", () => {
    const talking = jpeg([
      segment(0xe1, text("Exif: Ada's laptop, 52.5 N 13.4 E")),
      segment(0xfe, text("a comment")),
    ]);
    const cleaned = cleanJpeg(new Uint8Array([...talking, ...text("<script>")]));
    expect(cleaned).toEqual(jpeg());
  });

  it("may come in several scans with restarts and stuffed bytes", () => {
    const more = [...segment(0xda, [1, 1, 0]), 7, 0xff, 0, 0xff, 0xd0, 8];
    const several = new Uint8Array([
      ...[0xff, 0xd8],
      ...frame(PICTURE_WIDTH, PICTURE_HEIGHT, 0xc2),
      ...SCAN,
      ...segment(0xc4, [1]),
      ...more,
      ...END,
    ]);
    expect(cleanJpeg(several)).toEqual(several);
  });

  it("has no more scans than a browser writes", () => {
    const file = (scans: number): Uint8Array =>
      new Uint8Array([
        ...[0xff, 0xd8],
        ...frame(PICTURE_WIDTH, PICTURE_HEIGHT, 0xc2),
        ...Array.from({ length: scans }, () => SCAN).flat(),
        ...END,
      ]);
    expect(cleanJpeg(file(MAX_SCANS))).toBeDefined();
    expect(cleanJpeg(file(MAX_SCANS + 1))).toBe(undefined);
  });

  it("is refused if it is anything else", () => {
    const good = jpeg();
    const bad: Record<string, Uint8Array> = {
      nothing: new Uint8Array(),
      html: new Uint8Array(text("<!doctype html><script>alert(1)</script>")),
      png: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      "only the start": good.subarray(0, 2),
      "no end": good.subarray(0, good.length - 2),
      "too wide": jpeg([], frame(PICTURE_WIDTH + 1, PICTURE_HEIGHT)),
      small: jpeg([], frame(1, 1)),
      "two frames": jpeg([frame(PICTURE_WIDTH, PICTURE_HEIGHT)]),
      "no frame": jpeg([], []),
      "a scan first": new Uint8Array([0xff, 0xd8, ...SCAN, ...frame(1280, 720), ...END]),
      "a length past the end": new Uint8Array([0xff, 0xd8, 0xff, 0xdb, 0xff, 0xff, 0]),
      "a length of nothing": new Uint8Array([0xff, 0xd8, 0xff, 0xdb, 0, 0, 0xff, 0xd9]),
      "no scan": new Uint8Array([0xff, 0xd8, ...frame(1280, 720), ...END]),
      "too large": jpeg([segment(0xda, []), new Array<number>(MAX_PICTURE_BYTES).fill(1)]),
    };
    for (const [what, bytes] of Object.entries(bad)) expect(cleanJpeg(bytes), what).toBe(undefined);
  });
});

describe("the messages about pictures", () => {
  const state = {
    type: "state",
    phase: "lobby",
    ...{ locked: false, shared: true, decorations: true, quests: 0 },
    pictures: "on",
  } as const;

  it("say whether some are taken, and ask one player for one", () => {
    expect(decodeServerMessage(encodeMessage(state))).toEqual(state);
    expect(decodeServerMessage(JSON.stringify({ ...state, pictures: true }))).toBe(undefined);
    const asked = { type: "picture", ticket: "0123456789abcdef".repeat(2) } as const;
    expect(decodeServerMessage(encodeMessage(asked))).toEqual(asked);
    for (const ticket of ["", "../x", 7, asked.ticket.toUpperCase()]) {
      expect(decodeServerMessage(JSON.stringify({ type: "picture", ticket }))).toBe(undefined);
    }
  });

  it("switch them off and on", () => {
    for (const on of [true, false]) {
      expect(decodeAdminMessage(encodeMessage({ type: "pictures", on }))).toEqual({
        type: "pictures",
        on,
      });
    }
    expect(decodeAdminMessage('{"type":"pictures","on":1}')).toBe(undefined);
  });
});
