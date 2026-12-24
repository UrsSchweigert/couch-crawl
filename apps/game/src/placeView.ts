/** The corner with the name of the place and the goal below it, and the own gold and gear. */
import { RARITIES, RARITY_COLORS } from "./gearText";
import { cssColor } from "./playerColors";

const GEAR = ["Weapon", "Armour", "Charm"] as const;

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
    const key = JSON.stringify([place, purse]);
    if (key === this.shown) return;
    this.shown = key;
    this.panel.hidden = false;
    this.name.textContent = place.name;
    this.goal.textContent = place.goal;
    // Only when it is news: it is read aloud.
    if (this.notice.textContent !== place.notice) this.notice.textContent = place.notice;
    this.notice.hidden = place.notice === "";
    this.purse.hidden = purse === undefined;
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
      ...GEAR.flatMap((label, i) => {
        const rarity = purse.gear[i] ?? 0;
        return rarity > 0
          ? row(label, RARITIES[rarity]!, cssColor(RARITY_COLORS[rarity]!))
          : row(label, "none", "var(--dim)");
      }),
    );
  }
}
