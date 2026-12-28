/**
 * What the bosses throw and how it moves: Old Clapper's little bells, Mother Morel's husks, the
 * Hog's ice, the Lantern King's lanterns and his hammer (rendered: tools/blender/throws.py). Where
 * and when it hits is said by the red circle on the floor (enemyView.ts); all of these are smaller
 * than that and come down in its middle as it is full. No Phaser, so it is tested in Node.
 */
import { EnemyType, HAMMER_RADIUS, SHOT_RADIUS } from "@couch-crawl/sim";
import { FIGURE_HALF, FIGURE_UP } from "./bellMotion";
import { type Point, toScreen } from "./view";

export type ThrowKind = "bell" | "spore" | "ice" | "lantern" | "hammer";

/** Radii of what each boss throws; whatever else flies in its arena is spat by a fiend. */
const KINDS: Partial<Record<number, Partial<Record<number, ThrowKind>>>> = {
  [EnemyType.Clapper]: { [SHOT_RADIUS]: "bell" },
  [EnemyType.Morel]: { 50: "spore" },
  [EnemyType.Hog]: { [SHOT_RADIUS]: "ice" },
  [EnemyType.King]: { [SHOT_RADIUS]: "lantern", [HAMMER_RADIUS]: "hammer" },
};
export const throwKind = (boss: number, radius: number): ThrowKind | undefined =>
  KINDS[boss]?.[radius];

/** All in screen pixels; `up` is above the floor. */
export interface ThrowPose {
  frame: string;
  /** Share of the way from the boss to the place. */
  along: number;
  /** Beside that, to the right. */
  aside: number;
  up: number;
  /** Radians, clockwise. */
  turn: number;
  size: number;
  alpha: number;
  /** Over all figures; else among them, as deep as the place on the floor. */
  over: boolean;
}

/** What a picture is turned about and placed by, in shares of its canvas (throws.py). */
export const MIDDLE = { x: 0.5, y: (204 - 0.9 * 98) / 320 };
export const FLOOR = { x: 0.5, y: 204 / 320 };
export const HANDLE_END = { x: 98 / 320, y: 188 / 320 };
/** From the end of the handle to the middle of the head's face on the floor, in `throwHammer0`. */
const REACH = { x: 125, y: 75 };

const LOB = 90;
const MOUTH = 44;
/** How high the ice goes before it comes down, and what share of the time that takes. */
const HIGH = 250;
const CLIMBS = 0.62;
/** The hammer: thrown to its place, held there, and brought down. */
const ARRIVES = 0.36;
const STRIKES = 0.9;
const HELD_UP = 150;
const HELD_ASIDE = -34;
const HAMMER_SIZE = 1.15;
/** Degrees between its pictures, and how many there are above the first. */
const STEP = 20;
const RAISED = 4;
/** What `throwHammer0` to `4` fill, from the end of the handle: left, top, right, bottom. */
export const HAMMER_BOXES = [
  [-15, -41, 177, 95],
  [-14, -96, 177, 51],
  [-12, -139, 157, 23],
  [-8, -167, 124, 17],
  [-55, -173, 84, 14],
] as const;

const clamp = (x: number): number => Math.min(Math.max(x, 0), 1);
const ease = (x: number): number => clamp(x) ** 2 * (3 - 2 * clamp(x));
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const BELLS = 12;
const SPORES = 8;
const ICES = 3;

/** The hammer raised so many degrees: the nearest picture, and the rest turned. */
function raised(degrees: number): Pick<ThrowPose, "frame" | "turn"> {
  const nth = Math.min(Math.max(Math.round(degrees / STEP), 0), RAISED);
  return { frame: `throwHammer${nth}`, turn: (-(degrees - nth * STEP) * Math.PI) / 180 };
}

function hammer(t: number, calm: boolean): ThrowPose {
  const come = ease(t / ARRIVES);
  const strike = clamp((t - STRIKES) / (1 - STRIKES)) ** 2;
  // It draws back a little further before it comes down.
  const back = ease((t - 0.7) / (STRIKES - 0.7)) * (1 - strike);
  const { frame, turn } = raised((74 + 12 * back) * (1 - strike));
  const spin = calm ? 0 : -(1 - come) * Math.PI * 2;
  const flies = 60 * Math.sin(Math.PI * come);
  return {
    frame,
    along: come,
    aside: mix(HELD_ASIDE * come, -REACH.x * HAMMER_SIZE, strike),
    up: mix(mix(110, HELD_UP, come) + flies + 16 * back, REACH.y * HAMMER_SIZE, strike),
    turn: turn + spin,
    size: HAMMER_SIZE * mix(0.55, 1, come),
    alpha: clamp(t / 0.06),
    over: true,
  };
}

/** `t`: 0 as it is thrown, 1 as it hits. `id` tells one from the next. `calm`: nothing tumbles. */
export function flying(kind: ThrowKind, t: number, id: number, calm = false): ThrowPose {
  if (kind === "hammer") return hammer(t, calm);
  const up = MOUTH * (1 - t) + LOB * Math.sin(Math.PI * t);
  const plain = { along: t, aside: 0, up, turn: 0, size: 1, alpha: clamp(t / 0.08), over: true };
  if (kind === "lantern") {
    return { ...plain, frame: "throwLantern", turn: calm ? 0 : 0.35 * Math.sin(t * 9 + id) };
  }
  if (kind === "ice") {
    const climb = clamp(t / CLIMBS);
    const fall = clamp((t - CLIMBS) / (1 - CLIMBS));
    const frame = `throwIce${id % ICES}`;
    const high = mix(MOUTH, HIGH, Math.sin((climb * Math.PI) / 2));
    // Point first to where it is going: up and over, and down again.
    const turn = calm ? 0 : Math.PI * (1 - ease(climb));
    return { ...plain, frame, along: ease(climb), up: high * (1 - fall ** 2.2), turn };
  }
  const [name, count, turns] =
    kind === "bell"
      ? (["throwBell", BELLS, 1.5] as const)
      : (["throwSpore", SPORES, 1.25] as const);
  const nth = calm ? 0 : Math.floor(t * turns * count + id) % count;
  return { ...plain, frame: `${name}${nth}` };
}

/** Milliseconds that it lies there, and then until it is gone. The husks burst (effectsLooks.ts). */
const LIES_MS = { bell: 420, ice: 420, lantern: 420, hammer: 460 } as const;
const FADES_MS = 260;
const LYING = { bell: "throwBellDown", ice: "throwIceDown", lantern: "throwLanternDown" } as const;

/** `ms` since it hit; undefined once nothing is left of it. */
export function lying(kind: ThrowKind, ms: number, calm = false): ThrowPose | undefined {
  if (kind === "spore") return undefined;
  const gone = (ms - LIES_MS[kind]) / FADES_MS;
  if (gone >= 1) return undefined;
  const rock = calm ? 0 : Math.sin(ms / 28) * Math.exp(-ms / 90);
  const still = { along: 1, alpha: 1 - clamp(gone), over: false };
  if (kind !== "hammer") {
    return { ...still, frame: LYING[kind], aside: 0, up: 0, turn: 0.06 * rock, size: 1 };
  }
  // Lifted off the floor again, back to its master.
  const lift = clamp(gone) ** 2;
  const { frame, turn } = raised(34 * lift);
  const [aside, up] = [-REACH.x * HAMMER_SIZE, REACH.y * HAMMER_SIZE + 60 * lift];
  return { ...still, frame, aside, up, turn: turn + 0.03 * rock, size: HAMMER_SIZE };
}

/** The place on the floor under it, on its way from one to the other. */
export const under = ({ along }: ThrowPose, from: Point, to: Point): Point => ({
  x: from.x + (to.x - from.x) * along,
  y: from.y + (to.y - from.y) * along,
});

/** Whether the hammer over the place `at` on the floor hides some of the figure at `hero`. */
export function hammerCovers(pose: ThrowPose, at: Point, hero: Point): boolean {
  // Once it is down, whoever stands nearer to the viewer is drawn over it.
  if (!pose.over && hero.x + hero.y > at.x + at.y) return false;
  const [left, top, right, bottom] = HAMMER_BOXES[Number(pose.frame.at(-1))]!;
  const [cos, sin] = [Math.cos(pose.turn) * pose.size, Math.sin(pose.turn) * pose.size];
  const [floor, feet] = [toScreen(at.x, at.y), toScreen(hero.x, hero.y)];
  const [endX, endY] = [floor.x + pose.aside, floor.y - pose.up];
  const corners = [left, right].flatMap((x) => [top, bottom].map((y) => [x, y] as const));
  const xs = corners.map(([x, y]) => endX + x * cos - y * sin);
  const ys = corners.map(([x, y]) => endY + x * sin + y * cos);
  return (
    Math.max(...xs) > feet.x - FIGURE_HALF &&
    Math.min(...xs) < feet.x + FIGURE_HALF &&
    Math.max(...ys) > feet.y - FIGURE_UP &&
    Math.min(...ys) < feet.y
  );
}
