import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import {
  FADE,
  LIGHT_PATCHES,
  RIM,
  SKIP,
  STRETCH,
  facing,
  limited,
  NO_PICTURE,
  SLOTS,
  lightFragment,
  outside,
  pack,
  unpack,
} from "../src/lightShader";

const require = createRequire(import.meta.url);
/** Phaser's own text, by its file: the package does not hand it out by name. */
const phasersLights = require(
  join(dirname(require.resolve("phaser")), "../src/renderer/webgl/shaders/DefineLights-glsl.js"),
) as string;

/** As the graphics chip gets it. */
const sent = (value: number): number => new Float32Array([value])[0]!;

describe("the place of a picture, in one number", () => {
  it("keeps the slot, the light and the turn", () => {
    for (let slot = 0; slot < SLOTS; slot++) {
      for (const turned of [0, 1, -1, Math.PI, -Math.PI, 3.1, -3.1]) {
        const back = unpack(sent(pack(slot, true, turned)));
        expect(back.slot).toBe(slot);
        expect(back.lit).toBe(true);
        expect(back.turned).toBeCloseTo(turned, 4);
      }
      expect(unpack(sent(pack(slot, true))).turned).toBe(0);
    }
  });

  it("knows what is not lit, also shapes without a picture", () => {
    for (let slot = 0; slot <= NO_PICTURE; slot++) {
      expect(unpack(sent(pack(slot, false)))).toEqual({ slot, lit: false, turned: 0 });
    }
  });

  it("brings more than half a turn back into range", () => {
    for (const turned of [4, -4, 7, 100]) {
      const back = unpack(sent(pack(3, true, turned)));
      expect(back.slot).toBe(3);
      expect(Math.cos(back.turned)).toBeCloseTo(Math.cos(turned), 4);
      expect(Math.sin(back.turned)).toBeCloseTo(Math.sin(turned), 4);
    }
  });
});

describe("what is left out", () => {
  const box = (x: number, y: number, w: number, h: number): boolean =>
    outside(x, y, x, y + h, x + w, y, x + w, y + h, 100, 50);

  it("is only what lies wholly beside the picture", () => {
    expect(box(-20, 10, 20, 10)).toBe(true);
    expect(box(100, 10, 20, 10)).toBe(true);
    expect(box(10, -10, 20, 10)).toBe(true);
    expect(box(10, 50, 20, 10)).toBe(true);
    expect(box(-19.5, 10, 20, 10)).toBe(false);
    expect(box(99.5, 49.5, 20, 10)).toBe(false);
  });

  it("is never what covers the whole picture, or a corner of it when turned", () => {
    expect(box(-50, -50, 300, 300)).toBe(false);
    expect(outside(-10, 25, 50, 80, 50, -30, 110, 25, 100, 50)).toBe(false);
  });
});

describe("the shader", () => {
  it("takes from every slot, and from no more than WebGL promises", () => {
    const text = lightFragment("vec4 applyTint(vec4 color) { return color; }");
    expect(SLOTS * 2).toBeLessThanOrEqual(16);
    for (let i = 0; i < SLOTS; i++) {
      expect(text).toContain(`uPictures[${i}]`);
      expect(text).toContain(`uReliefs[${i}]`);
    }
  });

  it("leaves two pictures for the light when that is drawn small", () => {
    const text = lightFragment("", "small");
    expect(text).toContain(`uniform sampler2D uReliefs[${SLOTS - 1}]`);
    expect(text).not.toContain(`uReliefs[${SLOTS - 1}],`);
    expect(text).not.toContain("uLightCount) break");
    expect(lightFragment("")).toContain("uLightCount) break");
  });

  it("does the same sums as Phaser's with our changes, which still fit Phaser's text", () => {
    let phasers = phasersLights;
    for (const [line, replacement] of LIGHT_PATCHES) {
      expect(phasers.split(line)).toHaveLength(2);
      phasers = phasers.replace(line, replacement);
    }
    const ours = lightFragment("");
    for (const sum of [STRETCH, SKIP, RIM, FADE]) {
      expect(phasers).toContain(sum);
      expect(ours).toContain(sum);
    }
    expect(phasers).toContain(facing("lightNormal"));
    expect(ours).toContain(facing("normalize(lightDir)"));
    expect(phasers).toContain(limited("uAmbientLightColor", "finalColor"));
    expect(ours).toContain(limited("uAmbient", "light"));
  });
});
