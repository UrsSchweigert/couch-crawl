/**
 * The camp: three cards over the game, to be picked with a click or with 1, 2, 3. The merchant's
 * barrow under them is barrowView.ts. On a phone the first tap on a card only marks it and the second
 * takes it, as a thumb is quick to slip.
 */
import { boonList, boonName, boonText, campWords } from "./boonCards";
import { language } from "./language";
import { hide, write } from "./onPage";
import { TOUCH } from "./touch";

export interface CampState {
  boons: readonly number[];
  offer: readonly number[];
  /** Which card was taken; -1: none yet. */
  picked: number;
  /** Undefined: it lasts as long as one likes. */
  seconds: number | undefined;
  /** Wants nothing more from the merchant. */
  shopped: boolean;
  /** A line of the story. */
  story: string;
  /** What those the party has freed have left, in words. */
  gift: string;
}

export class CampView {
  private readonly panel = document.querySelector<HTMLElement>("#camp")!;
  private readonly title = this.panel.querySelector<HTMLElement>("h1")!;
  private readonly story = this.panel.querySelector<HTMLElement>(".story")!;
  private readonly gift = this.panel.querySelector<HTMLElement>(".gift")!;
  private readonly cards = this.panel.querySelector<HTMLElement>(".cards")!;
  private readonly note = this.panel.querySelector<HTMLElement>(".note")!;
  private shown = "";
  /** The card that a second tap takes; -1: none. */
  private marked = -1;

  constructor(private readonly pick: (index: number) => void) {}

  private offered = "";
  private mark(index: number): void {
    this.marked = index;
    [...this.cards.children].forEach((card, i) =>
      card.setAttribute("aria-pressed", String(i === index)),
    );
  }

  /** Once per drawn frame; undefined while there is no camp. */
  show(state: CampState | undefined): void {
    hide(this.panel, state === undefined);
    if (!state) return;
    const { boons, offer, picked, seconds, shopped, story, gift } = state;
    const words = campWords();
    write(this.title, words.title);
    write(this.story, story);
    write(this.gift, gift);
    hide(this.gift, gift === "");
    const chosen = picked >= 0 || offer.length === 0;
    // In a low window the cards then make room for the merchant.
    this.panel.classList.toggle("chosen", chosen);
    const then = shopped ? words.wait : TOUCH ? words.buyAlone : words.buy;
    const pick = TOUCH ? (this.marked < 0 ? words.look : words.take) : words.pick;
    const held = boonList(boons);
    const left = seconds === undefined ? "" : ` (${seconds} s)`;
    write(this.note, `${chosen ? then : pick}${left}${held && `. ${held}`}`);
    const cards = JSON.stringify([offer, picked]);
    if (cards !== this.offered) this.marked = -1;
    this.offered = cards;
    const key = JSON.stringify([cards, language()]);
    if (key === this.shown) return;
    this.shown = key;
    this.cards.replaceChildren(
      ...offer.map((boon, i) => {
        const card = document.createElement("button");
        card.type = "button";
        card.disabled = picked >= 0;
        card.setAttribute("aria-pressed", String(i === (picked < 0 ? this.marked : picked)));
        const name = document.createElement("b");
        name.textContent = (TOUCH ? "" : `${i + 1}. `) + boonName(boon);
        const text = document.createElement("span");
        text.textContent = boonText(boon, (boons[boon] ?? 0) - (i === picked ? 1 : 0));
        card.append(name, text);
        card.onclick = () => {
          card.blur();
          if (TOUCH && this.marked !== i) this.mark(i);
          else this.pick(i);
        };
        return card;
      }),
    );
  }
}
