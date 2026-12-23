/**
 * A dungeon floor put together at random from square sections: chambers and narrow passages,
 * joined by doorways. The same seed gives the same floor, on the server and in every tab.
 */
import { FINAL_FLOOR, isBossFloor } from "./run";
import { Rng, shuffled } from "./rng";
import { placeSecret } from "./secretPlace";
import { placeShrines } from "./shrinePlace";
import { secretKind } from "./secrets";
import type { Container, Door, PackSpot, Point, Room } from "./room";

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
const MAX_PACKS = 36;
/** The wall line of a hollow corner, in cells from the chamber's north-west wall. */
const CORNER = 5;
/** So many of the packs off the way to the exit are led by an elite. */
export const ELITE_PACKS = 5;
export const BOSS_FLOOR_PACKS = 16;
export const BOSS_FLOOR_ELITES = 2;

const COLUMNS = SECTIONS_ACROSS * SECTION + 1;
const ROWS = SECTIONS_DOWN * SECTION + 1;

/** What stands in a chamber, as [column, row, columns, rows] inside its walls. */
const FURNISHINGS: ReadonlyArray<ReadonlyArray<readonly [number, number, number, number]>> = [
  [],
  // Single cells are drawn as pillars.
  [
    [4, 4, 1, 1],
    [12, 4, 1, 1],
    [4, 12, 1, 1],
    [12, 12, 1, 1],
  ],
  [
    [3, 3, 4, 1],
    [3, 3, 1, 4],
    [10, 13, 4, 1],
    [13, 10, 1, 4],
  ],
  [
    [4, 4, 1, 9],
    [12, 4, 1, 9],
  ],
];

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

/** The yard above the dungeon: nothing to fight, a few things to break, the stairs down. */
function generateSurface(seed: number): Room {
  const columns = 49;
  const rows = 41;
  const rng = new Rng(seed);
  const solid = new Array<boolean>(columns * rows).fill(false);
  const fill = (c: number, r: number, wide: number, high: number): void => {
    for (let y = r; y < r + high; y++) {
      for (let x = c; x < c + wide; x++) solid[y * columns + x] = true;
    }
  };
  fill(0, 0, columns, 1);
  fill(0, rows - 1, columns, 1);
  fill(0, 0, 1, rows);
  fill(columns - 1, 0, 1, rows);
  // Broken walls and pillars of whatever stood here before.
  fill(9, 9, 7, 1);
  fill(9, 9, 1, 6);
  fill(33, 9, 7, 1);
  fill(39, 9, 1, 6);
  for (const [c, r] of [
    [18, 14],
    [30, 14],
    [18, 26],
    [30, 26],
  ] as const)
    fill(c, r, 1, 1);
  const at = (c: number, r: number): Point => ({
    x: (c + 0.5) * FLOOR_CELL,
    y: (r + 0.5) * FLOOR_CELL,
  });
  const containers: Container[] = [
    [10, 10],
    [12, 10],
    [38, 10],
    [2, 30],
    [46, 30],
    [46, 32],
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
    doors: [],
    containers,
    traps: [],
    spawn: at(24, 30),
    exit: at(24, 12),
    packs: [],
  };
}

const HALL = 38;

/** The hall of the last boss: four walls, the stairs up, and nothing else. */
function generateHall(seed: number): Room {
  const solid = Array.from({ length: HALL * HALL }, (_, i) => {
    const [c, r] = [i % HALL, Math.floor(i / HALL)];
    return c === 0 || r === 0 || c === HALL - 1 || r === HALL - 1;
  });
  const size = HALL * FLOOR_CELL;
  const up = { x: size / 2, y: size - 110 };
  return {
    seed,
    level: FINAL_FLOOR,
    tile: FLOOR_CELL,
    width: size,
    height: size,
    columns: HALL,
    rows: HALL,
    solid,
    walls: solid.slice(),
    doors: [],
    containers: [],
    traps: [],
    spawn: up,
    up,
    exit: undefined,
    packs: [],
    // Smaller than the hall, so that he does not wake while the party still stands on the stairs.
    arena: { x: size / 2, y: size / 2, half: 290, boss: 13 },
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
  if (level === FINAL_FLOOR) return generateHall(seed);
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

  far.forEach((_, section) => {
    const left = column(section) * SECTION;
    const top = row(section) * SECTION;
    if (chambers.has(section)) {
      carve(left + 1, top + 1, SECTION - 1, SECTION - 1);
      if (arena.has(section)) return;
      const things = FURNISHINGS[rng.int(0, FURNISHINGS.length - 1)]!;
      for (const [c, r, wide, high] of things) carve(left + c, top + r, wide, high, true);
      return;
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

  const doors: Door[] = [];
  for (const { from, to } of ways) {
    if (arena.has(from) && arena.has(to)) continue;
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
    if (!(chambers.has(from) || chambers.has(to)) || rng.next() >= DOOR_CHANCE) continue;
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
        { ...centre(goal), kind: "swarm" },
        { ...centre(goal), kind: "heavy" },
      ];
  const guards = packs.length;
  const [most, elites] = placed ? [BOSS_FLOOR_PACKS, BOSS_FLOOR_ELITES] : [MAX_PACKS, ELITE_PACKS];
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
  const clear = (p: Point): boolean =>
    doors.every((d) => Math.hypot(d.x - p.x, d.y - p.y) > 70) &&
    [...containers, ...traps].every((o) => Math.hypot(o.x - p.x, o.y - p.y) > 60) &&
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
      const along = rng.int(2, SECTION - 2);
      const side = rng.int(0, 3);
      const c = left + (side === 0 ? 1 : side === 1 ? SECTION - 1 : along);
      const r = top + (side === 2 ? 1 : side === 3 ? SECTION - 1 : along);
      const behind = [
        [c - 1, r],
        [c + 1, r],
        [c, r - 1],
        [c, r + 1],
      ].some(([x, y]) => wall(x!, y!));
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
  const order = shuffled(new Rng(seed ^ 0x5ec), fits);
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
        empty: (section) =>
          carve(
            column(section) * SECTION + 1,
            row(section) * SECTION + 1,
            SECTION - 1,
            SECTION - 1,
          ),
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
    level >= 1 && level < FINAL_FLOOR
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
    seed,
    tile: FLOOR_CELL,
    width: COLUMNS * FLOOR_CELL,
    height: ROWS * FLOOR_CELL,
    columns: COLUMNS,
    rows: ROWS,
    solid,
    walls,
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
            boss: 9 + level / 3,
          },
        }),
  };
}
