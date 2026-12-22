/** The name, the health and the one line of a boss fight, over the game. */
import type { BossPanel } from "./bossText";

export class BossView {
  private readonly panel = document.querySelector<HTMLElement>("#boss")!;
  private readonly name = this.panel.querySelector<HTMLElement>("b")!;
  private readonly bar = this.panel.querySelector<HTMLElement>("i")!;
  private readonly line = this.panel.querySelector<HTMLElement>("p")!;

  /** Once per drawn frame. */
  show(state: BossPanel | undefined): void {
    this.panel.hidden = state === undefined;
    if (!state) return;
    this.name.textContent = state.name;
    this.bar.style.width = `${Math.round(state.health * 1000) / 10}%`;
    this.panel.classList.toggle("shielded", state.shielded);
    this.line.textContent = state.line;
    this.line.hidden = state.line === "";
  }
}
