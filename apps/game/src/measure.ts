/**
 * `?measure`: the game measures itself, for people who are no developers. Ten heroes fight a hundred
 * fiends on three floors, with the lights on and off, always the same fight. This is what happens and
 * when; measureView.ts shows it, main.ts draws the game. No DOM, so it is tested in Node.
 */
import { Button, HeroClass, MAX_PLAYERS } from "@couch-crawl/protocol";
import {
  CASTING_HALL,
  MAX_ENEMIES,
  TICK_RATE,
  addEnemy,
  addHero,
  catchUp,
  createWorld,
  generateFloor,
  fiendsAt,
  maxHealth,
  type HeroInput,
  type Point,
  type Room,
  type World,
} from "@couch-crawl/sim";
import { Frames, type Stretch } from "./frames";

/** The first floor, one where two places meet, and the one with the most art. */
const FLOORS = [1, 7, 9] as const;
/** The same floors on every computer. */
const SEED = 121;

export interface Part {
  floor: number;
  lit: boolean;
}
/** `lights`: false where the browser cannot draw them at all. */
export const parts = (lights = true): Part[] =>
  FLOORS.flatMap((floor) => (lights ? [true, false] : [false]).map((lit) => ({ floor, lit })));

/**
 * `?measure=hall`: the hall where all four bosses fight at once (docs/specs/foundry.md). Apart from
 * the others: few ever come there, so it says nothing about whether a computer is fit for the game.
 */
export const hallParts = (lights = true): Part[] =>
  parts(lights)
    .filter(({ floor }) => floor === FLOORS[0])
    .map((part) => ({ ...part, floor: CASTING_HALL }));

/** So long nothing may have loaded before a part counts. Longer than between two pages in art.ts. */
export const SETTLE_MS = 3000;
export const PART_MS = 16_000;
/** Then the art is not coming any more. */
export const PATIENCE_MS = 5 * 60_000;
/** What comes ahead for the floors beside is waited for this long at most, once a floor. */
export const AHEAD_MS = 60_000;
/** A computer that slept, not a slow frame. */
export const ASLEEP_MS = 10_000;

/** How long a part takes, in ms. */
export interface Times {
  /** So long nothing may have loaded before it counts. */
  settle: number;
  count: number;
  /** After it, for what would falsify the frame times. */
  after: number;
}
const TIMES: Times = { settle: SETTLE_MS, count: PART_MS, after: 0 };

/** Goes through the parts by the time of the frames. */
export class Run<P extends Part = Part> {
  readonly done: (P & Stretch)[] = [];
  /** How often a part had to begin again. */
  interruptions = 0;
  /**
   * Goes up whenever the settling starts afresh. The fight then has to begin anew, or it would
   * depend on how long the art took to load.
   */
  starts = 0;
  private ready = false;
  private here = false;
  private frames = new Frames();
  private quiet = 0;
  /** Of the time after the counting. */
  private past = 0;
  /** On this floor, all its parts together. */
  private waited = 0;

  constructor(
    readonly all: readonly P[],
    private readonly times: Times = TIMES,
  ) {}

  /** What to draw now; undefined once all is measured. */
  get part(): P | undefined {
    return this.all[this.done.length];
  }

  get stuck(): boolean {
    return this.waited > PATIENCE_MS && !this.here;
  }

  /** What the next frame is for. */
  get phase(): "settling" | "counting" | "after" {
    if (this.quiet < this.times.settle) return "settling";
    return this.frames.total < this.times.count ? "counting" : "after";
  }

  /** From 0 to 1. */
  get share(): number {
    return (this.done.length + Math.min(this.frames.total / this.times.count, 1)) / this.all.length;
  }

  /** What is left if nothing has to load any more. */
  get secondsLeft(): number {
    const left = this.all.length - this.done.length;
    if (!left) return 0;
    const { settle, count, after } = this.times;
    const settling = this.frames.count ? 0 : settle - this.quiet;
    const here = settling + count - this.frames.total + after - this.past;
    return Math.max(Math.ceil((here + (left - 1) * (settle + count + after)) / 1000), 0);
  }

  /** One frame. `here`: the floor's art is there. `loading`: some other art is on its way. */
  frame(ms: number, here: boolean, loading = false): void {
    const { part } = this;
    this.here = here;
    if (!part || this.stuck) return;
    if (ms > ASLEEP_MS) {
      this.again();
      return;
    }
    if (this.phase === "settling") {
      this.waited += ms;
      const ready = here && (!loading || this.waited > AHEAD_MS);
      if (ready && !this.ready) this.starts++;
      this.ready = ready;
      this.quiet = ready ? this.quiet + ms : 0;
      return;
    }
    if (this.phase === "counting") this.frames.add(ms);
    else this.past += ms;
    if (this.phase === "counting" || this.past < this.times.after) return;
    this.done.push({ ...part, sharp: true, frames: this.frames });
    if (this.part?.floor !== part.floor) this.waited = 0;
    this.begin();
  }

  /** The window was out of sight: this part begins again. */
  again(): void {
    if (!this.part) return;
    if (this.frames.count) this.interruptions++;
    this.begin();
  }

  private begin(): void {
    this.frames = new Frames();
    this.past = 0;
    this.quiet = 0;
    // The next frame that is ready starts it afresh.
    this.ready = false;
  }
}

/** Frame times in a session, kept apart by floor, lights and sharpness. */
export class SessionFrames {
  private readonly all = new Map<string, Stretch>();
  private quiet = 0;
  private last = "";

  get stretches(): Stretch[] {
    return [...this.all.values()];
  }

  /** What was not drawn is not slow. */
  again(): void {
    this.quiet = 0;
  }

  /** One frame. `ready`: the game runs, the floor is there. Says what it was counted for, if it was. */
  frame(
    ms: number,
    ready: boolean,
    floor: number,
    lit: boolean,
    sharp: boolean,
  ): Stretch | undefined {
    const key = `${floor} ${lit} ${sharp}`;
    // Counted a while after every change.
    if (key !== this.last || !ready || ms > ASLEEP_MS) this.quiet = 0;
    else this.quiet += ms;
    this.last = key;
    if (this.quiet < SETTLE_MS) return undefined;
    let stretch = this.all.get(key);
    if (!stretch) {
      stretch = { floor, lit, sharp, frames: new Frames() };
      this.all.set(key, stretch);
    }
    stretch.frames.add(ms);
    return stretch;
  }
}

/** Open cells that can be walked to from the start without opening a door, the nearest first. */
export function around(room: Room, count: number): Point[] {
  const { columns, rows, tile, solid, spawn } = room;
  const first = Math.floor(spawn.y / tile) * columns + Math.floor(spawn.x / tile);
  const found = [first];
  const seen = new Set(found);
  for (let i = 0; i < found.length && found.length < count; i++) {
    const cell = found[i]!;
    const [column, row] = [cell % columns, Math.floor(cell / columns)];
    for (const [c, r] of [
      [column + 1, row],
      [column - 1, row],
      [column, row + 1],
      [column, row - 1],
    ] as const) {
      const next = r * columns + c;
      if (c < 0 || r < 0 || c >= columns || r >= rows || solid[next] || seen.has(next)) continue;
      seen.add(next);
      found.push(next);
    }
  }
  return found.map((cell) => ({
    x: ((cell % columns) + 0.5) * tile,
    y: (Math.floor(cell / columns) + 0.5) * tile,
  }));
}

/** Percent of a fiend's health, so that no blow is its last. */
const TOUGH = 3000;
/** One in so many is an elite, which has a light of its own. */
const ELITE_EVERY = 14;

/**
 * A floor with ten heroes in the gear one has there, and a hundred of its own fiends about them; in
 * the hall of all four bosses these instead.
 */
export function measuredWorld(level: number): World {
  const world = createWorld(SEED, generateFloor(SEED, level));
  const classes = Object.values(HeroClass);
  for (let slot = 0; slot < MAX_PLAYERS; slot++) {
    addHero(world, slot, classes[slot % classes.length]);
    catchUp(world, world.heroes[slot]!);
  }
  const { arena } = world.room;
  if (level === CASTING_HALL && arena) {
    // They wake as the party is among them, and call their own fiends.
    world.spawnPacks = true;
    world.heroes.forEach((hero, slot) => {
      const angle = (slot * 2 * Math.PI) / MAX_PLAYERS;
      const out = arena.half / 2;
      Object.assign(hero!, {
        x: arena.x + Math.cos(angle) * out,
        y: arena.y + Math.sin(angle) * out,
      });
    });
    return world;
  }
  const places = around(world.room, MAX_ENEMIES);
  for (let i = 0; i < MAX_ENEMIES; i++) {
    const { x, y } = places[i % places.length]!;
    const types = [...new Set(([1, 2, 3] as const).flatMap((base) => fiendsAt(level, base)))];
    addEnemy(world, types[i % types.length]!, x, y, TOUGH, i % ELITE_EVERY === 0);
  }
  return world;
}

/** Ticks between two skills of a hero. */
const SKILL_EVERY = TICK_RATE;
const SKILLS = [Button.Skill1, Button.Skill2, Button.Skill3, Button.Skill4, Button.Skill5];

/** All walk in circles, strike all the time and use their skills in turn. */
export function measuredInputs({ tick, heroes }: World): Map<number, HeroInput> {
  const t = tick / TICK_RATE;
  return new Map(
    heroes.flatMap((hero, slot) => {
      if (!hero) return [];
      const turn = tick + slot * 7;
      const skill = turn % SKILL_EVERY === 0 ? SKILLS[(turn / SKILL_EVERY) % SKILLS.length]! : 0;
      return [
        [
          slot,
          {
            stickX: Math.cos(t + slot),
            stickY: Math.sin(t * 0.7 + slot * 2),
            buttons: Button.Attack | skill,
          },
        ],
      ];
    }),
  );
}

/** Hurt, but never beaten: the fight stays as large as it was. */
export function keepStanding({ heroes, enemies }: World): void {
  for (const hero of heroes) {
    if (hero && hero.health < maxHealth(hero) * 0.6) hero.health = maxHealth(hero);
  }
  for (const enemy of enemies) {
    if (enemy.health < enemy.maxHealth * 0.6) enemy.health = enemy.maxHealth;
  }
}
