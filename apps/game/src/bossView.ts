/** The name, the health and the one line of a boss fight, over the game. */
import type { BossPanel } from "./bossText";
import { language } from "./language";
import { hide, style, write } from "./onPage";

export class BossView {
  private readonly panel = document.querySelector<HTMLElement>("#boss")!;
  private readonly name = this.panel.querySelector<HTMLElement>("b")!;
  private readonly bar = this.panel.querySelector<HTMLElement>("i")!;
  private readonly line = this.panel.querySelector<HTMLElement>("p")!;

  /** Once per drawn frame. */
  show(state: BossPanel | undefined): void {
    hide(this.panel, state === undefined);
    if (!state) return;
    write(this.name, state.name);
    style(this.bar, "width", `${Math.round(state.health * 1000) / 10}%`);
    this.panel.classList.toggle("shielded", state.shielded);
    write(this.line, state.line);
    this.line.lang = state.secrets ? language() : "en";
    hide(this.line, state.line === "");
  }
}
