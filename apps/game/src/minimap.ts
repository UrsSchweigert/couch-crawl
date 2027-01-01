/**
 * The map at the top right: only what somebody of the party has seen, the stairs once found (or
 * given away after a while), and every hero. The ground is painted into one picture, a few squares at a time as they are found,
 * because thousands of shapes are too dear every frame.
 */
import type Phaser from "phaser";
import { colorOf, cssColor } from "./playerColors";
import {
  EXPLORE_CELL,
  EnemyState,
  exploreCell,
  exploreColumns,
  inArena,
  isBoss,
  secretDone,
  wayUp,
  type Arena,
  type Point,
  type Room,
} from "@couch-crawl/sim";
import { RING_COLORS } from "./ringLooks";
import { TOUCH } from "./touch";
import { minimapPoint } from "./view";

export const MINIMAP_WIDTH = TOUCH ? 180 : 360;
const HEIGHT = MINIMAP_WIDTH / 2 + 4;
/** The game shows through the ground; the heroes and stairs on it have to stay readable. */
const GROUND_ALPHA = 0.5;
const MARKS_ALPHA = 0.85;
const TEXTURE = "minimap";
const FLOOR_COLOR = "#7c7ca2";
/** Melt: one cannot walk there, and it is told from the dark of a wall. */
const SLAG_COLOR = "#d9822b";
/** Without a rim the explored part looks like a thing floating in the dark of the last hall. */
const RIM_COLOR = "#d9a85a";
const BACK_COLOR = "rgba(0, 0, 0, 0.45)";
export const WAY_DOWN_COLOR = RING_COLORS.green;
export const WAY_UP_COLOR = RING_COLORS.wayUp;

/**
 * A place of note: a ring where there is something to do, a tick where it is done, or a small spot for
 * what only lies there.
 */
export type MapMark = Point & { color: number; lies?: boolean; done?: boolean };

/** What the secret's "?" and its tick are painted in. */
export const SECRET_COLOR = 0xf0c766;
/** The tick around the middle of its place, at the size of the small map's rings. */
export const TICK: readonly Point[] = [
  { x: -6, y: -0.5 },
  { x: -1.5, y: 4 },
  { x: 6, y: -5 },
];
/** How wide it is, and how wide the dark line behind it. */
export const TICK_WIDE = 2.5;
export const TICK_EDGE = 5.5;

/** The place of the floor's secret, from the moment it is found. */
export const secretMarks = (room: Room, found: number): MapMark[] =>
  room.secret && secretDone(room, found)
    ? [{ x: room.secret.chamber.x, y: room.secret.chamber.y, color: SECRET_COLOR, done: true }]
    : [];

/** The middles of the open floor cells in one explored square, or of those with melt in them. */
export function openCells(room: Room, square: number, molten = false): Point[] {
  const across = EXPLORE_CELL / room.tile;
  const columns = exploreColumns(room);
  const left = (square % columns) * across;
  const top = Math.floor(square / columns) * across;
  const found: Point[] = [];
  for (let row = top; row < Math.min(top + across, room.rows); row++) {
    for (let column = left; column < Math.min(left + across, room.columns); column++) {
      const cell = row * room.columns + column;
      if (molten ? !room.slag?.[cell] : room.walls[cell]) continue;
      found.push({ x: (column + 0.5) * room.tile, y: (row + 0.5) * room.tile });
    }
  }
  return found;
}

type Painter = CanvasRenderingContext2D;

/** The dark lozenge of a floor nobody has seen yet, on a picture of this width. */
export function paintRim(c: Painter, room: Room, across: number): void {
  c.fillStyle = BACK_COLOR;
  c.beginPath();
  for (const [x, y] of [
    [0, 0],
    [room.width, 0],
    [room.width, room.height],
    [0, room.height],
  ] as const) {
    const at = minimapPoint(x, y, across, room);
    c.lineTo(at.x, at.y);
  }
  c.closePath();
  c.fill();
  c.strokeStyle = RIM_COLOR;
  c.lineWidth = 2;
  c.stroke();
}

/** The ground of the explored squares after the first `from`. */
export function paintGround(
  c: Painter,
  room: Room,
  across: number,
  explored: ReadonlySet<number>,
  from = 0,
): void {
  // A cell is a lozenge twice as wide as high; a box of half its size each way, a little
  // over, fills the floor without gaps.
  const right = minimapPoint(room.tile, 0, across, room).x;
  const wide = 2 * (right - minimapPoint(0, 0, across, room).x);
  const fresh = [...explored].slice(from);
  for (const molten of room.slag ? [false, true] : [false]) {
    c.fillStyle = molten ? SLAG_COLOR : FLOOR_COLOR;
    for (const square of fresh) {
      for (const cell of openCells(room, square, molten)) {
        const at = minimapPoint(cell.x, cell.y, across, room);
        c.fillRect(at.x - wide / 2, at.y - wide / 4, wide, wide / 2);
      }
    }
  }
}

/** The stairs that somebody has found, with the way they lead: 1 down, -1 up. */
export function stairsSeen(
  room: Room,
  explored: ReadonlySet<number>,
  /** The stairs down are shown though nobody has been there. */
  wayDown: boolean,
): { at: Point; way: 1 | -1; color: number }[] {
  const all = [
    { at: room.exit, way: 1, color: WAY_DOWN_COLOR },
    { at: wayUp(room), way: -1, color: WAY_UP_COLOR },
  ] as const;
  return all.flatMap(({ at, way, color }) => {
    const seen = at && (explored.has(exploreCell(room, at.x, at.y)) || (way === 1 && wayDown));
    return seen ? [{ at, way, color }] : [];
  });
}

/** A boss is awake and the own hero is in its arena: then the map only takes room and eyes. */
export const fightHidesMap = (
  enemies: readonly { type: number; state: number }[],
  arena: Arena | undefined,
  own: Point | undefined,
): boolean =>
  !!arena &&
  !!own &&
  inArena(arena, own) &&
  enemies.some(
    ({ type, state }) => isBoss(type) && state !== EnemyState.Asleep && state !== EnemyState.Dying,
  );

export class Minimap {
  private readonly ground: Phaser.Textures.CanvasTexture | null;
  private readonly image: Phaser.GameObjects.Image;
  private readonly marks: Phaser.GameObjects.Graphics;
  private readonly question: Phaser.GameObjects.Text;
  private laid: readonly boolean[] | undefined;
  private shown: ReadonlySet<number> | undefined;
  /** How many of the explored squares are painted. */
  private painted = 0;

  constructor(
    scene: Phaser.Scene,
    private x: number,
    private readonly y: number,
    depth: number,
  ) {
    if (scene.textures.exists(TEXTURE)) scene.textures.remove(TEXTURE);
    this.ground = scene.textures.createCanvas(TEXTURE, MINIMAP_WIDTH, HEIGHT);
    this.image = scene.add
      .image(x, y, TEXTURE)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(depth)
      .setAlpha(GROUND_ALPHA);
    this.marks = scene.add
      .graphics()
      .setScrollFactor(0)
      .setDepth(depth + 1)
      .setAlpha(MARKS_ALPHA);
    this.question = scene.add
      .text(0, 0, "?", {
        fontFamily: "sans-serif",
        fontStyle: "bold",
        fontSize: "22px",
        color: cssColor(SECRET_COLOR),
        stroke: "#000000",
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(depth + 2)
      .setVisible(false);
  }

  /** Hidden it is not drawn either; it catches up when it is back. */
  show(yes: boolean): void {
    this.image.setVisible(yes);
    this.marks.setVisible(yes);
    if (!yes) this.question.setVisible(false);
  }

  /** The marks follow with the next frame. */
  moveTo(x: number): void {
    this.x = x;
    this.image.setX(x);
  }

  /** Once per frame. A set only ever grows; another one means to start over. */
  draw(
    room: Room,
    explored: ReadonlySet<number>,
    heroes: readonly (Point & { slot: number })[],
    ownSlot: number | undefined,
    /** Other places of note. */
    places: readonly MapMark[] = [],
    /** Calls of others, at the sender: a ring that beats, with a cross for "help". */
    calls: readonly (Point & { color: number; help: boolean })[] = [],
    /** The stairs down are shown though nobody has been there. */
    wayDown = false,
    /** Where to look for the floor's secret, once the map gives it away. */
    secret?: Point,
  ): void {
    if (!this.image.visible) return;
    if (room.walls !== this.laid || explored !== this.shown) {
      this.clear(room);
      this.shown = explored;
    }
    if (explored.size !== this.painted) this.paint(room, explored);
    this.marks.clear();
    this.stairs(room, explored, wayDown);
    const asked = secret && this.place(secret, room);
    this.question.setVisible(!!asked);
    if (asked) this.question.setPosition(asked.x, asked.y);
    for (const place of places) {
      const at = this.place(place, room);
      if (place.lies) {
        this.marks.fillStyle(place.color, 1).fillEllipse(at.x, at.y, 8, 5);
        this.marks.lineStyle(1, 0x000000, 1).strokeEllipse(at.x, at.y, 8, 5);
      } else if (place.done) this.tick(at, place.color);
      else this.marks.lineStyle(2, place.color, 1).strokeEllipse(at.x, at.y, 14, 7);
    }
    // The own dot last, so a crowd cannot hide it.
    const ordered = [...heroes].sort(
      (a, b) => Number(a.slot === ownSlot) - Number(b.slot === ownSlot),
    );
    for (const hero of ordered) {
      const at = this.place(hero, room);
      const mine = hero.slot === ownSlot;
      this.marks.fillStyle(colorOf(hero.slot), 1);
      this.marks.fillCircle(at.x, at.y, mine ? 5 : 4);
      if (mine) this.marks.lineStyle(1, 0xffffff, 1).strokeCircle(at.x, at.y, 7);
    }
    const beat = 9 + 5 * ((performance.now() / 600) % 1);
    for (const call of calls) {
      const at = this.place(call, room);
      this.marks.lineStyle(3, call.color, 1).strokeCircle(at.x, at.y, beat);
      if (!call.help) continue;
      this.marks.fillStyle(0xffffff, 1);
      this.marks.fillRect(at.x - 2, at.y - 17, 4, 11).fillRect(at.x - 5.5, at.y - 13.5, 11, 4);
    }
  }

  private place(at: Point, room: Room): Point {
    const { x, y } = minimapPoint(at.x, at.y, MINIMAP_WIDTH, room);
    return { x: x + this.x, y: y + this.y };
  }

  private tick({ x, y }: Point, color: number): void {
    const [from, ...to] = TICK;
    for (const [wide, paint] of [
      [TICK_EDGE, 0x000000],
      [TICK_WIDE, color],
    ] as const) {
      this.marks.lineStyle(wide, paint, 1).beginPath();
      this.marks.moveTo(x + from!.x, y + from!.y);
      for (const p of to) this.marks.lineTo(x + p.x, y + p.y);
      this.marks.strokePath();
    }
  }

  /** The dark lozenge of a floor nobody has seen yet. */
  private clear(room: Room): void {
    this.laid = room.walls;
    this.painted = 0;
    if (!this.ground) return;
    const c = this.ground.context;
    c.clearRect(0, 0, MINIMAP_WIDTH, HEIGHT);
    if (room.columns > 0) paintRim(c, room, MINIMAP_WIDTH);
    this.ground.refresh();
  }

  private paint(room: Room, explored: ReadonlySet<number>): void {
    const c = this.ground?.context;
    if (!c || room.columns === 0) return;
    paintGround(c, room, MINIMAP_WIDTH, explored, this.painted);
    this.painted = explored.size;
    this.ground!.refresh();
  }

  /** An arrow head for each of the stairs that somebody has found, pointing the way they lead. */
  private stairs(room: Room, explored: ReadonlySet<number>, wayDown: boolean): void {
    const g = this.marks;
    for (const { at, way, color } of stairsSeen(room, explored, wayDown)) {
      const { x, y } = this.place(at, room);
      const wide = y - 4 * way;
      g.fillStyle(color, 1).fillTriangle(x - 7, wide, x + 7, wide, x, y + 6 * way);
      g.lineStyle(1, 0x000000, 1).strokeTriangle(x - 7, wide, x + 7, wide, x, y + 6 * way);
    }
  }
}
