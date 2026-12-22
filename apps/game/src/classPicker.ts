/** The choice of a class: on the join screen, and beside the game while on the surface. */
import { HeroClass, isHeroClass, type HeroClassValue } from "@couch-crawl/protocol";
import { classGuide } from "./classGuide";
import { iconImage } from "./effectsIcons";
import { LOOKS } from "./hudState";

const ALL = Object.values(HeroClass);

/** The class after this one, for the key. */
export const nextClass = (heroClass: HeroClassValue): HeroClassValue =>
  ALL[(ALL.indexOf(heroClass) + 1) % ALL.length]!;

/** Fills the join form with its choices. The first, chosen, leaves it to the server. */
export function mountClassChoice(field: HTMLElement): () => HeroClassValue | undefined {
  const option = (value: string, name: string, role: string): HTMLElement => {
    const label = document.createElement("label");
    const input = document.createElement("input");
    Object.assign(input, { type: "radio", name: "class", value, checked: value === "" });
    const title = document.createElement("b");
    title.textContent = name;
    label.append(input, title, ` ${role}`);
    return label;
  };
  field.replaceChildren(
    option("", "Whatever the party needs", ""),
    ...ALL.map((c) => option(String(c), LOOKS[c].name, LOOKS[c].role)),
  );
  return () => {
    const value = field.querySelector<HTMLInputElement>("input:checked")?.value;
    const chosen = value ? Number(value) : undefined;
    return isHeroClass(chosen) ? chosen : undefined;
  };
}

export class ClassPicker {
  private readonly panel = document.querySelector<HTMLElement>("#classes")!;
  private readonly reopen = document.querySelector<HTMLButtonElement>("#classes-open")!;
  private readonly auto = this.panel.querySelector<HTMLButtonElement>(".auto")!;
  private readonly cards: HTMLDetailsElement[];
  private readonly picks: HTMLButtonElement[];
  private shown: HeroClassValue | undefined;
  private open = true;

  constructor(choose: (heroClass: HeroClassValue) => void, toggleAuto: () => void) {
    this.picks = ALL.map((c) =>
      button(`Play as ${LOOKS[c].name}`, () => {
        choose(c);
      }),
    );
    this.cards = ALL.map((c, i) => this.card(c, this.picks[i]!));
    const close = this.panel.querySelector<HTMLButtonElement>(".close")!;
    wire(close, () => this.toggle());
    wire(this.reopen, () => this.toggle());
    wire(this.auto, toggleAuto);
  }

  private card(heroClass: HeroClassValue, pick: HTMLButtonElement): HTMLDetailsElement {
    const look = LOOKS[heroClass];
    const card = document.createElement("details");
    const summary = document.createElement("summary");
    const name = document.createElement("b");
    name.textContent = look.name;
    summary.append(name, ` ${look.role}`);
    // Space belongs to the game, not to the card clicked last.
    summary.onclick = () => summary.blur();
    const rows = classGuide(heroClass).map((row) => {
      const line = document.createElement("div");
      line.className = "row";
      const picture = row.icon ? iconImage(row.icon) : document.createElement("span");
      const text = document.createElement("span");
      const title = document.createElement("b");
      title.textContent = `${row.name} (${row.key})`;
      text.append(title, ` ${row.text}`);
      line.append(picture, text);
      return line;
    });
    card.append(summary, ...rows, pick);
    return card;
  }

  toggle(): void {
    this.open = !this.open;
    this.reveal();
  }

  private reveal(): void {
    this.panel.hidden = this.shown === undefined || !this.open;
    this.reopen.hidden = this.shown === undefined || this.open;
  }

  /** Once per drawn frame: the own class while it can be changed, else undefined. */
  show(heroClass: HeroClassValue | undefined, auto: boolean): void {
    const label = autoLabel(auto);
    if (this.auto.textContent !== label) this.auto.textContent = label;
    if (heroClass === this.shown) return;
    this.shown = heroClass;
    this.reveal();
    if (heroClass === undefined) return;
    // The own class first and open, the others one click away.
    const own = ALL.indexOf(heroClass);
    const others = this.cards.filter((_, i) => i !== own);
    this.panel.querySelector(".cards")!.replaceChildren(this.cards[own]!, ...others);
    this.cards.forEach((card, i) => (card.open = i === own));
    this.picks.forEach((pick, i) => (pick.hidden = i === own));
  }
}

export const autoLabel = (auto: boolean): string => `Auto-attack: ${auto ? "on" : "off"} (F)`;

/** After a click the keys belong to the game again. */
function wire(element: HTMLButtonElement, action: () => void): void {
  element.onclick = () => {
    action();
    element.blur();
  };
}

function button(text: string, action: () => void): HTMLButtonElement {
  const element = document.createElement("button");
  element.type = "button";
  element.textContent = text;
  wire(element, action);
  return element;
}
