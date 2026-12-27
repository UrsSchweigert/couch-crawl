/** The card over the skills: what is wrong, what to do about it, and a bar for the time. */
import type { Plight, PlightCard } from "./plight";
import { iconSvg } from "./plightIcons";
import { hide, write } from "./onPage";

export class PlightCardView {
  private readonly card = document.querySelector<HTMLElement>("#plight")!;
  private readonly picture = this.card.querySelector<HTMLElement>("span")!;
  private readonly text = this.card.querySelector<HTMLElement>("b")!;
  private readonly bar = this.card.querySelector<HTMLElement>("div")!;
  private readonly fill = this.card.querySelector<HTMLElement>("i")!;
  private shown: Plight | undefined;

  /** Once per drawn frame. */
  show(card: PlightCard | undefined): void {
    hide(this.card, !card);
    if (!card) return;
    if (card.plight !== this.shown) {
      this.shown = card.plight;
      this.picture.innerHTML = iconSvg(card.plight);
    }
    // Written only when it changes: the text is read out.
    write(this.text, card.text);
    hide(this.bar, card.share === undefined);
    this.fill.style.width = `${(card.share ?? 0) * 100}%`;
  }

  /** Its upper edge in the window, while it is there. */
  get top(): number | undefined {
    return this.card.hidden ? undefined : this.card.getBoundingClientRect().top;
  }
}
