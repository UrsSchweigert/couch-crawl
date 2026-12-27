/** The corner with the name of the place and the goal below it, and the own gold and gear. */
import { RARITY_COLORS, rarityName, slotName } from "./gearText";
import { language } from "./language";
import { cssColor } from "./playerColors";
import { hide, write } from "./onPage";

const capital = (word: string): string => word.charAt(0).toUpperCase() + word.slice(1);

export interface PlaceState {
  /** Empty before there is a floor. */
  name: string;
  goal: string;
  notice: string;
}

export interface Purse {
  gold: number;
  gear: readonly number[];
}

export class PlaceView {
  private readonly panel = document.querySelector<HTMLElement>("#place")!;
  private readonly name = this.panel.querySelector<HTMLElement>("b")!;
  private readonly goal = this.panel.querySelector<HTMLElement>(".goal")!;
  private readonly notice = this.panel.querySelector<HTMLElement>(".notice")!;
  private readonly purse = document.querySelector<HTMLElement>("#purse")!;
  private shown = "";

  /** Whether the corner shows; the notice in it always does. */
  fade(shows: boolean): void {
    this.panel.classList.toggle("faded", !shows);
  }

  /** Once per drawn frame. `purse`: undefined where there is nothing to find yet. */
  show(place: PlaceState, purse: Purse | undefined): void {
    const key = JSON.stringify([place, purse, language()]);
    if (key === this.shown) return;
    this.shown = key;
    hide(this.panel, false);
    this.name.textContent = place.name;
    this.goal.textContent = place.goal;
    // Only when it is news: it is read aloud.
    write(this.notice, place.notice);
    hide(this.notice, place.notice === "");
    hide(this.purse, purse === undefined);
    if (!purse) return;
    const row = (label: string, value: string, color = ""): HTMLElement[] => {
      const [what, much] = [document.createElement("span"), document.createElement("b")];
      what.textContent = label;
      much.textContent = value;
      much.style.color = color;
      return [what, much];
    };
    this.purse.replaceChildren(
      ...row("Gold", String(purse.gold)),
      ...[0, 1, 2].flatMap((slot) => {
        const rarity = purse.gear[slot] ?? 0;
        const color = rarity > 0 ? cssColor(RARITY_COLORS[rarity]!) : "var(--dim)";
        return row(capital(slotName(slot)), rarityName(rarity), color);
      }),
    );
  }
}
