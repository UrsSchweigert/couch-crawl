/**
 * The introduction of a boss, as far as it needs no page: which pictures it has, how the camera
 * moves over them, and what is shown when they are late. The films are rendered with a camera that
 * stands still (tools/blender/film.py); 12 pictures a second are enough for the figure but not for
 * a moving camera, so that is added here, on every frame of the game.
 */
import { BOSSES, EnemyType, INTRO_TICKS, TICK_RATE } from "@couch-crawl/sim";

export const INTRO_SECONDS = INTRO_TICKS / TICK_RATE;
/** A film that has not loaded by then is not shown any more: the still stays. */
const LATEST = 1;

/** At a time in seconds: how much closer, and what of the picture is in the middle (0 to 1). */
type Key = readonly [at: number, zoom: number, x: number, y: number];

export interface Intro {
  /** Of its files in public/assets/intro: `.webm` and `.mp4`, and `.webp`, the still. */
  file: string;
  camera: readonly Key[];
  /** When the ground shakes. */
  shakes: readonly number[];
  /** When the name appears. */
  name: number;
}

export const INTROS: Record<number, Intro> = {
  // In on the eyes in the dark, back as it tolls, and closer as it comes.
  [EnemyType.Clapper]: {
    file: "clapper",
    camera: [
      [0, 1.35, 0.5, 0.48],
      [1.8, 1.55, 0.5, 0.48],
      [2.7, 1.06, 0.5, 0.5],
      [6, 1.2, 0.5, 0.5],
    ],
    shakes: [2.5, 3.5, 4.3, 5.1],
    name: 3,
  },
  // Close while she cooks, back as she stamps.
  [EnemyType.Morel]: {
    file: "morel",
    camera: [
      [0, 1.4, 0.42, 0.5],
      [2.2, 1.3, 0.48, 0.5],
      [3.3, 1.06, 0.5, 0.5],
      [6, 1.15, 0.5, 0.5],
    ],
    shakes: [3.2],
    name: 3.4,
  },
  // In on the breath in the dark, back as he stamps and runs.
  [EnemyType.Hog]: {
    file: "hog",
    camera: [
      [0, 1.45, 0.5, 0.55],
      [2.3, 1.6, 0.5, 0.55],
      [3.3, 1.08, 0.5, 0.5],
      [6, 1.25, 0.5, 0.54],
    ],
    shakes: [3, 4],
    name: 3.4,
  },
  // After the lights that fly home to his crown, and back as he strikes the floor.
  [EnemyType.King]: {
    file: "king",
    camera: [
      [0, 1.06, 0.5, 0.5],
      [2.2, 1.45, 0.5, 0.42],
      [3.3, 1.08, 0.5, 0.5],
      [6, 1.15, 0.5, 0.48],
    ],
    shakes: [3.2],
    name: 3.4,
  },
};

export const introName = (boss: number): string => BOSSES[boss]?.name ?? "";

const SHAKE_SECONDS = 0.45;
/** Of the picture's size. */
const SHAKE = 0.008;

export interface Shot {
  zoom: number;
  /** How far the picture is moved, as a share of its size; its edges never show. */
  x: number;
  y: number;
}

/** Where the camera is after so many seconds. */
export function shotAt({ camera, shakes }: Intro, seconds: number): Shot {
  const next = camera.findIndex(([at]) => at > seconds);
  const to = camera[next === -1 ? camera.length - 1 : next]!;
  const from = camera[next === -1 ? camera.length - 1 : Math.max(next - 1, 0)]!;
  const part = to[0] > from[0] ? Math.max((seconds - from[0]) / (to[0] - from[0]), 0) : 0;
  const eased = part * part * (3 - 2 * part);
  const at = (i: 1 | 2 | 3): number => from[i] + (to[i] - from[i]) * eased;
  let [dx, dy] = [0, 0];
  for (const shake of shakes) {
    const since = seconds - shake;
    if (since < 0 || since > SHAKE_SECONDS) continue;
    const strength = SHAKE * (1 - since / SHAKE_SECONDS) ** 2;
    dx += Math.sin(since * 71) * strength;
    dy += Math.cos(since * 97) * strength;
  }
  const zoom = at(1);
  const room = (zoom - 1) / 2;
  const move = (middle: number, shaken: number): number =>
    Math.min(Math.max((0.5 - middle) * zoom + shaken, -room), room);
  return { zoom, x: move(at(2), dx), y: move(at(3), dy) };
}

export type Picture = "film" | "still";

/**
 * What is shown now. Without motion always the still; a film only if it is there in time, and then
 * to the end, for a change of picture halfway would look like a mistake.
 */
export function pictureFor(
  before: Picture | undefined,
  { seconds, calm, ready }: { seconds: number; calm: boolean; ready: boolean },
): Picture {
  if (calm) return "still";
  if (before === "film") return "film";
  return ready && seconds <= LATEST ? "film" : "still";
}
