/**
 * The run that the app for gamers keeps on the device, to go on at the very same moment
 * (docs/specs/solo-app.md, "Saving"). One at a time, in the browser's own storage: that is written
 * at once, while the app is being left. The world comes from packages/sim (moment.ts); beside it
 * stands only what the world does not know: the floor on which the run began, and once the party has
 * gone on below the King, how it stood when he fell.
 */
import { HeroClass } from "@couch-crawl/protocol";
import { Difficulty, RunResult, packWorld, unpackWorld, type World } from "@couch-crawl/sim";
import { Below } from "./below";
import { FLOORS, PHONE_CLASSES, USUAL, type PhoneChoice } from "./phoneChoice";
import { browser, forget, read } from "./profile";

export const RUN_STORE = "cc.run";

export interface SavedRun {
  /** With what it began. */
  choice: PhoneChoice;
  world: World;
  below: Below;
}

/** Everybody but the one who plays: in the app those are the healers. */
export const healersIn = (world: World): number[] =>
  world.heroes.flatMap((hero) => (hero && hero.slot !== 0 ? [hero.slot] : []));

/** "unreadable": there is one, but it is damaged or this version of the game cannot go on with it. */
export function savedRun(): SavedRun | "none" | "unreadable" {
  const text = read(browser, RUN_STORE);
  if (text === undefined) return "none";
  let saved: { floor?: unknown; world?: unknown; below?: unknown } | null;
  try {
    saved = JSON.parse(text) as typeof saved;
  } catch {
    return "unreadable";
  }
  const world = unpackWorld(saved?.world);
  const own = world?.heroes[0];
  if (!world || !own) return "unreadable";
  const begun = saved?.floor;
  const known = typeof begun === "number" && Number.isInteger(begun);
  return {
    choice: {
      heroClass: PHONE_CLASSES[Object.values(HeroClass).indexOf(own.heroClass)]!,
      healers: healersIn(world).length,
      floor: known && begun >= 1 && begun <= FLOORS ? begun : USUAL.floor,
      hard: world.difficulty === Difficulty.Normal,
    },
    world,
    below: Below.from(saved?.below),
  };
}

/** The run that "Continue" was tapped for, on its way from the start screen to the game. */
let chosen: SavedRun | undefined;
export const goOnWith = (run: SavedRun): void => void (chosen = run);
export function takeChosen(): SavedRun | undefined {
  const run = chosen;
  chosen = undefined;
  return run;
}

/** Saves the run that is being played. */
export class RunKeeper {
  /** The device did not take the last save. */
  failed = false;
  /** The run and floor of the last save by itself. */
  private at: string | undefined;

  /**
   * `floor`: where the run began, for playing again. `own`: the save on the device is of this run, as
   * when it goes on or once a save has worked; until then it is another one's, which stays.
   */
  constructor(
    private readonly floor: number,
    private own = false,
    private readonly below = new Below(),
  ) {}

  /** Nothing goes on any more. Not while the player is asked about the hall below the King. */
  private over(world: World): boolean {
    return world.result !== RunResult.None && !this.below.offered(world);
  }

  /** For the player, as long as the device takes no save. */
  get notice(): string {
    return this.failed ? "This run is not being saved: the device does not take it" : "";
  }

  /**
   * Once per drawn frame: saves on every new floor and when the King has fallen, and ends the save with
   * the run.
   */
  follow(world: World): void {
    const over = this.over(world);
    const at = over ? "over" : `${world.seed}:${world.room.level}:${world.result}`;
    if (at === this.at) return;
    this.at = at;
    if (over) {
      if (this.own) forget(browser, RUN_STORE);
      this.own = this.failed = false;
    }
    // Also right after a start: the first save far down takes the longest, and here nobody sees it.
    else this.save(world);
  }

  /** The moment between two ticks. False if the device did not take it; the save before then stays. */
  save(world: World): boolean {
    if (this.over(world)) return false;
    try {
      const { floor } = this;
      const saved = { floor, world: packWorld(world), below: this.below.packed(world) };
      browser().setItem(RUN_STORE, JSON.stringify(saved));
      this.own = true;
      this.failed = false;
    } catch {
      this.failed = true;
    }
    return !this.failed;
  }
}

/** The app goes to the background or is closed, a call or the control centre comes over it. */
export function whenLeft(then: () => void): void {
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") then();
  });
  window.addEventListener("pagehide", then);
  window.addEventListener("blur", then);
}
