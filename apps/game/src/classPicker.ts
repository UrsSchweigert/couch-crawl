/** The choice of a class: on the join screen, and beside the game while on the surface. */
import { HeroClass, isHeroClass, type HeroClassValue } from "@couch-crawl/protocol";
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
  private readonly buttons: HTMLButtonElement[];
  private shown: HeroClassValue | undefined;

  constructor(choose: (heroClass: HeroClassValue) => void) {
    this.buttons = ALL.map((c) => {
      const button = document.createElement("button");
      const name = document.createElement("b");
      name.textContent = LOOKS[c].name;
      button.append(name, document.createElement("br"), LOOKS[c].role);
      button.type = "button";
      button.onclick = () => {
        choose(c);
        // The keys belong to the game again.
        button.blur();
      };
      return button;
    });
    this.panel.querySelector("div")!.replaceChildren(...this.buttons);
  }

  /** Once per drawn frame: the own class while it can be changed, else undefined. */
  show(heroClass: HeroClassValue | undefined): void {
    if (heroClass === this.shown) return;
    this.shown = heroClass;
    this.panel.hidden = heroClass === undefined;
    this.buttons.forEach((button, i) =>
      button.setAttribute("aria-pressed", String(ALL[i] === heroClass)),
    );
  }
}
