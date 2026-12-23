/** The line everybody sees when the team lead's divine intervention has weakened a boss. */
import { BOSSES, INTERVENTION_PERCENT } from "@couch-crawl/sim";

const SHOWN_MS = 8000;

export const mercyLine = (boss: number): string =>
  `Divine intervention! ${BOSSES[boss]?.name ?? "The boss"} loses ${INTERVENTION_PERCENT}% of its full strength.`;

export class MercyView {
  private readonly panel = document.querySelector<HTMLElement>("#mercy")!;
  private timer: ReturnType<typeof setTimeout> | undefined;

  show(boss: number): void {
    clearTimeout(this.timer);
    this.panel.textContent = mercyLine(boss);
    this.panel.hidden = false;
    this.timer = setTimeout(() => (this.panel.hidden = true), SHOWN_MS);
  }
}
