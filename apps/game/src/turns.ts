/**
 * Whose turn it is next where all four bosses fight at once (docs/specs/foundry.md), for the bar that
 * lights up before. The clock of the hall (conductor.ts in packages/sim) is in no message: the page
 * follows it by what it sees, and every attack that begins puts it right again. No Phaser, so it is
 * tested in Node, against the real clock.
 */
import { BEATS, BOSSES, ENEMY_KINDS, EnemyState, isBoss } from "@couch-crawl/sim";

/** So long before its attack the next one is lit, in ticks: half a second. */
export const LIT_TICKS = 30;
/** As the hall begins (`FIRST_BEAT`). */
const FIRST_BEAT = 90;
/** A rush that follows the last one does so at once: after so many ticks on its feet none does. */
const RESTS = 9;
/** How long a boss stands still after a rush. */
const AFTER_RUSH = ENEMY_KINDS[3].recover;

const { Asleep, Dying, Walk, Recover, Windup, Cast, Charge } = EnemyState;

interface Seen {
  id: number;
  type: number;
  state: number;
}

/** What is remembered of a boss. */
interface Known {
  state: number;
  /** Rushes it has begun one after the other. */
  rushes: number;
  /** Ticks on its feet since the last thing it did. */
  walked: number;
  /** Ticks it still rests from a rush. */
  resting: number;
}

/** So many rushes make one turn: three of the Hog's. */
const rushesOf = (type: number): number =>
  BOSSES[type]!.cycle.filter(({ do: does }) => does === "rush").length;

export class TurnWatch {
  /** Ticks to the next beat; undefined while nobody knows, as for whoever comes in the middle. */
  private wait: number | undefined;
  /** Whose turn it is then: a place in the list of bosses. */
  private turn = 0;
  private tick = 0;
  private slept = false;
  /** By id. */
  private last = new Map<number, Known>();

  /**
   * Call once per drawn frame. `order`: the bosses of the arena. `stands`: the clock does, for the
   * bell that hangs or since nobody is in the arena. Gives back whose bar is lit, by `EnemyType`.
   */
  next(
    enemies: readonly Seen[],
    order: readonly number[],
    tick: number,
    stands: boolean,
  ): number | undefined {
    const up = enemies.filter(({ type, state }) => isBoss(type) && state !== Dying);
    const passed = Math.max(tick - this.tick, 0);
    this.tick = tick;
    if (order.length < 2 || up.length < 2 || up.some(({ state }) => state === Asleep)) {
      this.slept = up.length === order.length;
      this.wait = undefined;
      this.last.clear();
      return undefined;
    }
    if (this.slept) [this.slept, this.wait, this.turn] = [false, FIRST_BEAT, 0];
    if (this.wait !== undefined && !stands) this.wait -= passed;
    const began = this.began(up, stands ? 0 : passed, passed);
    if (began !== undefined) this.beat(order.indexOf(began), up.length);
    if (this.wait === undefined) return undefined;
    const boss = this.upNext(up, order);
    if (!boss) return undefined;
    // Whoever is still busy misses the beat, and is not waited for.
    if (this.wait <= 0 && !stands && !this.canBegin(boss)) {
      const late = this.wait;
      this.beat(order.indexOf(boss.type), up.length);
      this.wait += late;
      return undefined;
    }
    // Seen between two snapshots, a rest may seem a little longer than it is.
    const rests = this.last.get(boss.id)?.resting ?? 0;
    const soon = (boss.state === Recover && rests <= this.wait + 2) || boss.state === Walk;
    return this.wait <= LIT_TICKS && soon && !this.rushesOn(boss) ? boss.type : undefined;
  }

  /** The boss that has just begun an attack with a beat of its own. */
  private began(up: readonly Seen[], walked: number, passed: number): number | undefined {
    let found: number | undefined;
    const now = new Map<number, Known>();
    for (const boss of up) {
      const { id, type, state } = boss;
      const was = this.last.get(id);
      const begins = (state === Windup || state === Cast) && !!was && was.state !== state;
      const goesOn = begins && state === Windup && this.rushesOn(boss);
      if (begins && !goesOn) found = type;
      const rushes = was?.rushes ?? 0;
      now.set(id, {
        state,
        rushes: !begins ? rushes : state === Cast ? 0 : goesOn ? rushes + 1 : 1,
        walked: state === Walk ? (was?.walked ?? 0) + walked : 0,
        resting:
          state !== Recover
            ? 0
            : was?.state === Charge
              ? AFTER_RUSH
              : (was?.resting ?? passed) - passed,
      });
    }
    this.last = now;
    return found;
  }

  private beat(place: number, standing: number): void {
    this.turn = place + 1;
    this.wait = BEATS[standing] ?? FIRST_BEAT;
  }

  private upNext(up: readonly Seen[], order: readonly number[]): Seen | undefined {
    for (let i = 0; i < order.length; i++) {
      const boss = up.find(({ type }) => type === order[(this.turn + i) % order.length]);
      if (boss) return boss;
    }
    return undefined;
  }

  private canBegin(boss: Seen): boolean {
    return boss.state === Walk && !this.rushesOn(boss);
  }

  /** In the middle of its rushes: more of them follow without a beat. */
  private rushesOn({ id, type }: Seen): boolean {
    const { rushes = 0, walked = 0 } = this.last.get(id) ?? {};
    // With his ribbon the Hog leaves out the third.
    return rushes > 0 && rushes < rushesOf(type) && walked < RESTS;
  }
}
