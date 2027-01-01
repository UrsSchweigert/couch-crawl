/**
 * What everybody is told about the way to a hall: the countdown until the whole party goes
 * down, and there, and on the first floor of the Foundry, the wait for computers that are still loading. docs/specs/run.md, "The way to the
 * last hall".
 */
import { CASTING_HALL, FINAL_FLOOR, inFoundry, isHall } from "@couch-crawl/sim";
import { hide, write } from "./onPage";

export interface Departing {
  /** Seconds until the party goes down; 0: nobody has taken the stairs. */
  depart: number;
  /** Seconds the hall still waits at most; 0: it does not, or a camp is going on. */
  load: number;
}

/** `level`: the floor the party is on. */
export function departLine({ depart, load }: Departing, level = FINAL_FLOOR): string {
  if (depart > 0 && inFoundry(level)) {
    return (
      "The whole party goes down to the Casting Hall, or sooner if all are at the stairs. " +
      "There is no way back."
    );
  }
  if (depart > 0) {
    return (
      "The whole party goes down to the last hall, or sooner if all are at the stairs. " +
      "What is not found by then, on this floor or above, is gone: there is no way back."
    );
  }
  const place =
    level === CASTING_HALL ? "the Casting Hall" : isHall(level) ? "the last hall" : "this floor";
  return load > 0 ? `Waiting until ${place} is loaded for everybody, at most this long.` : "";
}

export class DepartView {
  private readonly panel = document.querySelector<HTMLElement>("#depart")!;
  /** Not read aloud every second. */
  private readonly count = this.panel.querySelector<HTMLElement>("b")!;
  private readonly text = this.panel.querySelector<HTMLElement>("span")!;

  /** Once per drawn frame. */
  show(state: Departing, level: number | undefined): void {
    const line = departLine(state, level);
    hide(this.panel, line === "");
    write(this.text, line);
    const count = `${state.depart || state.load} s`;
    write(this.count, count);
  }
}
