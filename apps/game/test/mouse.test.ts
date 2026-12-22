import { Button } from "@couch-crawl/protocol";
import {
  ARENA,
  EARLY_PRESS_TICKS,
  moveHero,
  parseRoom,
  type HeroInput,
  type Movable,
} from "@couch-crawl/sim";
import { describe, expect, it } from "vitest";
import { CAST_TICKS, MouseControl, POINTER_FRESH_TICKS } from "../src/mouse";

const still: HeroInput = { stickX: 0, stickY: 0, buttons: 0 };

function hero(x: number, y: number): Movable {
  return {
    x,
    y,
    facingX: 0,
    facingY: 1,
    dodgeTicks: 0,
    dodgeCooldown: 0,
    dodgeHeld: false,
    invulnTicks: 0,
  };
}

describe("click to walk", () => {
  it("walks to the click and stops there", () => {
    const mouse = new MouseControl();
    const me = hero(100, 100);
    mouse.leftPress({ x: 300, y: 200 }, []);
    mouse.leftRelease();
    for (let t = 0; t < 200; t++) moveHero(me, mouse.input(still, me, [], ARENA), ARENA);
    expect(Math.hypot(me.x - 300, me.y - 200)).toBeLessThanOrEqual(5);
    expect(mouse.input(still, me, [], ARENA)).toEqual(still);
  });

  it("finds the way around a wall", () => {
    const room = parseRoom(["##########", "#.H.#....#", "#...#....#", "#........#", "##########"]);
    const mouse = new MouseControl();
    const me = hero(100, 60);
    mouse.leftPress({ x: 300, y: 60 }, []);
    mouse.leftRelease();
    for (let t = 0; t < 200; t++) moveHero(me, mouse.input(still, me, [], room), room);
    expect(Math.hypot(me.x - 300, me.y - 60)).toBeLessThanOrEqual(5);
  });

  it("ends at the edge for a click outside the room or on a wall", () => {
    const room = parseRoom(["##########", "#.H......#", "#....#...#", "#........#", "##########"]);
    for (const click of [
      { x: -100, y: 60 },
      { x: 220, y: 100 },
    ]) {
      const mouse = new MouseControl();
      const me = hero(100, 100);
      mouse.leftPress(click, []);
      mouse.leftRelease();
      for (let t = 0; t < 300; t++) moveHero(me, mouse.input(still, me, [], room), room);
      expect(mouse.destination).toBeUndefined();
      expect(me.x).toBeLessThan(200);
    }
  });

  it("is forgotten when the hero is put somewhere else", () => {
    const mouse = new MouseControl();
    mouse.leftPress({ x: 300, y: 100 }, []);
    mouse.leftRelease();
    mouse.input(still, { x: 100, y: 100 }, [], ARENA);
    expect(mouse.input(still, { x: 600, y: 400 }, [], ARENA)).toEqual(still);
  });

  it("is given up as soon as a movement key is held", () => {
    const mouse = new MouseControl();
    mouse.leftPress({ x: 300, y: 100 }, []);
    mouse.leftRelease();
    const keys = { stickX: 0, stickY: 1, buttons: 0 };
    expect(mouse.input(keys, { x: 100, y: 100 }, [], ARENA)).toEqual(keys);
    expect(mouse.destination).toBeUndefined();
  });
});

describe("clicking an enemy", () => {
  const enemy = { id: 4, x: 300, y: 100, radius: 12 };

  it("walks up to it, then attacks it until it is gone", () => {
    const mouse = new MouseControl();
    mouse.leftPress({ x: 305, y: 104 }, [enemy]);
    mouse.leftRelease();
    const far = mouse.input(still, { x: 180, y: 100 }, [enemy], ARENA);
    expect([far.stickX, far.buttons]).toEqual([1, 0]);
    const near = mouse.input(still, { x: 260, y: 100 }, [enemy], ARENA);
    expect([near.stickX, near.buttons]).toEqual([0, Button.Attack]);
    expect([near.aimX, near.aimY]).toEqual([40, 0]);
    expect(mouse.input(still, { x: 260, y: 100 }, [], ARENA)).toEqual(still);
  });
});

describe("skills with the mouse", () => {
  const me = { x: 100, y: 100 };

  it("uses the last skill of the keys at the pointer on a right click", () => {
    const mouse = new MouseControl();
    mouse.input({ ...still, buttons: Button.Skill2 }, me, [], ARENA);
    mouse.rightPress({ x: 100, y: 200 });
    for (let t = 0; t < EARLY_PRESS_TICKS; t++) {
      const input = mouse.input(still, me, [], ARENA);
      const buttons = t < CAST_TICKS ? Button.Skill2 : 0;
      expect([input.buttons, input.aimX, input.aimY]).toEqual([buttons, 0, 100]);
    }
    expect(mouse.input(still, me, [], ARENA).aimX).toBeUndefined();
  });

  it("shouts a Taunt on a right click without turning a swing away", () => {
    const mouse = new MouseControl();
    const enemy = { id: 1, x: 140, y: 100, radius: 12 };
    mouse.input({ ...still, buttons: Button.Skill3 }, me, [enemy], ARENA);
    mouse.leftPress(enemy, [enemy]);
    mouse.rightPress({ x: 100, y: 200 });
    const input = mouse.input(still, me, [enemy], ARENA);
    expect(input.buttons).toBe(Button.Attack | Button.Skill3);
    expect([input.aimX, input.aimY]).toEqual([40, 0]);
  });

  it("aims a skill key at the pointer only while the mouse is in use", () => {
    const mouse = new MouseControl();
    const keys = { ...still, buttons: Button.Skill1 };
    expect(mouse.input(keys, me, [], ARENA).aimX).toBeUndefined();
    mouse.move({ x: 200, y: 100 });
    expect(mouse.input(keys, me, [], ARENA).aimX).toBe(100);
    for (let t = 0; t < POINTER_FRESH_TICKS; t++) mouse.input(still, me, [], ARENA);
    expect(mouse.input(keys, me, [], ARENA).aimX).toBeUndefined();
  });
});
