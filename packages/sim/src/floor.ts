/**
 * A dungeon floor put together at random from square sections: chambers and narrow passages,
 * joined by doorways. The same seed gives the same floor, on the server and in every tab.
 */
import { CASTING_HALL, FINAL_FLOOR, FOUNDRY, isBossFloor, isHall, placeOf } from "./run";
import { Rng, shuffled } from "./rng";
import { placeSecret } from "./secretPlace";
import { placeShrines } from "./shrinePlace";
import { secretKind } from "./secrets";
import { VILLAGERS } from "./room";
import type {
  Bridge,
  Container,
  Door,
  Landmark,
  LandmarkKind,
  PackSpot,
  Point,
  Room,
  VillageThing,
  Villager,
} from "./room";

/** World units per cell: walls are one cell thick. */
export const FLOOR_CELL = 20;
/** Cells from one section wall to the next. */
export const SECTION = 16;
export const SECTIONS_ACROSS = 12;
export const SECTIONS_DOWN = 10;
/** Cells across a doorway and a passage. */
const OPENING = 4;
const OPENING_FROM = (SECTION - OPENING) / 2 + 1;
/** Loops, so that a wrong turn on so large a floor is not a long way back. */
const EXTRA_WAYS = 40;
const DOOR_WIDTH = 2;
const DOOR_FROM = 1;
const TRAP_CHANCE = 0.5;
const DOOR_CHANCE = 0.65;
/** The Foundry is more open: what wakes in one chamber comes through to the next. */
const FOUNDRY_DOOR_CHANCE = 0.3;
const MAX_PACKS = 36;
/** The wall line of a hollow corner, in cells from the chamber's north-west wall. */
const CORNER = 5;
/** So many of the packs off the way to the exit are led by an elite. */
export const ELITE_PACKS = 5;
/** On each floor of the Foundry, the two packs at the stairs among them. */
export const FOUNDRY_ELITES = 12;
export const BOSS_FLOOR_PACKS = 16;
export const BOSS_FLOOR_ELITES = 2;

const COLUMNS = SECTIONS_ACROSS * SECTION + 1;
const ROWS = SECTIONS_DOWN * SECTION + 1;

type Rect = readonly [column: number, row: number, columns: number, rows: number];
type Furniture = Exclude<LandmarkKind, VillageThing | Villager>;
type Placed = readonly [kind: Furniture, column: number, row: number];

/** What stands in a chamber, in cells inside its walls: inner walls and pillars, and landmarks. */
interface Furnishing {
  walls?: readonly Rect[];
  landmarks?: readonly Placed[];
  /** Pools and runnels, and the plates over these: the first of two cells that are left open. */
  slag?: readonly Rect[];
  bridges?: readonly (readonly [along: "x" | "y", column: number, row: number])[];
}

/** Cells of each landmark, across and down. */
const FOOTPRINT: Readonly<Record<Furniture, readonly [number, number]>> = {
  cask: [3, 2],
  stall: [3, 2],
  tableShrooms: [2, 2],
  bedx0: [2, 1],
  bedx1: [2, 1],
  bedy0: [1, 2],
  bedy1: [1, 2],
  castingBed: [3, 2],
};

// Single cells are drawn as pillars.
const pillars = (...at: readonly (readonly [number, number])[]): Rect[] =>
  at.map(([c, r]) => [c, r, 1, 1]);
const FOUR = pillars([4, 4], [12, 4], [4, 12], [12, 12]);

/**
 * By place. The seven cells across in the middle stay free: packs, stairs and winches are there.
 * So does what is up to five cells below it, where a party arrives (`spawnPoint` in world.ts). Nothing
 * stands one cell from anything else: ways are found cell by cell, and a hero is wider than one.
 */
const FURNISHINGS: ReadonlyArray<readonly Furnishing[]> = [
  // The Crypt, a cellar: casks in the corners, and nooks.
  [
    { walls: FOUR },
    {
      walls: [
        [3, 3, 4, 1],
        [3, 3, 1, 4],
        [10, 13, 4, 1],
        [13, 10, 1, 4],
      ],
    },
    {
      walls: pillars([4, 4], [12, 12]),
      landmarks: [
        ["cask", 13, 1],
        ["cask", 1, 14],
      ],
    },
    {
      walls: [
        [3, 3, 4, 1],
        [3, 3, 1, 4],
      ],
      landmarks: [
        ["cask", 13, 1],
        ["cask", 13, 3],
      ],
    },
  ],
  // The Mossworks, a garden: planted beds where others have inner walls.
  [
    { walls: FOUR },
    {
      landmarks: [
        ["bedx0", 3, 4],
        ["bedx1", 5, 4],
        ["bedx1", 10, 4],
        ["bedx0", 12, 4],
        ["bedx1", 3, 12],
        ["bedx0", 3, 13],
        ["bedx0", 12, 12],
        ["bedx1", 12, 13],
      ],
    },
    {
      landmarks: [
        ["bedy0", 4, 3],
        ["bedy1", 4, 5],
        ["bedy1", 4, 10],
        ["bedy1", 4, 12],
        ["bedy0", 12, 3],
        ["bedy0", 12, 5],
        ["bedy1", 12, 10],
        ["bedy0", 12, 12],
      ],
    },
    {
      walls: pillars([12, 4]),
      landmarks: [
        ["tableShrooms", 3, 3],
        ["tableShrooms", 12, 12],
        ["bedx0", 3, 12],
        ["bedx1", 3, 13],
      ],
    },
  ],
  // The Icehouse, a fairground: open, with rows of pillars.
  [
    {},
    { walls: FOUR },
    { walls: pillars([3, 4], [8, 4], [13, 4], [3, 12], [13, 12]) },
    { walls: pillars([4, 4], [4, 12], [12, 12]), landmarks: [["stall", 11, 3]] },
  ],
  // The Old Foundry: pools and runnels of slag, and the beds it was poured into. Every doorway is at
  // the middle of its wall, and the way from it stays free or has a plate.
  [
    // A lake in each of two opposite corners.
    {
      walls: pillars([12, 4], [4, 12]),
      slag: [
        [1, 1, 5, 3],
        [1, 4, 4, 1],
        [1, 5, 2, 1],
        [14, 11, 2, 1],
        [12, 12, 4, 1],
        [11, 13, 5, 3],
      ],
    },
    // A runnel down the left side, with three plates over it, a casting bed across from it, and a lake.
    {
      slag: [
        [1, 1, 4, 2],
        [4, 5, 1, 2],
        [4, 9, 1, 3],
        [1, 14, 4, 2],
        [13, 12, 3, 1],
        [11, 13, 5, 3],
      ],
      bridges: [
        ["x", 4, 3],
        ["x", 4, 7],
        ["x", 4, 12],
      ],
      landmarks: [["castingBed", 13, 3]],
    },
    // The same along the far wall.
    {
      slag: [
        [1, 1, 2, 4],
        [5, 4, 2, 1],
        [9, 4, 3, 1],
        [14, 1, 2, 4],
        [13, 12, 3, 1],
        [11, 13, 5, 3],
      ],
      bridges: [
        ["y", 3, 4],
        ["y", 7, 4],
        ["y", 12, 4],
      ],
      landmarks: [["castingBed", 1, 12]],
    },
    // A long one on each side of the door to the left.
    {
      walls: pillars([12, 12]),
      slag: [
        [1, 1, 3, 5],
        [4, 1, 1, 3],
        [1, 11, 3, 5],
        [4, 13, 1, 3],
        [13, 12, 3, 1],
        [14, 13, 2, 3],
      ],
      landmarks: [["castingBed", 13, 1]],
    },
    // Up to the pillars.
    {
      walls: FOUR,
      slag: [
        [11, 1, 5, 2],
        [12, 3, 4, 1],
        [13, 4, 3, 1],
        [14, 5, 2, 1],
        [1, 11, 2, 1],
        [1, 12, 3, 1],
        [1, 13, 4, 1],
        [1, 14, 5, 2],
      ],
    },
  ],
];
/** Of the Crypt's chambers, this share is smaller by this many cells on each side. */
const SMALL_CHANCE = 0.25;
const SMALLER = 2;
/** So many pairs of chambers are one long hall in the Icehouse, if there are as many. */
const HALLS = 10;
/** Draws for the shape of chambers, apart from those for the rest of the floor. */
const SHAPE_SALT = 0x5a9e;

interface Way {
  from: number;
  to: number;
}

const column = (section: number): number => section % SECTIONS_ACROSS;
const row = (section: number): number => Math.floor(section / SECTIONS_ACROSS);

function neighbours(section: number): number[] {
  const c = column(section);
  const r = row(section);
  const found: number[] = [];
  if (c > 0) found.push(section - 1);
  if (c < SECTIONS_ACROSS - 1) found.push(section + 1);
  if (r > 0) found.push(section - SECTIONS_ACROSS);
  if (r < SECTIONS_DOWN - 1) found.push(section + SECTIONS_ACROSS);
  return found;
}

/** A tree that reaches every section (depth first, so ways are long), and a few loops. */
function layWays(rng: Rng, start: number): { ways: Way[]; far: number[] } {
  const ways: Way[] = [];
  const depth = new Array<number>(SECTIONS_ACROSS * SECTIONS_DOWN).fill(-1);
  depth[start] = 0;
  const path = [start];
  while (path.length > 0) {
    const here = path.at(-1)!;
    const open = neighbours(here).filter((n) => depth[n] === -1);
    if (open.length === 0) {
      path.pop();
      continue;
    }
    const next = open[rng.int(0, open.length - 1)]!;
    depth[next] = depth[here]! + 1;
    ways.push({ from: here, to: next });
    path.push(next);
  }
  const walls: Way[] = [];
  depth.forEach((_, from) => {
    for (const to of neighbours(from)) {
      if (to < from) continue;
      const used = ways.some(
        (w) => (w.from === from && w.to === to) || (w.from === to && w.to === from),
      );
      if (!used) walls.push({ from, to });
    }
  });
  for (let i = 0; i < EXTRA_WAYS && walls.length > 0; i++) {
    ways.push(...walls.splice(rng.int(0, walls.length - 1), 1));
  }
  // How many doorways every section is from the start, the shortest way.
  const far = new Array<number>(depth.length).fill(-1);
  far[start] = 0;
  const queue = [start];
  for (const here of queue) {
    for (const { from, to } of ways) {
      const next = from === here ? to : to === here ? from : here;
      if (far[next] !== -1) continue;
      far[next] = far[here]! + 1;
      queue.push(next);
    }
  }
  return { ways, far };
}

/** The sections of the shortest way from the start to the goal. */
function wayBack(
  far: readonly number[],
  links: (section: number) => number[],
  goal: number,
): Set<number> {
  const found = new Set([goal]);
  let here = goal;
  while (far[here]! > 0) {
    here = links(here).find((next) => far[next] === far[here]! - 1)!;
    found.add(here);
  }
  return found;
}

const YARD = { columns: 37, rows: 35 };
/**
 * The village round the yard: what it is and its cells (column, row, across, down). The huts stand
 * on the two sides far from the viewer, where they hide nobody, and between them everything is
 * filled, so that nobody gets behind them. The near sides have huts outside the walls (the client's
 * surface.ts).
 */
const VILLAGE: ReadonlyArray<readonly [VillageThing, number, number, number, number]> = [
  ["green", 1, 1, 5, 5],
  // Along the far wall: the inn, the mayor's, the well, the washing and the ice cutter's.
  ["hutInn", 6, 2, 6, 4],
  ["fencex", 12, 5, 2, 1],
  ["hutLong", 14, 2, 6, 4],
  ["fencex", 20, 5, 2, 1],
  ["well", 22, 4, 2, 2],
  ["washing", 25, 3, 4, 1],
  ["fencex", 24, 5, 2, 1],
  ["fencex", 26, 5, 2, 1],
  ["fencex", 28, 5, 2, 1],
  ["hutRound", 30, 2, 4, 4],
  ["fencex", 34, 5, 2, 1],
  // Down the left side: the lamp maker's, the gardener's, a barn.
  ["fencey", 5, 6, 1, 2],
  ["hutLamps", 2, 8, 4, 6],
  ["fencey", 5, 14, 1, 2],
  ["hutGable", 1, 16, 5, 4],
  ["fencey", 5, 20, 1, 2],
  ["fencey", 5, 22, 1, 2],
  ["hutBacky", 2, 24, 4, 5],
  ["fencey", 5, 29, 1, 2],
  ["fencey", 5, 31, 1, 2],
  ["fencey", 5, 33, 1, 1],
  // In the yard.
  ["barrow", 11, 20, 2, 1],
  ["lampPost", 11, 12, 1, 1],
  ["lampPost", 28, 11, 1, 1],
  ["lampPost", 11, 28, 1, 1],
  ["lampPost", 29, 26, 1, 1],
];
/** Where its people stand. */
const VILLAGERS_AT: Readonly<Record<Villager, readonly [number, number]>> = {
  tallow: [13, 20],
  mayor: [14, 8],
  innkeeper: [9, 8],
  gardener: [8, 18],
  icecutter: [32, 8],
  child: [29, 16],
};

/** The surface: a village yard that is safe, with the stairs down into the dungeon. */
function generateSurface(seed: number): Room {
  const { columns, rows } = YARD;
  const rng = new Rng(seed);
  const solid = new Array<boolean>(columns * rows).fill(false);
  const landmarks: Landmark[] = [];
  const fill = (c: number, r: number, wide: number, high: number): number[] => {
    const filled: number[] = [];
    for (let y = r; y < r + high; y++) {
      for (let x = c; x < c + wide; x++) {
        const cell = y * columns + x;
        if (!solid[cell]) filled.push(cell);
        solid[cell] = true;
      }
    }
    return filled;
  };
  const stand = (kind: LandmarkKind, c: number, r: number, wide = 1, high = 1): void => {
    const [x, y] = [(c + wide / 2) * FLOOR_CELL, (r + high / 2) * FLOOR_CELL];
    landmarks.push({ kind, x, y, cells: fill(c, r, wide, high) });
  };
  fill(0, 0, columns, 1);
  fill(0, rows - 1, columns, 1);
  fill(0, 0, 1, rows);
  fill(columns - 1, 0, 1, rows);
  for (const [kind, ...cells] of VILLAGE) stand(kind, ...cells);
  for (const kind of VILLAGERS) stand(kind, ...VILLAGERS_AT[kind]);
  // What is left behind the huts and fences.
  stand("green", 1, 1, columns - 2, 5);
  stand("green", 1, 6, 5, rows - 7);
  // Two pillars of whatever stood here before, at the stairs.
  for (const c of [15, 21]) fill(c, 11, 1, 1);
  const at = (c: number, r: number): Point => ({
    x: (c + 0.5) * FLOOR_CELL,
    y: (r + 0.5) * FLOOR_CELL,
  });
  const containers: Container[] = [
    [7, 10],
    [7, 23],
    [34, 9],
    [8, 32],
    [34, 30],
    [34, 32],
  ].map(([c, r]) => ({ ...at(c!, r!), kind: rng.next() < 0.5 ? "barrel" : "crate" }));
  return {
    seed,
    level: 0,
    tile: FLOOR_CELL,
    width: columns * FLOOR_CELL,
    height: rows * FLOOR_CELL,
    columns,
    rows,
    solid,
    walls: solid.slice(),
    landmarks,
    doors: [],
    containers,
    traps: [],
    spawn: at(18, 25),
    exit: at(18, 11),
    stage: { x: 25 * FLOOR_CELL, y: 18 * FLOOR_CELL },
    packs: [],
  };
}

/** Cells across, and who is in it. */
const HALLS_BELOW: Readonly<Record<number, { across: number; bosses: readonly number[] }>> = {
  [FINAL_FLOOR]: { across: 38, bosses: [13] },
  // In the order in which they strike (conductor.ts).
  [CASTING_HALL]: { across: 48, bosses: [10, 11, 12, 13] },
};
/** From the wall of a hall to its arena. */
const BESIDE_ARENA = 90;

/** The hall of the last boss, or of all four: four walls, the stairs up, and nothing else. */
function generateHall(seed: number, level: number): Room {
  const { across, bosses } = HALLS_BELOW[level]!;
  const solid = Array.from({ length: across * across }, (_, i) => {
    const [c, r] = [i % across, Math.floor(i / across)];
    return c === 0 || r === 0 || c === across - 1 || r === across - 1;
  });
  const size = across * FLOOR_CELL;
  const up = { x: size / 2, y: size - 110 };
  return {
    seed,
    level,
    tile: FLOOR_CELL,
    width: size,
    height: size,
    columns: across,
    rows: across,
    solid,
    walls: solid.slice(),
    doors: [],
    containers: [],
    traps: [],
    spawn: up,
    up,
    exit: undefined,
    packs: [],
    // Smaller than the hall, so that nobody wakes while the party still stands on the stairs.
    arena: { x: size / 2, y: size / 2, half: size / 2 - BESIDE_ARENA, bosses: [...bosses] },
  };
}

/**
 * The square of two by two sections that becomes a boss's arena, and the section of it furthest
 * from the start, where the stairs down are.
 */
function placeArena(far: readonly number[], start: number): { goal: number; sections: number[] } {
  const byWay = far.map((_, i) => i).sort((a, b) => far[b]! - far[a]! || a - b);
  for (const goal of byWay) {
    for (const left of [column(goal) - 1, column(goal)]) {
      for (const top of [row(goal) - 1, row(goal)]) {
        if (left < 0 || top < 0 || left > SECTIONS_ACROSS - 2 || top > SECTIONS_DOWN - 2) continue;
        const first = top * SECTIONS_ACROSS + left;
        const sections = [first, first + 1, first + SECTIONS_ACROSS, first + SECTIONS_ACROSS + 1];
        if (!sections.includes(start)) return { goal, sections };
      }
    }
  }
  throw new Error("no room for an arena");
}

/** Level 0 is the surface, every other one a dungeon floor with stairs both ways. */
export function generateFloor(seed: number, level = 1): Room {
  if (level === 0) return generateSurface(seed);
  if (isHall(level)) return generateHall(seed, level);
  const rng = new Rng(seed);
  const walls = new Array<boolean>(COLUMNS * ROWS).fill(true);
  const carve = (c: number, r: number, wide: number, high: number, solid = false): void => {
    for (let y = r; y < r + high; y++) {
      for (let x = c; x < c + wide; x++) walls[y * COLUMNS + x] = solid;
    }
  };
  const start = rng.int(0, SECTIONS_ACROSS * SECTIONS_DOWN - 1);
  const { ways, far } = layWays(rng, start);
  const placed = isBossFloor(level) ? placeArena(far, start) : undefined;
  const arena = new Set(placed?.sections);
  const goal = placed?.goal ?? far.indexOf(Math.max(...far));
  const links = (section: number): number[] =>
    ways.flatMap((w) => (w.from === section ? [w.to] : w.to === section ? [w.from] : []));

  const chambers = new Set<number>([start, goal, ...arena]);
  far.forEach((_, section) => {
    // A passage with one end would be a corridor to nowhere.
    if (links(section).length === 1 || rng.next() < 0.6) chambers.add(section);
  });

  const centre = (section: number): Point => ({
    x: (column(section) * SECTION + SECTION / 2 + 0.5) * FLOOR_CELL,
    y: (row(section) * SECTION + SECTION / 2 + 0.5) * FLOOR_CELL,
  });

  const place = placeOf(level);
  const shape = new Rng(seed ^ SHAPE_SALT);
  /** Chambers that are smaller than others: only in the Crypt. */
  const small = new Set(
    place === 0
      ? [...chambers].filter(
          (s) => shape.next() < SMALL_CHANCE && s !== start && s !== goal && !arena.has(s),
        )
      : [],
  );
  const landmarks: Landmark[] = [];
  const bridges: Bridge[] = [];
  const slag = place === FOUNDRY ? new Array<boolean>(COLUMNS * ROWS).fill(false) : undefined;
  const stand = (kind: Furniture, c: number, r: number): void => {
    const [wide, high] = FOOTPRINT[kind];
    carve(c, r, wide, high, true);
    const cells: number[] = [];
    for (let y = r; y < r + high; y++)
      for (let x = c; x < c + wide; x++) cells.push(y * COLUMNS + x);
    // It lies flat and holds melt: nobody walks there, and everybody sees across.
    if (kind === "castingBed") for (const cell of cells) slag![cell] = true;
    const [x, y] = [(c + wide / 2) * FLOOR_CELL, (r + high / 2) * FLOOR_CELL];
    landmarks.push({ kind, x, y, cells });
  };

  far.forEach((_, section) => {
    const left = column(section) * SECTION;
    const top = row(section) * SECTION;
    if (chambers.has(section) && !small.has(section)) {
      carve(left + 1, top + 1, SECTION - 1, SECTION - 1);
      if (arena.has(section)) return;
      const kinds = FURNISHINGS[place]!;
      const furnishing = kinds[rng.int(0, kinds.length - 1)]!;
      const { walls: inner = [], landmarks: large = [] } = furnishing;
      for (const [c, r, wide, high] of inner) carve(left + c, top + r, wide, high, true);
      for (const [kind, c, r] of large) stand(kind, left + c, top + r);
      for (const [c, r, wide, high] of furnishing.slag ?? []) {
        carve(left + c, top + r, wide, high, true);
        for (let y = top + r; y < top + r + high; y++)
          for (let x = left + c; x < left + c + wide; x++) slag![y * COLUMNS + x] = true;
      }
      for (const [along, c, r] of furnishing.bridges ?? []) {
        // Two cells side by side across the way one walks.
        const [wide, high] = along === "x" ? [1, 2] : [2, 1];
        const [x, y] = [(left + c + wide / 2) * FLOOR_CELL, (top + r + high / 2) * FLOOR_CELL];
        bridges.push({ along, x, y });
      }
      return;
    }
    if (small.has(section)) {
      const size = SECTION - 1 - 2 * SMALLER;
      carve(left + 1 + SMALLER, top + 1 + SMALLER, size, size);
      stand("cask", left + SECTION - SMALLER - 3, top + 1 + SMALLER);
    }
    carve(left + OPENING_FROM - 1, top + OPENING_FROM - 1, OPENING + 1, OPENING + 1);
    for (const other of links(section)) {
      const dx = column(other) - column(section);
      const dy = row(other) - row(section);
      if (dx !== 0) {
        const from = dx < 0 ? 1 : OPENING_FROM - 1;
        const length = dx < 0 ? OPENING_FROM + OPENING - 1 : SECTION - OPENING_FROM + 1;
        carve(left + from, top + OPENING_FROM - 1, length, OPENING + 1);
      } else if (dy !== 0) {
        const from = dy < 0 ? 1 : OPENING_FROM - 1;
        const length = dy < 0 ? OPENING_FROM + OPENING - 1 : SECTION - OPENING_FROM + 1;
        carve(left + OPENING_FROM - 1, top + from, OPENING + 1, length);
      }
    }
  });

  const first = placed?.sections[0];
  if (first !== undefined) {
    // One open square: what stood between its four sections is gone.
    const size = 2 * SECTION - 1;
    carve(column(first) * SECTION + 1, row(first) * SECTION + 1, size, size);
  }

  /** Chambers that are half of a long hall. */
  const halls = new Set<number>();
  const joined = new Set<Way>();
  if (place === 2) {
    const single = (s: number): boolean =>
      chambers.has(s) && !halls.has(s) && s !== start && s !== goal && !arena.has(s);
    for (const way of shuffled(shape, ways)) {
      if (joined.size === HALLS) break;
      if (!single(way.from) || !single(way.to)) continue;
      halls.add(way.from).add(way.to);
      joined.add(way);
      const later = Math.max(way.from, way.to);
      const [left, top] = [column(later) * SECTION, row(later) * SECTION];
      if (row(way.from) === row(way.to)) carve(left, top + 1, 1, SECTION - 1);
      else carve(left + 1, top, SECTION - 1, 1);
    }
  }

  const doorChance = slag ? FOUNDRY_DOOR_CHANCE : DOOR_CHANCE;
  const doors: Door[] = [];
  for (const way of ways) {
    const { from, to } = way;
    if ((arena.has(from) && arena.has(to)) || joined.has(way)) continue;
    const first = Math.min(from, to);
    const sideways = row(from) === row(to);
    const line = (sideways ? column(first) + 1 : row(first) + 1) * SECTION;
    const along = (sideways ? row(first) : column(first)) * SECTION + OPENING_FROM - 1;
    const span: number[] = [];
    for (let i = 0; i <= OPENING; i++) {
      const c = sideways ? line : along + i;
      const r = sideways ? along + i : line;
      walls[r * COLUMNS + c] = false;
      span.push(r * COLUMNS + c);
    }
    if (!(chambers.has(from) || chambers.has(to)) || rng.next() >= doorChance) continue;
    // A door is one hero wide; wall fills the rest of the doorway.
    const cells = span.slice(DOOR_FROM, DOOR_FROM + DOOR_WIDTH);
    for (const cell of span) walls[cell] = !cells.includes(cell);
    const half = (values: number[]): number =>
      (values.reduce((a, b) => a + b, 0) / values.length + 0.5) * FLOOR_CELL;
    doors.push({
      cells,
      x: half(cells.map((cell) => cell % COLUMNS)),
      y: half(cells.map((cell) => Math.floor(cell / COLUMNS))),
    });
  }

  // Two at the stairs; where a boss guards them, none.
  const packs: PackSpot[] = placed
    ? []
    : [
        { ...centre(goal), kind: "swarm", ...(slag ? { elite: 1 } : {}) },
        { ...centre(goal), kind: "heavy", ...(slag ? { elite: 3 } : {}) },
      ];
  const guards = packs.length;
  const led = slag ? FOUNDRY_ELITES - guards : ELITE_PACKS;
  const [most, elites] = placed ? [BOSS_FLOOR_PACKS, BOSS_FLOOR_ELITES] : [MAX_PACKS, led];
  const rooms = [...chambers]
    .filter((s) => s !== start && s !== goal && !links(s).includes(start))
    .filter((s) => !arena.has(s) && !links(s).some((next) => arena.has(next)));
  while (packs.length < most && rooms.length > 0) {
    const [section] = rooms.splice(rng.int(0, rooms.length - 1), 1);
    const kind = packs.length % 2 === 0 ? "swarm" : "heavy";
    // The rooms come in random order, so the first ones are as good as any.
    const place = packs.length - guards;
    const swarmElite = place % 4 === 0 ? 2 : 1;
    const elite = kind === "heavy" ? 3 : swarmElite;
    packs.push({
      ...centre(section!),
      kind,
      ...(place < elites ? { elite } : {}),
    });
  }

  // Barrels and crates along chamber walls, traps in the open; neither near spawn or doors.
  const containers: Container[] = [];
  const traps: Point[] = [];
  const wall = (c: number, r: number): boolean => walls[r * COLUMNS + c]!;
  const molten = (c: number, r: number): boolean => slag?.[r * COLUMNS + c] ?? false;
  const clear = (p: Point): boolean =>
    doors.every((d) => Math.hypot(d.x - p.x, d.y - p.y) > 70) &&
    [...containers, ...traps].every((o) => Math.hypot(o.x - p.x, o.y - p.y) > 60) &&
    bridges.every((o) => Math.hypot(o.x - p.x, o.y - p.y) > 50) &&
    [centre(start), centre(goal)].every((o) => Math.hypot(o.x - p.x, o.y - p.y) > 90);
  for (const section of chambers) {
    if (section === start || arena.has(section)) continue;
    const left = column(section) * SECTION;
    const top = row(section) * SECTION;
    const cell = (): [number, number] => [
      left + rng.int(2, SECTION - 3),
      top + rng.int(2, SECTION - 3),
    ];
    const wanted = rng.int(0, 3);
    for (let tries = 0, placed = 0; tries < 60 && placed < wanted; tries++) {
      // Against a wall: one of the four edges of the chamber.
      const near = small.has(section) ? 1 + SMALLER : 1;
      const along = rng.int(near + 1, SECTION - near - 1);
      const side = rng.int(0, 3);
      const c = left + (side === 0 ? near : side === 1 ? SECTION - near : along);
      const r = top + (side === 2 ? near : side === 3 ? SECTION - near : along);
      const behind = [
        [c - 1, r],
        [c + 1, r],
        [c, r - 1],
        [c, r + 1],
      ].some(([x, y]) => wall(x!, y!) && !molten(x!, y!));
      const at = { x: (c + 0.5) * FLOOR_CELL, y: (r + 0.5) * FLOOR_CELL };
      if (wall(c, r) || !behind || !clear(at)) continue;
      containers.push({ ...at, kind: rng.next() < 0.5 ? "barrel" : "crate" });
      placed++;
    }
    if (rng.next() >= TRAP_CHANCE) continue;
    for (let tries = 0; tries < 20; tries++) {
      // A plate covers two by two cells; its middle is on their shared corner.
      const [c, r] = cell();
      const at = { x: (c + 1) * FLOOR_CELL, y: (r + 1) * FLOOR_CELL };
      if (wall(c, r) || wall(c + 1, r) || wall(c, r + 1) || wall(c + 1, r + 1) || !clear(at)) {
        continue;
      }
      traps.push(at);
      break;
    }
  }

  // The secret last: nothing before this depends on it.
  const kind = secretKind(seed, level);
  const sectionOf = ({ x, y }: Point): number =>
    Math.floor(y / FLOOR_CELL / SECTION) * SECTIONS_ACROSS + Math.floor(x / FLOOR_CELL / SECTION);
  const shortest = wayBack(far, links, goal);
  const fits = [...chambers].filter(
    (s) => s !== start && s !== goal && !arena.has(s) && !links(s).includes(start),
  );
  // Half a hall has no four walls to hide anything behind, and a small chamber no room for it.
  const order = shuffled(
    new Rng(seed ^ 0x5ec),
    fits.filter((s) => !halls.has(s) && !small.has(s)),
  );
  const hidden =
    kind &&
    placeSecret(
      seed,
      kind,
      {
        centre,
        // Off the way to the stairs first: a secret on it is stumbled over.
        choices: [
          ...order.filter((s) => !shortest.has(s)),
          ...order.filter((s) => shortest.has(s)),
        ],
        around: (section) => {
          const near = new Set([section]);
          for (let step = 0; step < 3; step++) {
            for (const s of [...near]) for (const next of links(s)) near.add(next);
          }
          near.delete(section);
          return [...near].filter((s) => fits.includes(s));
        },
        inside: (section, at) => sectionOf(at) === section,
        empty: (section) => {
          carve(
            column(section) * SECTION + 1,
            row(section) * SECTION + 1,
            SECTION - 1,
            SECTION - 1,
          );
          const others = landmarks.filter((mark) => sectionOf(mark) !== section);
          landmarks.splice(0, landmarks.length, ...others);
        },
        corner: (section) => {
          const [left, top] = [column(section) * SECTION, row(section) * SECTION];
          // Four cells each way inside, on the two sides the viewer sees from the chamber.
          carve(left + CORNER, top + 1, 1, CORNER, true);
          carve(left + 1, top + CORNER, CORNER, 1, true);
          const at = (c: number, r: number): Point => ({
            x: (left + c) * FLOOR_CELL,
            y: (top + r) * FLOOR_CELL,
          });
          return {
            spot: at(CORNER + 0.5, 3),
            chest: at(3, 3),
            cells: [2, 3].map((r) => (top + r) * COLUMNS + left + CORNER),
          };
        },
        free: (at) =>
          clear(at) && !wall(Math.floor(at.x / FLOOR_CELL), Math.floor(at.y / FLOOR_CELL)),
      },
      containers,
      traps,
    );

  // And the shrines after that, on floors with packs.
  const left = [...(hidden?.containers ?? containers), ...(hidden?.traps ?? traps)];
  const secretAt = hidden ? sectionOf(hidden.secret.chamber) : -1;
  const shrines =
    level >= 1
      ? placeShrines(
          seed,
          fits.filter((s) => s !== secretAt),
          centre,
          (at) => {
            const [c, r] = [Math.floor(at.x / FLOOR_CELL), Math.floor(at.y / FLOOR_CELL)];
            const open = [-1, 0, 1].every((x) => [-1, 0, 1].every((y) => !wall(c + x, r + y)));
            return open && left.every((o) => Math.hypot(o.x - at.x, o.y - at.y) > 60);
          },
        )
      : undefined;

  const solid = walls.slice();
  for (const door of doors) for (const cell of door.cells) solid[cell] = true;
  return {
    ...(hidden ? { secret: hidden.secret } : {}),
    ...(shrines ? { shrines } : {}),
    ...(slag ? { slag, bridges } : {}),
    seed,
    tile: FLOOR_CELL,
    width: COLUMNS * FLOOR_CELL,
    height: ROWS * FLOOR_CELL,
    columns: COLUMNS,
    rows: ROWS,
    solid,
    walls,
    landmarks,
    doors,
    containers: hidden?.containers ?? containers,
    traps: hidden?.traps ?? traps,
    level,
    spawn: centre(start),
    up: centre(start),
    exit: centre(goal),
    packs,
    ...(first === undefined
      ? {}
      : {
          arena: {
            x: ((column(first) + 1) * SECTION + 0.5) * FLOOR_CELL,
            y: ((row(first) + 1) * SECTION + 0.5) * FLOOR_CELL,
            half: (SECTION - 0.5) * FLOOR_CELL,
            bosses: [9 + level / 3],
          },
        }),
  };
}
