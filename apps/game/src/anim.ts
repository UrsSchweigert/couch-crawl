/**
 * Which picture of a hero or fiend to show: clip, direction and frame, from what the snapshot
 * says and what was seen before. Nothing here changes the simulation. No Phaser.
 */
import {
  Action,
  DYING_TICKS,
  ENEMY_KINDS,
  EnemyState,
  EnemyType,
  SHOT_FUSE,
  baseOf,
  isBoss,
  type FiendType,
} from "@couch-crawl/sim";
import { type HeroFigure, inCoat } from "./pages";

/** Frames of every clip, as rendered (tools/art/manifest.json; a test keeps them equal). */
export const CLIPS = {
  warrior: { idle: 4, run: 8, swing: 8, down: 4 },
  cleric: { idle: 4, run: 8, swing: 8, down: 4 },
  ranger: { idle: 4, run: 8, swing: 8, down: 4 },
  battlemage: { idle: 4, run: 8, swing: 8, down: 4 },
  rogue: { idle: 4, run: 8, swing: 8, down: 4 },
  mudling: { walk: 8, attack: 8, die: 4 },
  puffcap: { walk: 8, attack: 8, die: 4 },
  boulderback: { walk: 8, attack: 8, charge: 4, die: 4 },
  bramblet: { walk: 8, attack: 8, die: 4 },
  bogbelly: { walk: 8, attack: 8, die: 4 },
  stumphorn: { walk: 8, attack: 8, charge: 4, die: 4 },
  frostling: { walk: 8, attack: 8, die: 4 },
  rimespitter: { walk: 8, attack: 8, die: 4 },
  snowroller: { walk: 8, attack: 8, charge: 4, die: 4 },
  hotbramblet: { walk: 8, attack: 8, die: 4 },
  hotbogbelly: { walk: 8, attack: 8, die: 4 },
  hotfrostling: { walk: 8, attack: 8, die: 4 },
  hotrimespitter: { walk: 8, attack: 8, die: 4 },
  hotsnowroller: { walk: 8, attack: 8, charge: 4, die: 4 },
} as const;
export type Figure = keyof typeof CLIPS;

export interface Pose {
  clip: string;
  /** 0 faces down the screen, each next one an eighth of a turn further through the right. */
  direction: number;
  index: number;
}

/** The sprite direction that looks along a screen direction. */
export function facing(screenX: number, screenY: number): number {
  const eighths = Math.round((Math.PI / 2 - Math.atan2(screenY, screenX)) / (Math.PI / 4));
  return ((eighths % 8) + 8) % 8;
}

export function frameName(figure: Figure, pose: Pose): string {
  const index = String(pose.index).padStart(2, "0");
  return `${figure}_${pose.clip}_${pose.direction}_${index}`;
}

/** The frame of a layer over a hero's figure in the same pose; `layer` is its page's name. */
export function layerFrame(layer: string, pose: Pose): string {
  return frameName(layer as Figure, pose);
}

/** World units covered by one round of the step cycle. */
const STRIDE: Record<Figure, number> = {
  warrior: 60,
  cleric: 60,
  ranger: 60,
  battlemage: 60,
  rogue: 60,
  mudling: 34,
  puffcap: 32,
  boulderback: 48,
  bramblet: 34,
  bogbelly: 32,
  stumphorn: 48,
  frostling: 34,
  rimespitter: 32,
  snowroller: 48,
  hotbramblet: 34,
  hotbogbelly: 32,
  hotfrostling: 34,
  hotrimespitter: 32,
  hotsnowroller: 48,
};
/**
 * The same for a hero: those on the large canvas (640 pixels) take shorter steps, which suit the
 * walking speed.
 */
export const heroStride = (canvas: number): number => (canvas > 320 ? 45 : STRIDE.warrior);
/** Longer jumps are a respawn or a new floor, not steps. */
const JUMP = 60;
/** Without a step for this long a figure stands: snapshots can repeat a position. */
const STILL_MS = 100;

/** What is remembered of a figure to tell whether, and how far, it has walked. */
export interface Steps {
  x: number;
  y: number;
  walked: number;
  movedAt: number;
}

export function newSteps(x: number, y: number): Steps {
  return { x, y, walked: 0, movedAt: -Infinity };
}

/** Takes in a new position. The frame of the walk, or undefined when standing. */
export function walk(
  steps: Steps,
  stride: number,
  x: number,
  y: number,
  now: number,
): number | undefined {
  const distance = Math.hypot(x - steps.x, y - steps.y);
  steps.x = x;
  steps.y = y;
  if (distance > 0.05 && distance < JUMP) {
    steps.walked += distance;
    steps.movedAt = now;
  }
  if (now - steps.movedAt > STILL_MS) return undefined;
  return Math.floor((steps.walked / stride) * 8) % 8;
}

/**
 * Milliseconds of each frame of a Swing: a short pull-back, four frames of strike, the
 * follow-through held for weight, two frames of recovery.
 */
const SWING_FRAMES = [35, 25, 25, 30, 45, 80, 70, 60];
export const SWING_MS = SWING_FRAMES.reduce((sum, ms) => sum + ms, 0);
/** From here on the blow is over: a hero who walks on breaks off the recovery. */
const RECOVERY_MS = 240;
/** The Big Sweep turns once round, the blade held out as in the middle of the strike. */
const SWEEP_MS = 200;
const SWEEP_FRAME = 3;

function swingFrame(since: number): number {
  let end = 0;
  const index = SWING_FRAMES.findIndex((ms) => since < (end += ms));
  return index < 0 ? SWING_FRAMES.length - 1 : index;
}

const IDLE_MS = 260;
const FALL_MS = 120;

export interface HeroMemory extends Steps {
  action: number;
  /** When the running blow started. */
  struckAt: number;
  /** When the hero went down, or undefined while up. */
  downAt: number | undefined;
  direction: number;
  /** The last way the hero was seen to move. */
  heading: number | undefined;
}

export function newHero(x: number, y: number): HeroMemory {
  return {
    ...newSteps(x, y),
    action: 0,
    struckAt: -Infinity,
    downAt: undefined,
    direction: 0,
    heading: undefined,
  };
}

export interface HeroNow {
  slot: number;
  x: number;
  y: number;
  action: number;
  health: number;
  /** Sprite direction of the aim. */
  aim: number;
  /** Sprite direction of the way the hero is moving, if the caller knows it moves. */
  heading?: number;
}

/** These are no blow and move no weapon. */
const QUIET: readonly number[] = [
  Action.None,
  Action.Dodge,
  Action.Taunt,
  Action.Stealth,
  Action.Brace,
  Action.Guardian,
  Action.Soot,
  Action.QuickHands,
];

/**
 * A Swing hits the moment it is pressed, so the picture pulls back for two screen frames only
 * and strikes. The sweep turns once round. A running hero faces where they run, a standing or striking one where they aim.
 */
export function heroPose(
  memory: HeroMemory,
  hero: HeroNow,
  now: number,
  figure: HeroFigure = "warrior",
  stride = STRIDE[figure],
): Pose {
  const step = walk(memory, stride, hero.x, hero.y, now);
  if (!QUIET.includes(hero.action) && hero.action !== memory.action) {
    memory.struckAt = now;
  }
  memory.action = hero.action;
  memory.heading = hero.heading ?? memory.heading;

  if (hero.health <= 0) {
    memory.downAt ??= now;
    const index = Math.min(Math.floor((now - memory.downAt) / FALL_MS), CLIPS[figure].down - 1);
    return { clip: "down", direction: memory.direction, index };
  }
  memory.downAt = undefined;

  const since = now - memory.struckAt;
  const walksOn = step !== undefined && since >= RECOVERY_MS;
  if (since < SWING_MS && !walksOn) {
    memory.direction = hero.aim;
    if (hero.action === Action.BigSweep && since < SWEEP_MS) {
      const direction = (hero.aim + Math.floor((since / SWEEP_MS) * 8)) % 8;
      return { clip: "swing", direction, index: SWEEP_FRAME };
    }
    return { clip: "swing", direction: hero.aim, index: swingFrame(since) };
  }
  if (step === undefined) memory.heading = hero.heading;
  if (step !== undefined) {
    memory.direction = memory.heading ?? hero.aim;
    return { clip: "run", direction: memory.direction, index: step };
  }
  memory.direction = hero.aim;
  const index = (Math.floor(now / IDLE_MS) + hero.slot) % CLIPS[figure].idle;
  return { clip: "idle", direction: hero.aim, index };
}

export interface EnemyMemory extends Steps {
  state: number;
  /** Tick on which this state was first seen. */
  since: number;
  /** How the last attack went before recovering: run its course, cut short, or a charge. */
  after: "strike" | "cut" | "charge" | undefined;
}

export function newEnemy(x: number, y: number): EnemyMemory {
  return { ...newSteps(x, y), state: EnemyState.Walk, since: 0, after: undefined };
}

const FIENDS: Record<number, Figure> = {
  [EnemyType.Mudling]: "mudling",
  [EnemyType.Puffcap]: "puffcap",
  [EnemyType.Boulderback]: "boulderback",
  [EnemyType.Bramblet]: "bramblet",
  [EnemyType.Bogbelly]: "bogbelly",
  [EnemyType.Stumphorn]: "stumphorn",
  [EnemyType.Frostling]: "frostling",
  [EnemyType.RimeSpitter]: "rimespitter",
  [EnemyType.Snowroller]: "snowroller",
};

/** Which fiend of the Crypt lends a type its voice, and moves as it does. */
export const voiceOf = (type: number): number => {
  if (isBoss(type)) return type === EnemyType.Morel ? EnemyType.Puffcap : EnemyType.Boulderback;
  return type === EnemyType.Dummy ? type : baseOf(type as FiendType);
};

/** How it looks on a floor: in the Foundry some wear another coat (pages.ts). */
export function fiend(type: number, level?: number): Figure | undefined {
  const figure = FIENDS[isBoss(type) ? voiceOf(type) : type];
  return figure && inCoat(type, level) ? (`hot${figure}` as Figure) : figure;
}

/** Ticks after the hit at which each strike and settle frame of an attack ends. */
const STRIKE_ENDS = [6, 12, 20, 32];

/**
 * The windup raises early and holds, so that the strike falls on the hit; the strike and the
 * settling play during the recovery.
 */
export function enemyPose(
  memory: EnemyMemory,
  enemy: { type: number; x: number; y: number; state: number },
  direction: number,
  tick: number,
  now: number,
): Pose {
  const figure = fiend(enemy.type) ?? "mudling";
  const step = walk(memory, STRIDE[figure], enemy.x, enemy.y, now);
  const windup = ENEMY_KINDS[enemy.type as FiendType]?.windup ?? SHOT_FUSE;
  if (enemy.state !== memory.state) {
    if (enemy.state === EnemyState.Recover) {
      if (memory.state === EnemyState.Charge) memory.after = "charge";
      else if (memory.state !== EnemyState.Windup) memory.after = undefined;
      else memory.after = tick - memory.since >= windup * 0.75 ? "strike" : "cut";
    }
    memory.state = enemy.state;
    memory.since = tick;
  }
  const ticks = tick - memory.since;
  const pose = (clip: string, index: number): Pose => ({ clip, direction, index });

  switch (enemy.state) {
    case EnemyState.Dying:
      return pose("die", Math.min(Math.floor((ticks * 4) / DYING_TICKS), 3));
    case EnemyState.Cast:
    case EnemyState.Windup: {
      const share = ticks / windup;
      return pose("attack", share < 0.15 ? 0 : share < 0.35 ? 1 : share < 0.85 ? 2 : 3);
    }
    case EnemyState.Charge:
      return pose("charge", Math.floor(ticks / 4) % CLIPS.boulderback.charge);
    case EnemyState.Recover: {
      // A Boulderback stands dazed after its charge, swaying.
      if (memory.after === "charge") {
        if (ticks < 10) return pose("attack", 4);
        if (ticks < 20) return pose("attack", 5);
        return pose("attack", 6 + (Math.floor(ticks / 15) % 2));
      }
      const stage = STRIKE_ENDS.findIndex((end) => ticks < end);
      if (memory.after === "strike" && stage >= 0) return pose("attack", 4 + stage);
      return pose("walk", 0);
    }
    case EnemyState.Spawning:
      return pose("walk", 0);
    default:
      return pose("walk", step ?? 0);
  }
}
