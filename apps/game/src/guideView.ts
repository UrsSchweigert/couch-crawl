/** On the surface, on the right: what each class can do. The own one is open. */
import { HeroClass, type HeroClassValue } from "@couch-crawl/protocol";
import { classGuide } from "./classGuide";
import { iconImage } from "./effectsIcons";
import { LOOKS } from "./hudState";
import { keyMap } from "./keymap";
import { hide } from "./onPage";

const ALL = Object.values(HeroClass);

export class GuideView {
  private readonly panel = document.querySelector<HTMLElement>("#guide")!;
  private readonly reopen = document.querySelector<HTMLButtonElement>("#guide-open")!;
  private cards = ALL.map(card);
  private shown: HeroClassValue | undefined;
  /** Undefined until the player says so: open where there is room for it. */
  private wanted: boolean | undefined;
  private roomy = true;

  constructor() {
    keyMap.onChange(() => {
      this.cards = ALL.map(card);
      this.deal();
    });
    for (const button of [this.panel.querySelector("button")!, this.reopen]) {
      button.onclick = () => {
        this.toggle();
        button.blur();
      };
    }
  }

  get visible(): boolean {
    return this.wanted ?? this.roomy;
  }

  /** Whether it is on the page now, which it is on the surface only. */
  get open(): boolean {
    return !this.panel.hidden;
  }

  toggle(): void {
    this.wanted = !this.visible;
    this.reveal();
  }

  /** Whether there is room for it, beside the play area or on a large one. */
  fit(roomy: boolean): void {
    this.roomy = roomy;
    this.reveal();
  }

  private reveal(): void {
    hide(this.panel, this.shown === undefined || !this.visible);
    hide(this.reopen, this.shown === undefined || this.visible);
  }

  /** Once per drawn frame: the own class on the surface, else undefined. */
  show(heroClass: HeroClassValue | undefined): void {
    if (heroClass === this.shown) return;
    this.shown = heroClass;
    this.reveal();
    this.deal();
  }

  private deal(): void {
    if (this.shown === undefined) return;
    const own = ALL.indexOf(this.shown);
    const others = this.cards.filter((_, i) => i !== own);
    this.panel.querySelector(".cards")!.replaceChildren(this.cards[own]!, ...others);
    this.cards.forEach((element, i) => (element.open = i === own));
  }
}

function card(heroClass: HeroClassValue): HTMLDetailsElement {
  const look = LOOKS[heroClass];
  const element = document.createElement("details");
  const summary = document.createElement("summary");
  const name = document.createElement("b");
  name.textContent = look.name;
  summary.append(name, ` ${look.role}`);
  // Space belongs to the game, not to the card clicked last.
  summary.onclick = () => summary.blur();
  const rows = classGuide(heroClass).map((row) => {
    const line = document.createElement("div");
    line.className = "row";
    const text = document.createElement("span");
    const title = document.createElement("b");
    title.textContent = `${row.name} (${row.key})`;
    text.append(title, ` ${row.text}`);
    line.append(row.icon ? iconImage(row.icon) : document.createElement("span"), text);
    return line;
  });
  element.append(summary, ...rows);
  return element;
}
