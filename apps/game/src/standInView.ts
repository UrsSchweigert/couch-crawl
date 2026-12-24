/** Tells a player that a bot plays their hero, for as long as it does, and how to get it back. */
export class StandInView {
  private readonly panel = document.querySelector<HTMLElement>("#stand-in")!;

  constructor(back: () => void) {
    const button = this.panel.querySelector("button")!;
    button.onclick = () => {
      // Or Space would press it again instead of attacking.
      button.blur();
      back();
    };
  }

  /** Once per drawn frame. */
  show(on: boolean): void {
    if (this.panel.hidden === on) this.panel.hidden = !on;
  }
}
