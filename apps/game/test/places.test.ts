import { CASTING_HALL, FINAL_FLOOR, generateFloor } from "@couch-crawl/sim";
import { describe, expect, it } from "vitest";
import { fires } from "../src/decor";
import { BREATH, breathAt, living } from "../src/living";
import { placeLook } from "../src/places";

const PLACES = [1, 4, 7, FINAL_FLOOR].map(placeLook);

/** 0 to 255, as the eye weighs the colours. */
const brightness = (color: number): number =>
  0.2126 * (color >> 16) + 0.7152 * ((color >> 8) & 255) + 0.0722 * (color & 255);

describe("the four places", () => {
  it("are told apart by how bright they are: two dark ones and two where the room is seen", () => {
    const dark = PLACES.map(({ light }) => brightness(light.ambient));
    expect(Math.max(dark[0]!, dark[3]!)).toBeLessThan(30);
    expect(Math.min(dark[1]!, dark[2]!)).toBeGreaterThan(75);
  });

  it("have a hue of their own in the dark: warm, green, blue and violet", () => {
    const [crypt, moss, ice, hall] = PLACES.map(({ light: { ambient } }) => ({
      r: ambient >> 16,
      g: (ambient >> 8) & 255,
      b: ambient & 255,
    }));
    expect(crypt!.r).toBeGreaterThan(crypt!.b);
    expect(moss!.g).toBeGreaterThan(Math.max(moss!.r, moss!.b));
    expect(ice!.b).toBeGreaterThan(Math.max(ice!.r, ice!.g));
    expect(hall!.b).toBeGreaterThan(hall!.r);
    expect(hall!.r).toBeGreaterThan(hall!.g);
  });

  it("each ring in their own way, the garden hardly at all", () => {
    const seconds = PLACES.map(({ echo }) => echo.seconds);
    expect(new Set(seconds).size).toBe(4);
    expect(Math.min(...seconds)).toBe(seconds[1]);
  });

  it("edge the warnings only on snow and grass", () => {
    expect(PLACES.map(({ warningEdge }) => !!warningEdge)).toEqual([false, true, true, false]);
  });

  it("light the hall of all four bosses in orange, bright, and never in the red of a warning", () => {
    const { light, lamp, page, warningEdge } = placeLook(CASTING_HALL);
    expect(page).toBe("casting");
    expect(warningEdge).toBe(true);
    expect(brightness(light.ambient)).toBeGreaterThan(75);
    for (const color of [light.ambient, light.hero, lamp!.color, lamp!.halo, ...lamp!.motes!]) {
      const [r, g, b] = [color >> 16, (color >> 8) & 255, color & 255];
      expect(r).toBeGreaterThan(g);
      expect(g).toBeGreaterThan(b);
      // Half as much green as red at least: orange. A warning has an eighth.
      expect(g / r).toBeGreaterThan(0.5);
    }
  });

  it("have dust at the fires of the Crypt, and only there", () => {
    const dust = (level: number): number => {
      const room = generateFloor(7, level);
      return living(room, fires(room), []).flyers.filter((f) => f.frame === "dust").length;
    };
    expect(dust(1)).toBeGreaterThan(50);
    expect([4, 7, FINAL_FLOOR].map(dust)).toEqual([0, 0, 0]);
  });
});

describe("breath", () => {
  it("comes as one cloud after the other, not from all heroes at once", () => {
    const seen = Array.from({ length: 100 }, (_, i) => breathAt(0, (i / 100) * BREATH.every));
    const clouds = seen.filter((gone) => gone !== undefined);
    expect(clouds.length / seen.length).toBeCloseTo(BREATH.seen / BREATH.every, 1);
    expect([...clouds].sort((a, b) => a - b)).toEqual(clouds);
    expect(new Set([0, 1, 2, 3].map((slot) => breathAt(slot, 0.5))).size).toBeGreaterThan(2);
  });
});
