/**
 * Below the King where one plays alone, as in the app (docs/specs/foundry.md, "The offer"): there is
 * no team to vote and no clock, one press decides. In a session the server does all of this.
 */
import {
  FINAL_FLOOR,
  RunResult,
  goDeeper,
  inFoundry,
  packRun,
  readKeptHero,
  resumeRun,
  saveRun,
  unpackRun,
  type SavedRun,
  type World,
} from "@couch-crawl/sim";

export class Below {
  /** The run whose player has had enough. */
  private ended: World | undefined;

  /**
   * `point`: the party as it stood when the King fell, or when it last took stairs down after that, to
   * try again from there.
   */
  constructor(private point?: SavedRun) {}

  /** The King is beaten, and it is still open whether the run goes on. */
  offered(world: World): boolean {
    const { result, room } = world;
    return result === RunResult.Won && room.level === FINAL_FLOOR && world !== this.ended;
  }

  go(world: World): void {
    if (!this.offered(world)) return;
    this.point = saveRun(world);
    goDeeper(world);
  }

  stay(world: World): void {
    this.ended = world;
  }

  /** Before every tick: on the way down from a floor of the Foundry the next one is where to go back to. */
  step(world: World): void {
    const { clearedTicks, travel, room } = world;
    if (clearedTicks === 1 && travel === 1 && inFoundry(room.level)) this.point = saveRun(world);
  }

  /** Everybody is down below the King: the floor where it can be tried again, or undefined. */
  returnTo({ result, room, seed }: World): number | undefined {
    const { point } = this;
    const below = result === RunResult.Wiped && (room.level ?? 0) > FINAL_FLOOR;
    return below && point?.world.seed === seed ? point.floor : undefined;
  }

  canReturn(world: World): boolean {
    return this.returnTo(world) !== undefined;
  }

  /** The way down once more, with whoever is there now. */
  again(world: World): World {
    const { point } = this;
    if (!point) return world;
    const party = world.heroes.flatMap((hero) =>
      hero ? [{ slot: hero.slot, heroClass: hero.heroClass, kept: point.heroes[hero.slot] }] : [],
    );
    return Object.assign(resumeRun(point, world, party), { patient: world.patient });
  }

  /** For the save on the device; undefined where this run has nothing of it. */
  packed({ seed }: World): object | undefined {
    const { point } = this;
    if (point?.world.seed !== seed) return undefined;
    return { run: packRun(point), heroes: point.heroes.map((hero) => hero ?? null) };
  }

  /** What `packed` made. Without it, or if it cannot be read, there is only one try. */
  static from(value: unknown): Below {
    const { run, heroes } = (value ?? {}) as { run?: unknown; heroes?: unknown };
    const point = unpackRun(run);
    if (!point || !Array.isArray(heroes)) return new Below();
    const kept = heroes.map((hero: unknown) => (hero ? readKeptHero(hero) : undefined));
    if (heroes.some((hero: unknown, i) => hero && !kept[i])) return new Below();
    return new Below({ ...point, heroes: kept });
  }
}
