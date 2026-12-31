/**
 * The rules of the Casting Hall that keep it readable (docs/specs/foundry.md), looked at after every
 * tick of a fight: by the test of whole fights and by `bosses.ts --floor 13`.
 */
import {
  CHARGE_STEP,
  DODGE_COST,
  DODGE_STEP,
  DODGE_TICKS,
  EnemyState,
  EnemyType,
  HERO_RADIUS,
  HERO_SPEED,
  MOST_CIRCLES,
  SHOT_RADIUS,
  TICK_RATE,
  chargeOf,
  collide,
  heroSpeed,
  isBoss,
  isRing,
  standing,
  type Enemy,
  type Hero,
  type Point,
  type World,
} from "@couch-crawl/sim";

export interface HallCount {
  /** Every breach, in words. */
  broken: string[];
  /** Warnings, and those as which began every hero standing had safe ground to get to in time. */
  asked: number;
  safe: number;
  /** The same without a dodge, for whoever only walks. */
  walked: number;
  /** The least part of the arena without red, in percent. */
  leastFree: number;
}

/** What people need to see a warning before they walk. */
const SEEN_TICKS = 15;
/** The arena is looked at in squares of this size. */
const SQUARE = 20;
const FAR = 200;

interface Red {
  name: string;
  covers: (at: Point, margin: number) => boolean;
  /** Ticks until it hurts. */
  left: number;
}

/** How far a dodge takes this hero, who may have none ready or not enough to pay for it. */
const dodgeOf = ({ dodgeCooldown, resource }: Hero): number =>
  dodgeCooldown === 0 && resource >= DODGE_COST ? DODGE_STEP * DODGE_TICKS : 0;

const { Windup, Charge } = EnemyState;
const rushes = (e: Enemy): boolean => e.state === Windup || e.state === Charge;

function redShapes(world: World): Red[] {
  const circles = world.shots
    .filter((shot) => !shot.bell)
    .map((shot): Red => ({
      name: `shot ${shot.id}`,
      covers: (at, margin) =>
        Math.hypot(at.x - shot.x, at.y - shot.y) <= (shot.radius ?? SHOT_RADIUS) + margin,
      left: shot.fuse,
    }));
  const lanes = standing(world)
    .filter(rushes)
    .map((enemy): Red => {
      const { side, ticks } = chargeOf(enemy.type);
      const waits = enemy.state === Windup;
      const reach = (waits ? ticks : enemy.stateTicks) * CHARGE_STEP + side;
      return {
        name: `rush ${enemy.id}`,
        covers: (at, margin) => {
          const [dx, dy] = [at.x - enemy.x, at.y - enemy.y];
          const along = dx * enemy.facingX + dy * enemy.facingY;
          const across = Math.abs(dy * enemy.facingX - dx * enemy.facingY);
          return along >= -side - margin && along <= reach + margin && across <= side + margin;
        },
        left: waits ? enemy.stateTicks : 0,
      };
    });
  return [...circles, ...lanes];
}

export class HallWatch {
  readonly count: HallCount = { broken: [], asked: 0, safe: 0, walked: 0, leastFree: 100 };
  private seen = new Set<string>();

  constructor(private readonly world: World) {}

  /** After a tick. */
  look(): void {
    const { world } = this;
    this.rules();
    const red = redShapes(world);
    const fresh = red.filter(({ name }) => !this.seen.has(name));
    this.seen = new Set(red.map(({ name }) => name));
    if (fresh.length > 0) this.warned(red, fresh);
  }

  private rules(): void {
    const { world } = this;
    const { shots, enemies, tick } = world;
    const broken = (what: string): void => void this.count.broken.push(`tick ${tick}: ${what}`);
    const bosses = standing(world);
    if (shots.filter(isRing).length > 1) broken("two rings");
    if (shots.length > MOST_CIRCLES) broken(`${shots.length} circles`);
    if (shots.some((s) => s.bell) && (shots.length > 1 || bosses.some(rushes))) {
      broken("the bell is not alone");
    }
    const heroes = world.heroes.filter(Boolean).length;
    const fiends = enemies.filter((e) => !isBoss(e.type) && e.health > 0);
    if (fiends.some((e) => e.type !== EnemyType.Bramblet)) broken("a stranger");
    if (fiends.length > Math.min(3 + 2 * heroes, 16)) broken("too many fiends");
    for (const a of bosses) {
      for (const b of bosses) {
        const room = Math.hypot(a.x - b.x, a.y - b.y) - a.radius - b.radius;
        if (a.id < b.id && room < -1e-6) broken(`${a.type} stands in ${b.type}`);
      }
    }
  }

  /** A new warning: is there somewhere to go for everybody, and how much of the floor is red. */
  private warned(red: readonly Red[], fresh: readonly Red[]): void {
    const { world, count } = this;
    const up = world.heroes.filter((h): h is Hero => !!h && h.health > 0);
    count.asked++;
    if (up.every((hero) => this.canGetAway(hero, red, fresh, 0))) count.walked++;
    if (up.every((hero) => this.canGetAway(hero, red, fresh, dodgeOf(hero)))) count.safe++;
    const { x, y, half } = world.room.arena!;
    let [free, all] = [0, 0];
    for (let dx = SQUARE / 2 - half; dx < half; dx += SQUARE) {
      for (let dy = SQUARE / 2 - half; dy < half; dy += SQUARE) {
        all++;
        if (!red.some(({ covers }) => covers({ x: x + dx, y: y + dy }, 0))) free++;
      }
    }
    count.leastFree = Math.min(count.leastFree, (100 * free) / all);
  }

  /** Whoever stands in what began earlier had their time then: only what is new is asked about. */
  private canGetAway(
    hero: Hero,
    red: readonly Red[],
    fresh: readonly Red[],
    dodge: number,
  ): boolean {
    const over = fresh.filter(({ covers }) => covers(hero, 0));
    if (over.length === 0) return true;
    const time = Math.min(...over.map(({ left }) => left)) - SEEN_TICKS;
    const reach = dodge + (time * HERO_SPEED * heroSpeed(hero)) / 100 / TICK_RATE;
    for (let far = 4; far <= Math.min(reach, FAR); far += 4) {
      for (let i = 0; i < 32; i++) {
        const angle = (i * Math.PI) / 16;
        const at = { x: hero.x + Math.cos(angle) * far, y: hero.y + Math.sin(angle) * far };
        const wall = collide(this.world.room, at.x, at.y, HERO_RADIUS);
        if (Math.hypot(wall.x - at.x, wall.y - at.y) > 0.01) continue;
        if (!red.some(({ covers }) => covers(at, 1))) return true;
      }
    }
    return false;
  }
}
