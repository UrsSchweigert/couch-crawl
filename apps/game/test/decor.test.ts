import { DOOR_REACH, HERO_RADIUS, generateFloor, isSolidAt } from "@couch-crawl/sim";
import { describe, expect, it } from "vitest";
import atlas from "../public/assets/atlas/atlas.json";
import crypt from "../public/assets/atlas/crypt.json";
import { decorations, fires, floorFrame, floorShade, wallFrame } from "../src/decor";
import { placeLook } from "../src/places";
import { isDrawn } from "../src/wallShape";

const SEEDS = [1, 2, 3, 7, 42, 4000000000];

describe("decoration", () => {
  it("is the same for everybody on a floor, and differs between floors", () => {
    const one = decorations(generateFloor(7), fires(generateFloor(7)));
    expect(decorations(generateFloor(7), fires(generateFloor(7)))).toEqual(one);
    expect(decorations(generateFloor(8), fires(generateFloor(8)))).not.toEqual(one);
  });

  it("leaves the things of a secret in sight", { timeout: 60_000 }, () => {
    const kinds = new Set<string>();
    for (let seed = 1; seed <= 18; seed++) {
      const room = generateFloor(seed, 1 + (seed % 9));
      const { kind, spots, chest, cells = [] } = room.secret!;
      kinds.add(kind);
      const lights = fires(room);
      const things = [
        ...lights.filter((l) => l.kind === "brazier"),
        ...decorations(room, lights).filter((d) => d.cell === undefined),
      ];
      for (const at of chest ? [...spots, chest] : spots) {
        for (const thing of things) {
          expect(Math.hypot(thing.x - at.x, thing.y - at.y)).toBeGreaterThanOrEqual(44);
        }
      }
      for (const { cell } of decorations(room, lights)) {
        expect(cell !== undefined && cells.includes(cell)).toBe(false);
      }
    }
    expect(kinds.size).toBe(4);
  });

  it("only uses pictures that are in the atlas", () => {
    const names = new Set<string>();
    for (const seed of SEEDS) {
      const room = generateFloor(seed);
      const doorCells = new Set(room.doors.flatMap((d) => d.cells));
      const lights = fires(room);
      for (const light of lights) names.add(light.kind + (light.axis ?? ""));
      for (const thing of decorations(room, lights)) names.add(thing.frame);
      for (let r = 0; r < room.rows; r++) {
        for (let c = 0; c < room.columns; c++) {
          names.add(floorFrame(c, r));
          if (isDrawn(room, c, r)) names.add(wallFrame(room, c, r, doorCells));
        }
      }
    }
    expect([...names].filter((name) => !(name in { ...atlas.frames, ...crypt.frames }))).toEqual(
      [],
    );
  });

  it("of a place and of the last hall is in the atlas or on the page of its own", async () => {
    for (const level of [4, 6, 7, 9, 10]) {
      const look = placeLook(level);
      const { frames } = (await import(`../public/assets/atlas/${look.page}.json`)) as {
        frames: Record<string, unknown>;
      };
      const room = generateFloor(7, level);
      const names = decorations(room, fires(room)).map((d) => d.frame);
      // The hall has walls and light only.
      if (level < 10) for (const { frame } of look.standing) expect(names).toContain(frame);
      names.push(look.lamp!.frame, look.trap.armed, look.trap.up);
      const known = { ...atlas.frames, ...frames };
      expect([...new Set(names)].filter((name) => !(name in known))).toEqual([]);
    }
  });

  it("stands where no hero can walk through it, and never in a doorway", () => {
    for (const seed of SEEDS) {
      const room = generateFloor(seed);
      const standing = decorations(room, fires(room)).filter((d) => !d.flat);
      expect(standing.length).toBeGreaterThan(10);
      for (const { x, y, cell } of standing) {
        if (cell !== undefined) {
          expect(room.walls[cell]).toBe(true);
          continue;
        }
        // Closer to a wall than a hero's middle can get.
        const near = [-1, 1].some(
          (side) =>
            isSolidAt(room, x + side * HERO_RADIUS, y) ||
            isSolidAt(room, x, y + side * HERO_RADIUS),
        );
        expect(near).toBe(true);
        const doorway = Math.min(...room.doors.map((d) => Math.hypot(d.x - x, d.y - y)));
        expect(doorway).toBeGreaterThan(DOOR_REACH / 2);
      }
    }
  });

  it("lights every floor, with torches on walls and fires apart from each other", () => {
    for (const seed of SEEDS) {
      const room = generateFloor(seed);
      const lights = fires(room);
      expect(lights.some((l) => l.kind === "brazier")).toBe(true);
      expect(lights.some((l) => l.kind === "torch")).toBe(true);
      const gaps = lights.flatMap((a, i) =>
        lights.slice(i + 1).map((b) => Math.hypot(a.x - b.x, a.y - b.y)),
      );
      expect(Math.min(...gaps)).toBeGreaterThanOrEqual(room.tile * 7.5);
    }
  });

  it("changes the floor's brightness gently from tile to tile", () => {
    const room = generateFloor(5);
    for (let r = 0; r < 20; r++) {
      for (let c = 0; c < 20; c++) {
        const here = floorShade(room, c, r);
        expect(here).toBeGreaterThanOrEqual(0.72);
        expect(here).toBeLessThanOrEqual(1);
        expect(Math.abs(here - floorShade(room, c + 1, r))).toBeLessThan(0.16);
      }
    }
  });

  it("puts landmarks in place of some pillars, one or two in a chamber", () => {
    for (const [level, frame, most] of [
      [2, "statue", 1],
      [5, "gardenTree", 1],
      [8, "iceStack", 2],
    ] as const) {
      let [seen, plain] = [0, 0];
      for (const seed of SEEDS) {
        const room = generateFloor(seed, level);
        const doorCells = new Set(room.doors.flatMap((d) => d.cells));
        const chambers = new Map<string, number>();
        for (let r = 0; r < room.rows; r++) {
          for (let c = 0; c < room.columns; c++) {
            if (!isDrawn(room, c, r)) continue;
            const name = wallFrame(room, c, r, doorCells);
            if (name === "pillar") plain++;
            if (name !== frame) continue;
            const key = `${Math.floor(c / 16)}:${Math.floor(r / 16)}`;
            chambers.set(key, (chambers.get(key) ?? 0) + 1);
          }
        }
        seen += chambers.size;
        expect(Math.max(0, ...chambers.values())).toBeLessThanOrEqual(most);
      }
      expect(seen).toBeGreaterThan(10);
      expect(plain).toBeGreaterThan(seen);
    }
  });

  it("spreads rugs and pools away from stairs, finds and each other", () => {
    for (const level of [2, 5]) {
      const frame = placeLook(level).spread!.frame;
      for (const seed of SEEDS) {
        const room = generateFloor(seed, level);
        const all = decorations(room, fires(room)).filter((d) => d.frame === frame);
        expect(all.length).toBeGreaterThan(3);
        for (const at of all) {
          for (const other of [room.exit!, room.up!, ...room.containers, ...room.traps]) {
            expect(Math.hypot(at.x - other.x, at.y - other.y)).toBeGreaterThan(2.9 * room.tile);
          }
          for (const dx of [-30, 0, 30]) expect(isSolidAt(room, at.x + dx, at.y)).toBe(false);
        }
      }
    }
  });

  it("hangs a row of lamps on the walls of the last hall, and lays nothing on its floor", () => {
    const room = generateFloor(7, 10);
    const things = decorations(room, fires(room));
    expect(things.filter((d) => /^wallLamps[xy]$/.test(d.frame)).length).toBeGreaterThan(12);
    expect(things.filter((d) => d.flat)).toEqual([]);
  });
});
