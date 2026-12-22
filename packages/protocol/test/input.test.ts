import { describe, expect, it } from "vitest";
import {
  Button,
  INPUT_PACKET_BYTES,
  MAX_PLAYERS,
  PLAYER_COLORS,
  clampStick,
  decodeInput,
  encodeInput,
  isNewerSeq,
} from "../src/index";

describe("input packet", () => {
  it("is exactly 18 bytes", () => {
    const buffer = encodeInput({ seq: 1, stickX: 0, stickY: 0, buttons: 0 });
    expect(buffer.byteLength).toBe(INPUT_PACKET_BYTES);
  });

  it("round-trips seq, stick and buttons", () => {
    const buttons = Button.Attack | Button.Dodge | Button.Talk;
    const result = decodeInput(encodeInput({ seq: 123456, stickX: 0.5, stickY: -0.25, buttons }));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.packet.seq).toBe(123456);
    expect(result.packet.stickX).toBeCloseTo(0.5, 5);
    expect(result.packet.stickY).toBeCloseTo(-0.25, 5);
    expect(result.packet.buttons).toBe(buttons);
  });

  it("round-trips the aim direction and leaves it zero without one", () => {
    for (const [aimX, aimY] of [
      [1, 0],
      [0, -1],
      [-3, -4],
    ] as const) {
      const result = decodeInput(
        encodeInput({ seq: 1, stickX: 0, stickY: 0, buttons: 0, aimX, aimY }),
      );
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.packet.aimX).toBeCloseTo(aimX / Math.hypot(aimX, aimY), 3);
      expect(result.packet.aimY).toBeCloseTo(aimY / Math.hypot(aimX, aimY), 3);
    }
    const none = decodeInput(encodeInput({ seq: 1, stickX: 1, stickY: 0, buttons: 0 }));
    expect(none.ok && none.packet.aimX === 0 && none.packet.aimY === 0).toBe(true);
  });

  it("ignores the angle bytes when the aim flag is clear", () => {
    const buffer = encodeInput({ seq: 1, stickX: 0, stickY: 0, buttons: 0 });
    new DataView(buffer).setUint16(16, 12345, true);
    const result = decodeInput(buffer);
    expect(result.ok && result.packet.aimX === 0 && result.packet.aimY === 0).toBe(true);
  });

  it("clamps an oversized stick to the unit circle", () => {
    const result = decodeInput(encodeInput({ seq: 1, stickX: 3, stickY: 4, buttons: 0 }));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(Math.hypot(result.packet.stickX, result.packet.stickY)).toBeCloseTo(1, 5);
  });

  it("rejects wrong length, wrong version and non-finite sticks", () => {
    expect(decodeInput(new ArrayBuffer(8))).toEqual({ ok: false, reason: "length" });

    const wrongVersion = encodeInput({ seq: 1, stickX: 0, stickY: 0, buttons: 0 });
    new DataView(wrongVersion).setUint8(0, 250);
    expect(decodeInput(wrongVersion)).toEqual({ ok: false, reason: "version" });

    const nan = encodeInput({ seq: 1, stickX: 0, stickY: 0, buttons: 0 });
    new DataView(nan).setFloat32(8, Number.NaN, true);
    expect(decodeInput(nan)).toEqual({ ok: false, reason: "nan" });
  });
});

describe("helpers", () => {
  it("clampStick leaves vectors inside the circle untouched", () => {
    expect(clampStick(0.3, 0.4)).toEqual({ x: 0.3, y: 0.4 });
    expect(clampStick(0, 0)).toEqual({ x: 0, y: 0 });
  });

  it("isNewerSeq handles ordering and wrap-around", () => {
    expect(isNewerSeq(5, 4)).toBe(true);
    expect(isNewerSeq(4, 5)).toBe(false);
    expect(isNewerSeq(4, 4)).toBe(false);
    expect(isNewerSeq(2, 0xfffffffe)).toBe(true);
  });

  it("has enough distinct colours for everybody to choose", () => {
    expect(PLAYER_COLORS.length).toBeGreaterThan(MAX_PLAYERS);
    expect(new Set(PLAYER_COLORS).size).toBe(PLAYER_COLORS.length);
  });
});
