/** On the surface, on the left: the own name, class and colour. */
import {
  HeroClass,
  MAX_NAME_LENGTH,
  PLAYER_COLORS,
  cleanName,
  type HeroClassValue,
} from "@couch-crawl/protocol";
import { LOOKS } from "./hudState";
import { colorName, cssColor } from "./playerColors";
import { hide } from "./onPage";

const ALL = Object.values(HeroClass);

export interface Self {
  name: string;
  heroClass: HeroClassValue;
  color: number;
}

export class HeroPanel {
  private readonly panel = document.querySelector<HTMLElement>("#hero")!;
  private readonly input = this.panel.querySelector("input")!;
  private readonly classes: HTMLButtonElement[];
  private readonly colors: HTMLButtonElement[];
  private shown = "";

  constructor(
    rename: (name: string) => void,
    chooseClass: (heroClass: HeroClassValue) => void,
    chooseColor: (color: number) => void,
  ) {
    this.input.maxLength = MAX_NAME_LENGTH;
    this.input.onkeydown = (event) => {
      if (event.key === "Enter") this.input.blur();
    };
    this.input.onchange = () => rename(cleanName(this.input.value));
    const button = (action: () => void): HTMLButtonElement => {
      const element = document.createElement("button");
      element.type = "button";
      element.onclick = () => {
        action();
        // The keys belong to the game again.
        element.blur();
      };
      return element;
    };
    this.classes = ALL.map((c) => {
      const element = button(() => chooseClass(c));
      const name = document.createElement("b");
      name.textContent = LOOKS[c].name;
      element.append(name, document.createElement("br"), LOOKS[c].role);
      return element;
    });
    this.colors = PLAYER_COLORS.map((color, i) => {
      const element = button(() => chooseColor(i));
      element.style.background = cssColor(color);
      return element;
    });
    this.panel.querySelector(".classes")!.replaceChildren(...this.classes);
    this.panel.querySelector(".colors")!.replaceChildren(...this.colors);
  }

  /** Once per drawn frame; undefined below the surface. `taken`: whose each other colour is. */
  show(self: Self | undefined, taken: ReadonlyMap<number, string>): void {
    const key = JSON.stringify([self, ...taken]);
    if (key === this.shown) return;
    this.shown = key;
    hide(this.panel, self === undefined);
    if (!self) return;
    // Not while somebody is typing.
    if (document.activeElement !== this.input) this.input.value = self.name;
    this.classes.forEach((element, i) =>
      element.setAttribute("aria-pressed", String(ALL[i] === self.heroClass)),
    );
    this.colors.forEach((element, i) => {
      const who = i === self.color ? undefined : taken.get(i);
      const label = who === undefined ? colorName(i) : `${colorName(i)}, taken by ${who}`;
      element.disabled = who !== undefined;
      element.textContent = who === undefined ? "" : "✕";
      element.title = label;
      element.setAttribute("aria-label", label);
      element.setAttribute("aria-pressed", String(i === self.color));
    });
  }
}
