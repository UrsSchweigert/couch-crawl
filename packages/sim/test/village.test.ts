/** The village round the yard: in nobody's way, and nobody gets lost in it. */
import { HeroClass } from "@couch-crawl/protocol";
import { describe, expect, it } from "vitest";
import {
  HERO_RADIUS,
  HeroWays,
  VILLAGERS,
  addHero,
  createWorld,
  generateFloor,
  isSolidAt,
  isVillager,
  standIn,
  step,
  type HeroInput,
  type Point,
} from "../src/index";
import { STAIR_RADIUS } from "../src/constants";

const yard = generateFloor(5, 0);
const { columns, rows, tile, solid, landmarks = [], stage, spawn } = yard;
const exit = yard.exit!;
const apart = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);

describe("the village on floor 0", () => {
  it("is the same for every run", () => {
    const other = generateFloor(4000000000, 0);
    expect(other.landmarks).toEqual(landmarks);
    expect(other.solid).toEqual(solid);
  });

  it("can be walked everywhere between the houses", () => {
    const map = new HeroWays().map(yard, spawn);
    const lost = solid.flatMap((wall, cell) => (!wall && map[cell] === -1 ? [cell] : []));
    expect(lost).toEqual([]);
  });

  it("has houses only at the far sides, so that nobody stands behind one", () => {
    const houses = landmarks.filter(({ kind }) => kind.startsWith("hut"));
    expect(new Set(houses.map(({ kind }) => kind)).size).toBeGreaterThanOrEqual(5);
    const open = solid.flatMap((wall, cell) => (wall ? [] : [cell]));
    for (const { cells } of houses) {
      const [column, row] = [
        Math.min(...cells) % columns,
        Math.floor(Math.min(...cells) / columns),
      ];
      const behind = open.filter(
        (cell) => cell % columns <= column && Math.floor(cell / columns) <= row,
      );
      expect(behind).toEqual([]);
    }
  });

  it("leaves the way from the start to the stairs open, as wide as the party", () => {
    const { x } = spawn;
    for (let y = exit.y + tile; y <= spawn.y + 2 * tile; y += 5) {
      for (let side = -50; side <= 50; side += 10) expect(isSolidAt(yard, x + side, y)).toBe(false);
    }
    for (const { x: mx, y: my, kind } of landmarks) {
      if (isVillager(kind))
        expect(apart({ x: mx, y: my }, exit)).toBeGreaterThan(STAIR_RADIUS + 45);
    }
  });

  it("has every villager once, each to be walked up to from in front", () => {
    const people = landmarks.filter(({ kind }) => isVillager(kind));
    expect(people.map(({ kind }) => kind).sort()).toEqual([...VILLAGERS].sort());
    const map = new HeroWays().map(yard, spawn);
    for (const { x, y } of people) {
      const near = [
        [0, 1],
        [1, 0],
      ].filter(([c, r]) => {
        const cell = (Math.floor(y / tile) + r!) * columns + Math.floor(x / tile) + c!;
        return map[cell] !== -1;
      });
      expect(near.length).toBeGreaterThan(0);
      for (const other of people) {
        if (other.x !== x) expect(apart(other, { x, y })).toBeGreaterThan(90);
      }
    }
  });

  it("has a stage that anybody can walk over, off the way to the stairs", () => {
    for (let dx = -40; dx <= 40; dx += 10) {
      for (let dy = -40; dy <= 40; dy += 10) {
        expect(isSolidAt(yard, stage!.x + dx, stage!.y + dy)).toBe(false);
      }
    }
    expect(stage!.x - spawn.x).toBeGreaterThan(40 + 2 * tile);
    expect(rows).toBeGreaterThan(0);
  });

  // A gap narrower than a hero, between somebody and a fence, would hold a bot that is led through.
  it("lets no bot get stuck behind its people", { timeout: 60_000 }, () => {
    const starts: Point[] = [];
    for (const { x, y } of landmarks.filter(({ kind }) => isVillager(kind))) {
      for (let dx = -2; dx <= 2; dx++) {
        for (let dy = -2; dy <= 2; dy++) {
          const at = { x: x + dx * tile, y: y + dy * tile };
          if (!isSolidAt(yard, at.x, at.y)) starts.push(at);
        }
      }
    }
    const stuck: Point[] = [];
    for (let first = 0; first < starts.length; first += 9) {
      const world = createWorld(3, yard);
      addHero(world, 0, HeroClass.Warrior);
      Object.assign(world.heroes[0]!, { x: exit.x, y: exit.y + 25 });
      const batch = starts.slice(first, first + 9).map((start) => {
        const hero = world.heroes[addHero(world, undefined, HeroClass.Cleric)]!;
        Object.assign(hero, { ...start, away: true, bot: true });
        return { hero, start };
      });
      const ways = new HeroWays();
      for (let t = 0; t < 60 * 15; t++) {
        step(world, new Map(batch.map(({ hero }) => [hero.slot, standIn(world, hero, ways)])));
        for (const { hero } of batch) hero.away = hero.bot = true;
      }
      for (const { hero, start } of batch) {
        if (apart(hero, world.heroes[0]!) > 150) stuck.push(start);
      }
    }
    expect(starts.length).toBeGreaterThan(50);
    expect(stuck).toEqual([]);
  });

  it("does not catch the bots, wherever they start", () => {
    const corners = [
      [7, 7],
      [34, 7],
      [7, 33],
      [35, 33],
      [6, 20],
      [12, 19],
      [23, 6],
    ];
    const world = createWorld(3, yard);
    addHero(world, 0, HeroClass.Warrior);
    Object.assign(world.heroes[0]!, { x: exit.x, y: exit.y + 25 });
    for (const [c, r] of corners) {
      const hero = world.heroes[addHero(world, undefined, HeroClass.Cleric)]!;
      Object.assign(hero, { x: (c! + 0.5) * tile, y: (r! + 0.5) * tile, away: true, bot: true });
      expect(isSolidAt(yard, hero.x, hero.y)).toBe(false);
    }
    const ways = new HeroWays();
    for (let t = 0; t < 60 * 12; t++) {
      const inputs = new Map<number, HeroInput>();
      for (const hero of world.heroes) {
        if (hero?.bot) inputs.set(hero.slot, standIn(world, hero, ways));
      }
      step(world, inputs);
    }
    for (const hero of world.heroes) {
      if (hero) expect(apart(hero, world.heroes[0]!)).toBeLessThan(70 + HERO_RADIUS);
    }
  });
});
