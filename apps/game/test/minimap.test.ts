import {
  EXPLORE_CELL,
  EnemyState,
  exploreCell,
  exploreColumns,
  generateFloor,
  wayUp,
} from "@couch-crawl/sim";
import { describe, expect, it } from "vitest";
import { fightHidesMap, openCells, secretMarks, stairsSeen } from "../src/minimap";

describe("minimap ground", () => {
  it("draws every open cell of the floor in exactly one square", () => {
    const room = generateFloor(3);
    const squares = exploreColumns(room) * Math.ceil(room.height / EXPLORE_CELL);
    let drawn = 0;
    for (let square = 0; square < squares; square++) {
      for (const at of openCells(room, square)) {
        expect(exploreCell(room, at.x, at.y)).toBe(square);
        drawn++;
      }
    }
    expect(drawn).toBe(room.walls.filter((wall) => !wall).length);
  });
});

describe("the stairs on the map", () => {
  const room = generateFloor(3);
  const square = ({ x, y }: { x: number; y: number }): number => exploreCell(room, x, y);

  it("show once somebody has been there, and those down also when they are given away", () => {
    expect(stairsSeen(room, new Set(), false)).toEqual([]);
    expect(stairsSeen(room, new Set(), true).map(({ way }) => way)).toEqual([1]);
    const seen = new Set([square(room.exit!), square(wayUp(room)!)]);
    expect(stairsSeen(room, seen, false).map(({ way }) => way)).toEqual([1, -1]);
  });
});

describe("the secret on the map", () => {
  it("has a tick at its chamber once it is found, and only on its own floor", () => {
    const room = generateFloor(3, 2);
    const { x, y } = room.secret!.chamber;
    expect(secretMarks(room, 0b101)).toEqual([]);
    expect(secretMarks(room, 0b010)).toMatchObject([{ x, y, done: true }]);
    expect(secretMarks(generateFloor(3, 0), 0b111)).toEqual([]);
  });
});

describe("the map during a boss fight", () => {
  const arena = { x: 500, y: 500, half: 290, bosses: [10] };
  const [inside, outside] = [
    { x: 600, y: 400 },
    { x: 900, y: 400 },
  ];
  const boss = (state: number) => [
    { type: 1, state: EnemyState.Walk },
    { type: 10, state },
  ];

  it("is hidden while a boss is awake and the own hero is in its arena", () => {
    expect(fightHidesMap(boss(EnemyState.Walk), arena, inside)).toBe(true);
    expect(fightHidesMap(boss(EnemyState.Dazed), arena, inside)).toBe(true);
  });

  it("is there before and after the fight, outside of it, and on floors without a boss", () => {
    expect(fightHidesMap(boss(EnemyState.Asleep), arena, inside)).toBe(false);
    expect(fightHidesMap(boss(EnemyState.Dying), arena, inside)).toBe(false);
    expect(fightHidesMap(boss(EnemyState.Walk).slice(0, 1), arena, inside)).toBe(false);
    expect(fightHidesMap(boss(EnemyState.Walk), arena, outside)).toBe(false);
    expect(fightHidesMap(boss(EnemyState.Walk), undefined, inside)).toBe(false);
    expect(fightHidesMap(boss(EnemyState.Walk), arena, undefined)).toBe(false);
  });
});
