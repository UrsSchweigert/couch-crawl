/** The camp: three cards over the game, to be picked with a click or with 1, 2, 3. */
import { BOON_CARDS, boonList, boonText } from "./boonCards";

export interface CampState {
  boons: readonly number[];
  offer: readonly number[];
  /** Which card was taken; -1: none yet. */
  picked: number;
  seconds: number;
  /** A line of the story. */
  story: string;
}

export class CampView {
  private readonly panel = document.querySelector<HTMLElement>("#camp")!;
  private readonly story = this.panel.querySelector<HTMLElement>(".story")!;
  private readonly cards = this.panel.querySelector<HTMLElement>(".cards")!;
  private readonly note = this.panel.querySelector<HTMLElement>(".note")!;
  private shown = "";

  constructor(private readonly pick: (index: number) => void) {}

  /** Once per drawn frame; undefined while there is no camp. */
  show(state: CampState | undefined): void {
    this.panel.hidden = state === undefined;
    if (!state) return;
    const { boons, offer, picked, seconds, story } = state;
    if (this.story.textContent !== story) this.story.textContent = story;
    const wait = picked >= 0 || offer.length === 0 ? "Waiting for the others" : "Pick one";
    const held = boonList(boons);
    this.note.textContent = `${wait} (${seconds} s)${held ? `. You have: ${held}` : ""}`;
    const key = JSON.stringify([offer, picked]);
    if (key === this.shown) return;
    this.shown = key;
    this.cards.replaceChildren(
      ...offer.map((boon, i) => {
        const card = document.createElement("button");
        card.type = "button";
        card.disabled = picked >= 0;
        card.setAttribute("aria-pressed", String(i === picked));
        const name = document.createElement("b");
        name.textContent = `${i + 1}. ${BOON_CARDS[boon]?.name ?? ""}`;
        const text = document.createElement("span");
        text.textContent = boonText(boon, (boons[boon] ?? 0) - (i === picked ? 1 : 0));
        card.append(name, text);
        card.onclick = () => {
          card.blur();
          this.pick(i);
        };
        return card;
      }),
    );
  }
}
