import { describe, expect, it } from "vitest";
import { AIM_ASSIST_RANGE, addHero, assistAim, createWorld, step } from "../src/index";

const facingRight = { x: 0, y: 0, facingX: 1, facingY: 0 };

describe("aim assist", () => {
  it("aims at the nearest target ahead", () => {
    const aim = assistAim(facingRight, [
      { id: 1, x: 200, y: 0, radius: 12, health: 36 },
      { id: 2, x: 60, y: 60, radius: 12, health: 36 },
    ]);
    expect(aim.x).toBeCloseTo(Math.SQRT1_2, 5);
    expect(aim.y).toBeCloseTo(Math.SQRT1_2, 5);
  });

  it("ignores targets behind, to the side, out of range or on the spot", () => {
    const aim = assistAim(facingRight, [
      { id: 1, x: -30, y: 0, radius: 12, health: 36 },
      { id: 2, x: 10, y: 40, radius: 12, health: 36 },
      { id: 3, x: AIM_ASSIST_RANGE + 1, y: 0, radius: 12, health: 36 },
      { id: 4, x: 0, y: 0, radius: 12, health: 36 },
    ]);
    expect(aim).toEqual({ x: 1, y: 0 });
  });

  it("is applied by step, and a mouse aim overrides it", () => {
    const world = createWorld(1);
    const slot = addHero(world);
    const hero = world.heroes[slot]!;
    world.enemies.push({ id: 1, x: hero.x + 30, y: hero.y + 100, radius: 12, health: 36 });
    step(world, new Map([[slot, { stickX: 0, stickY: 0, buttons: 0 }]]));
    expect(hero.aimY).toBeGreaterThan(0.9);
    expect(hero.aimX).toBeGreaterThan(0.2);
    step(world, new Map([[slot, { stickX: 0, stickY: 0, buttons: 0, aimX: -5, aimY: 0 }]]));
    expect([hero.aimX, hero.aimY]).toEqual([-1, 0]);
  });

  it("leaves movement alone and falls back to facing when the mouse aim or input is gone", () => {
    const world = createWorld(1);
    const slot = addHero(world);
    const hero = world.heroes[slot]!;
    const { x, y } = hero;
    step(world, new Map([[slot, { stickX: 0, stickY: 0, buttons: 0, aimX: 1, aimY: 0 }]]));
    expect([hero.x, hero.y, hero.facingX, hero.facingY]).toEqual([x, y, 0, 1]);
    expect(hero.aimX).toBe(1);
    step(world, new Map());
    expect([hero.aimX, hero.aimY]).toEqual([0, 1]);
  });
});
