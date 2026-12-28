import { describe, expect, it } from "vitest";
import { Button, HeroClass } from "@couch-crawl/protocol";
import { STAIR_RADIUS, addHero, createWorld, generateFloor, step } from "@couch-crawl/sim";
import { notUp } from "../src/notUp";

const use = { stickX: 1, stickY: 0, buttons: Button.Use | Button.Attack };

describe("the stairs to the surface on a phone", () => {
  /** Whether a use beside the stairs up takes them. */
  const goesUp = (off: boolean): boolean => {
    const world = createWorld(7, generateFloor(7, 1));
    addHero(world, 0, HeroClass.Warrior);
    const hero = world.heroes[0]!;
    Object.assign(hero, world.room.up);
    const input = { ...use, stickX: 0 };
    // A button counts once it has been up.
    step(world, new Map([[0, { ...input, buttons: 0 }]]));
    step(world, new Map([[0, off ? notUp(input, world.room, hero) : input]]));
    return world.travel === -1;
  };

  it("are not taken by a use beside them", () => {
    expect(goesUp(false)).toBe(true);
    expect(goesUp(true)).toBe(false);
  });

  it("leave all else a hero does as it is", () => {
    const room = generateFloor(7, 1);
    const { x, y } = room.up!;
    expect(notUp(use, room, { x, y })).toEqual({ ...use, buttons: Button.Attack });
    expect(notUp(use, room, { x: x + STAIR_RADIUS + 1, y })).toBe(use);
  });
});
