/**
 * Which boss has thrown a circle, where several fight together (docs/specs/foundry.md). The snapshot
 * does not say it, but whoever throws stands in its cast as the circle appears, the last one to begin
 * where two do, and every boss has radii of its own. No Phaser, so it is tested in Node.
 */
import { BOSSES, EnemyState, EnemyType, HAMMER_RADIUS, SHOT_RADIUS } from "@couch-crawl/sim";

interface Seen {
  id: number;
  type: number;
  state: number;
}

/** Whether this boss throws circles of that size, its kinder ones included. */
const throws = (type: number, radius: number): boolean =>
  (type === EnemyType.King && radius === HAMMER_RADIUS) ||
  !!BOSSES[type]?.cycle.some(
    ({ do: does, radius: usual, kinder }) =>
      (does === "ring" || does === "circles") && [usual, kinder?.radius].includes(radius),
  );

export class Throwers {
  /** By id: how many casts had begun when this one's last did, and the state it was in. */
  private casts = new Map<number, { state: number; begun: number }>();
  private begun = 0;
  /** By the id of the circle: its boss, by `EnemyType`. */
  private known = new Map<number, number>();

  /**
   * Call once per drawn frame: who has thrown each of these. One that is not in it is by nobody here.
   */
  of(
    shots: readonly { id: number; radius?: number }[],
    enemies: readonly Seen[],
  ): ReadonlyMap<number, number> {
    const bosses = enemies.filter(
      ({ type, state }) => type in BOSSES && state !== EnemyState.Dying,
    );
    const casts = new Map<number, { state: number; begun: number }>();
    for (const { id, state } of bosses) {
      const was = this.casts.get(id);
      const begins = state === EnemyState.Cast && was?.state !== state;
      casts.set(id, { state, begun: begins ? ++this.begun : (was?.begun ?? 0) });
    }
    this.casts = casts;
    const known = new Map<number, number>();
    for (const { id, radius = SHOT_RADIUS } of shots) {
      const last = (all: readonly Seen[]): number | undefined =>
        all
          .filter(({ type }) => throws(type, radius))
          .sort((a, b) => casts.get(b.id)!.begun - casts.get(a.id)!.begun)[0]?.type;
      const boss =
        this.known.get(id) ??
        last(bosses.filter(({ state }) => state === EnemyState.Cast)) ??
        // Seen late, or its cast was cut short: still by its size.
        last(bosses);
      if (boss !== undefined) known.set(id, boss);
    }
    this.known = known;
    return known;
  }
}
