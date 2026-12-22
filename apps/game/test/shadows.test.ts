import { describe, expect, it } from "vitest";
import {
  type Flame,
  type Ground,
  MOST_CASTS,
  type Slot,
  clearWay,
  dimCast,
  fireCast,
  lay,
  lengthWithin,
  moveSlots,
  newSlots,
  shinesOn,
  sunCast,
} from "../src/shadows";

const TILE = 20;
/** An open floor of 20 by 20 cells with walls on these cells. */
function ground(...walls: [number, number][]): Ground {
  const solid = new Array<boolean>(400).fill(false);
  for (const [column, row] of walls) solid[row * 20 + column] = true;
  return { columns: 20, rows: 20, tile: TILE, solid };
}
const wallAtColumn = (column: number): Ground =>
  ground(...Array.from({ length: 20 }, (_, row): [number, number] => [column, row]));
const fire: Flame = { x: 200, y: 200, reach: 110 };
const HEIGHT = 40;

describe("the shadow a fire throws", () => {
  it("falls away from it", () => {
    // Down the screen from the fire is towards the viewer, along both axes.
    const down = fireCast({ x: 230, y: 230 }, fire);
    expect(down.x).toBeCloseTo(0);
    expect(down.y).toBeCloseTo(1);
    const right = fireCast({ x: 230, y: 170 }, fire);
    expect(right.x).toBeCloseTo(1);
    expect(right.y).toBeCloseTo(0);
  });

  it("is longer and fainter further away, and gone at the end of its reach", () => {
    const casts = [20, 50, 80, 109].map((d) => fireCast({ x: 200 + d, y: 200 }, fire));
    for (let i = 1; i < casts.length; i++) {
      expect(casts[i]!.length).toBeGreaterThan(casts[i - 1]!.length);
      expect(casts[i]!.alpha).toBeLessThan(casts[i - 1]!.alpha);
    }
    expect(casts.at(-1)!.alpha).toBeLessThan(0.02);
    expect(fireCast({ x: 400, y: 200 }, fire).alpha).toBe(0);
  });

  it("is nothing on top of the fire", () => {
    expect(fireCast(fire, fire).alpha).toBe(0);
  });
});

describe("without a fire", () => {
  it("a short soft one gives way as a fire gets brighter", () => {
    const alone = dimCast(0);
    expect(alone.alpha).toBeGreaterThan(0);
    expect(dimCast(0.1).alpha).toBeLessThan(alone.alpha);
    expect(dimCast(0.5).alpha).toBe(0);
    expect(sunCast().length).toBeGreaterThan(2 * alone.length);
  });
});

describe("walls", () => {
  it("stop the way, and beyond them a fire does not shine", () => {
    const walled = wallAtColumn(12);
    const clear = clearWay(walled, { x: 200, y: 200 }, { x: 1, y: 0 }, 100);
    expect(clear).toBeGreaterThan(36);
    expect(clear).toBeLessThanOrEqual(40);
    expect(clearWay(walled, { x: 200, y: 200 }, { x: -1, y: 0 }, 100)).toBe(100);
    expect(shinesOn(walled, fire, { x: 290, y: 200 })).toBe(false);
    expect(shinesOn(ground(), fire, { x: 290, y: 200 })).toBe(true);
  });

  it("do not keep a torch on its own wall from shining", () => {
    expect(shinesOn(wallAtColumn(12), { x: 241, y: 200 }, { x: 180, y: 200 })).toBe(true);
  });

  it("shorten a shadow that would come out behind them", () => {
    const cast = fireCast({ x: 230, y: 200 }, fire);
    const feet = { x: 230, y: 200 };
    expect(lengthWithin(ground(), feet, cast, 60)).toBe(cast.length);
    const short = lengthWithin(wallAtColumn(12), feet, cast, 60);
    expect(short).toBeLessThan(cast.length);
    expect(feet.x + short * 60).toBeLessThanOrEqual(12.5 * TILE);
  });
});

describe("laying the picture down", () => {
  it("puts the head where the shadow falls, foreshortened down the screen", () => {
    const { right, up } = lay({ x: 0, y: 1, length: 1, alpha: 1 }, false);
    expect(right).toEqual({ x: 1, y: -0 });
    expect(up.x).toBe(0);
    expect(up.y).toBeGreaterThan(0.5);
  });

  it("keeps left and right when it falls away from the viewer", () => {
    const { right, up } = lay({ x: 0, y: -1, length: 1, alpha: 1 }, true);
    expect(right.x).toBe(1);
    expect(up.y).toBeLessThan(0);
  });

  it("never collapses to a line, whatever the direction", () => {
    for (let i = 0; i < 32; i++) {
      const angle = (i / 32) * Math.PI * 2;
      const cast = { x: Math.cos(angle), y: Math.sin(angle), length: 1, alpha: 1 };
      const { right, up } = lay(cast, cast.y < 0);
      expect(Math.abs(right.x * up.y - right.y * up.x)).toBeGreaterThan(0.4);
    }
  });
});

describe("a figure's shadows over time", () => {
  const FRAME = 1000 / 60;
  const step = (
    slots: Slot[],
    feet: { x: number; y: number },
    flames: Flame[] | undefined,
    atOnce = false,
    floor = ground(),
  ): void => moveSlots(slots, feet, HEIGHT, floor, flames, FRAME, atOnce);
  const alphas = (slots: Slot[]): number[] => slots.map((slot) => slot.cast.alpha);

  it("are at most two, those of the brightest fires", () => {
    const fires = [90, 30, 60].map((d) => ({ x: 200 - d, y: 200, reach: 110 }));
    const slots = newSlots();
    step(slots, { x: 200, y: 200 }, fires, true);
    expect(slots).toHaveLength(MOST_CASTS);
    expect(slots.map((slot) => slot.source).sort()).toEqual([1, 2]);
  });

  it("are two between two fires, however far off both are", () => {
    const fires = [-100, 100].map((d) => ({ x: 200 + d, y: 200, reach: 110 }));
    const slots = newSlots();
    step(slots, { x: 200, y: 200 }, fires, true);
    expect(slots.map((slot) => slot.source).sort()).toEqual([0, 1]);
  });

  it("are one under the sun, and one short one in the dark", () => {
    for (const flames of [undefined, []]) {
      const slots = newSlots();
      step(slots, { x: 200, y: 200 }, flames, true);
      expect(alphas(slots).filter((alpha) => alpha > 0)).toHaveLength(1);
    }
  });

  it("never jump while a figure walks past fires and round corners", () => {
    const fires = [
      { x: 120, y: 150, reach: 110 },
      { x: 200, y: 260, reach: 110 },
      { x: 280, y: 150, reach: 110 },
      { x: 330, y: 240, reach: 75 },
    ];
    const floor = ground([9, 9], [9, 10], [14, 9]);
    const slots = newSlots();
    step(slots, { x: 60, y: 205 }, fires, true, floor);
    const heads = (): { x: number; y: number; alpha: number }[] =>
      slots.map(({ cast, turned }) => ({ ...lay(cast, turned).right, alpha: cast.alpha }));
    let before = heads();
    for (let x = 60; x < 360; x += 1.5) {
      step(slots, { x, y: 225 }, fires, false, floor);
      const now = heads();
      now.forEach((head, i) => {
        const was = before[i]!;
        // From nothing to the darkest there is takes at least a tenth of a second.
        expect(Math.abs(head.alpha - was.alpha)).toBeLessThan(0.15);
        const moved = Math.hypot(head.x - was.x, head.y - was.y);
        // Turned over or thrown by another fire: only while it cannot be seen.
        if (moved > 0.4) expect(Math.min(head.alpha, was.alpha)).toBeLessThan(0.02);
      });
      before = now;
    }
  });

  it("fade when a door shuts off the fire", () => {
    const slots = newSlots();
    const feet = { x: 270, y: 200 };
    step(slots, feet, [fire], true);
    const lit = slots.find((slot) => slot.source === 0)!;
    const alpha = lit.cast.alpha;
    const shut = wallAtColumn(12);
    step(slots, feet, [fire], false, shut);
    expect(lit.cast.alpha).toBeLessThan(alpha);
    expect(lit.cast.alpha).toBeGreaterThan(alpha / 2);
    for (let i = 0; i < 120; i++) step(slots, feet, [fire], false, shut);
    expect(slots.some((slot) => slot.source === 0)).toBe(false);
  });
});
