/**
 * Tells a player that a bot plays their hero, for as long as it does, and how to get it back; and
 * before that, that one is about to, because somebody is down and nobody standing does anything.
 */
export class StandInView {
  private readonly panel = document.querySelector<HTMLElement>("#stand-in")!;
  private readonly warning = document.querySelector<HTMLElement>("#idle")!;
  private readonly seconds = this.warning.querySelector("b")!;

  constructor(back: () => void) {
    for (const panel of [this.panel, this.warning]) {
      const button = panel.querySelector("button")!;
      button.onclick = () => {
        // Or Space would press it again instead of attacking.
        button.blur();
        back();
      };
    }
  }

  /** Once per drawn frame. */
  show(on: boolean): void {
    if (this.panel.hidden === on) this.panel.hidden = !on;
  }

  /** Once per drawn frame: the seconds that are left, or undefined without a warning. */
  warn(left: number | undefined): void {
    const on = left !== undefined;
    if (on && this.seconds.textContent !== `${left}`) this.seconds.textContent = `${left}`;
    if (this.warning.hidden === on) this.warning.hidden = !on;
  }
}
