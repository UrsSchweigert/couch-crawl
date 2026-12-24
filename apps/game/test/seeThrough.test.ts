import { describe, expect, it } from "vitest";
import { landmarkSize } from "../src/landmarks";
import { DOOR_HALF, WALL_HALF, hidesHero } from "../src/seeThrough";

const hero = { x: 500, y: 500 };
/** A place given in screen pixels from the hero's feet: across, and down. */
const at = (across: number, down: number): { x: number; y: number } => ({
  x: hero.x + (down + across / 2) / 2,
  y: hero.y + (down - across / 2) / 2,
});

describe("see-through walls", () => {
  it("are those in front of the hero's figure", () => {
    expect(hidesHero(at(0, 44), WALL_HALF, hero)).toBe(true);
    expect(hidesHero(at(40, 60), WALL_HALF, hero)).toBe(true);
    expect(hidesHero(at(-40, 60), WALL_HALF, hero)).toBe(true);
  });

  it("are not those behind, level with or beside the hero", () => {
    expect(hidesHero(at(0, -44), WALL_HALF, hero)).toBe(false);
    expect(hidesHero(at(0, 4), WALL_HALF, hero)).toBe(false);
    expect(hidesHero(at(44, 4), WALL_HALF, hero)).toBe(false);
    expect(hidesHero(at(80, 60), WALL_HALF, hero)).toBe(false);
    expect(hidesHero(at(-80, 60), WALL_HALF, hero)).toBe(false);
  });

  it("are not those too far down the screen to reach the hero", () => {
    expect(hidesHero(at(0, 110), WALL_HALF, hero)).toBe(false);
  });

  it("allow for the wider leaf of a door", () => {
    expect(hidesHero(at(60, 50), WALL_HALF, hero)).toBe(false);
    expect(hidesHero(at(60, 50), DOOR_HALF, hero)).toBe(true);
  });

  it("reach further up the screen if they are tall, as a tree is", () => {
    const { half, tall } = landmarkSize("gardenTree")!;
    expect(hidesHero(at(0, 150), half, hero)).toBe(false);
    expect(hidesHero(at(0, 150), half, hero, tall)).toBe(true);
  });
});
