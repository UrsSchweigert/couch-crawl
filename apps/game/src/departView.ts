/**
 * What everybody is told about the way to the last hall: the countdown until the whole party goes
 * down, and there the wait for computers that are still loading. docs/specs/run.md, "The way to the
 * last hall".
 */
export interface Departing {
  /** Seconds until the party goes down; 0: nobody has taken the stairs. */
  depart: number;
  /** Seconds the hall still waits at most; 0: it does not, or a camp is going on. */
  load: number;
}

export function departLine({ depart, load }: Departing): string {
  if (depart > 0) {
    return (
      "The whole party goes down to the last hall, or sooner if all are at the stairs. " +
      "What is not found by then, on this floor or above, is gone: there is no way back."
    );
  }
  return load > 0 ? "Waiting until the last hall is loaded for everybody, at most this long." : "";
}

export class DepartView {
  private readonly panel = document.querySelector<HTMLElement>("#depart")!;
  /** Not read aloud every second. */
  private readonly count = this.panel.querySelector<HTMLElement>("b")!;
  private readonly text = this.panel.querySelector<HTMLElement>("span")!;

  /** Once per drawn frame. */
  show(state: Departing): void {
    const line = departLine(state);
    this.panel.hidden = line === "";
    if (this.text.textContent !== line) this.text.textContent = line;
    const count = `${state.depart || state.load} s`;
    if (this.count.textContent !== count) this.count.textContent = count;
  }
}
