/**
 * The pause of a phone (docs/specs/solo-app.md, "Pause"): on the left what one can do, on the right
 * where one stands in the run, or the settings, or how to play. The map in large is a page of it as
 * well, so that the game waits behind that too. On a computer the help is there instead (helpView.ts).
 */
import type { HeroClassValue } from "@couch-crawl/protocol";
import { iconImage } from "./effectsIcons";
import { capital, howToPlay } from "./howToPlay";
import { LOOKS } from "./hudState";
import { drawMap, type MapSight } from "./mapView";
import { hide, write } from "./onPage";
import { rowList, type Row } from "./settingRows";

/** Where one stands in the run, but for the place and the purse, which have their own parts. */
export interface Standing {
  heroClass: HeroClassValue;
  healers: readonly { slot: number; health: number; most: number; low: boolean }[];
  /** "You have learned: Sharp x2, Fleet", or empty. */
  learned: string;
}

const PAGES = { controls: "Controls", picture: "Sound and picture", how: "How to play" } as const;
type Listed = keyof typeof PAGES;
type Page = Listed | "standing" | "map";

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = "",
  ...inside: (string | Node)[]
): HTMLElementTagNameMap[K] {
  const made = document.createElement(tag);
  if (className) made.className = className;
  made.append(...inside);
  return made;
}
function button(className: string, words: string, act: () => void): HTMLButtonElement {
  const made = element("button", className, words);
  made.type = "button";
  made.onclick = act;
  return made;
}

export class PauseView {
  private readonly panel = document.querySelector<HTMLElement>("#help")!;
  private readonly hint = document.querySelector<HTMLButtonElement>("#help-hint")!;
  /** Written by the game whether it is paused or not (placeView.ts); they stand in here meanwhile. */
  private readonly lent = ["#place", "#purse"].map((id) => {
    const part = document.querySelector<HTMLElement>(id)!;
    const mark = document.createComment(id);
    part.before(mark);
    return { part, mark };
  });
  private readonly tabs = new Map<Listed, HTMLButtonElement>();
  private readonly title = element("h2");
  private readonly back: HTMLButtonElement;
  private readonly body = element("div", "body");
  private readonly healers = element("div", "healers");
  private readonly learned = element("p", "learned");
  private readonly skills = element("div");
  private readonly small = element("canvas");
  private readonly large = element("canvas", "large");
  /** Over the map of the game. */
  private readonly map: HTMLButtonElement;
  private readonly rows: Readonly<Record<"controls" | "picture", ReturnType<typeof rowList>>>;
  private readonly out: HTMLButtonElement;
  private readonly note = element("p", "note");
  private page: Page = "standing";
  /** The map was tapped in the game: there it goes back to. */
  private onlyMap = false;
  /** Told each time it opens. */
  onOpen: (() => void) | undefined;

  constructor(
    private readonly has: {
      controls: readonly Row[];
      picture: readonly Row[];
      /** The last of the ways; its state is what went wrong with it. */
      leave: Row;
      /** Not once the run is over. */
      mayLeave: () => boolean;
      standing: () => Standing | undefined;
      map: () => MapSight | undefined;
    },
  ) {
    const { controls, picture, leave } = has;
    this.rows = { controls: rowList(controls), picture: rowList(picture) };
    this.back = button("leads-back", "Back", () => {
      if (this.onlyMap) this.toggle(false);
      else this.show("standing");
    });
    const go = button("close", "Go on", () => this.toggle(false));
    for (const [page, words] of Object.entries(PAGES) as [Listed, string][])
      this.tabs.set(
        page,
        button("", words, () => this.show(this.page === page ? "standing" : page)),
      );
    this.out = button("leave", leave.name, () => {
      leave.toggle();
      this.refresh();
    });
    this.note.setAttribute("role", "status");
    const title = element("h1", "", "Paused");
    const ways = element("nav", "", title, go, ...this.tabs.values(), this.out, this.note);
    const head = element("div", "head", this.title, this.back);
    this.panel.classList.add("pause");
    this.panel.ariaLabel = "Pause";
    this.panel.replaceChildren(ways, element("div", "page", head, this.body));
    this.hint.onclick = () => {
      this.toggle();
      this.hint.blur();
    };
    this.map = button("", "", () => this.openMap());
    this.map.id = "map-open";
    this.map.ariaLabel = "The map in large";
    document.querySelector("#bar")!.after(this.map);
    window.addEventListener("resize", () => this.open && this.drawMaps());
  }

  get open(): boolean {
    return !this.panel.hidden;
  }

  toggle(open = !this.open): void {
    const was = this.open;
    if (open === was) return;
    if (open) {
      this.onlyMap = false;
      this.show("standing");
    }
    this.panel.hidden = !open;
    if (open) this.panel.focus({ preventScroll: true });
    else this.giveBack();
    this.hint.ariaPressed = String(open);
    this.refresh();
    if (!open) return;
    // The size it is drawn in is known only now.
    this.drawMaps();
    this.onOpen?.();
  }

  /** The map in large, and from there back to the game. */
  openMap(): void {
    this.toggle(true);
    this.onlyMap = true;
    this.show("map");
  }

  /** Back from a page to the first one; false if there is none to go back from. */
  goBack(): boolean {
    if (!this.open || this.page === "standing" || this.onlyMap) return false;
    this.show("standing");
    return true;
  }

  /** Once per drawn frame: what is tapped changes the settings, and a save may fail. */
  refresh(): void {
    if (!this.open) return;
    if (this.page === "controls" || this.page === "picture") this.rows[this.page].refresh();
    if (this.page === "standing") this.drawStanding();
    this.drawMaps(false);
    const wrong = this.has.leave.state();
    write(this.note, wrong);
    hide(this.note, wrong === "");
    hide(this.out, !this.has.mayLeave());
  }

  private show(page: Page): void {
    this.giveBack();
    this.page = page;
    this.panel.dataset.page = page;
    for (const [name, tab] of this.tabs) tab.ariaPressed = String(name === page);
    const listed = page === "standing" || page === "map" ? undefined : PAGES[page];
    write(this.title, page === "map" ? "The map" : (listed ?? ""));
    write(this.back, this.onlyMap ? "Go on" : "Back");
    this.body.replaceChildren(...this.inside(page));
    this.body.scrollTop = 0;
    if (this.open) this.drawMaps();
    this.refresh();
  }

  private inside(page: Page): Node[] {
    switch (page) {
      case "controls":
      case "picture":
        return [this.rows[page].box];
      case "how":
        return howToPlay(this.has.standing()?.heroClass);
      case "map":
        return [this.large];
      case "standing": {
        const [place, purse] = this.lent.map(({ part }) => part);
        const map = button("map", "", () => this.show("map"));
        map.ariaLabel = "The map in large";
        map.append(this.small);
        const abilities = button("abilities", "", () => this.show("how"));
        abilities.append("Your abilities: ", this.skills);
        return [
          element("div", "where", place!, map),
          element("div", "has", purse!, this.healers),
          this.learned,
          abilities,
        ];
      }
    }
  }

  private giveBack(): void {
    for (const { part, mark } of this.lent) if (part.previousSibling !== mark) mark.after(part);
  }

  private shown = "";
  private drawStanding(): void {
    const standing = this.has.standing();
    const key = JSON.stringify(standing);
    if (!standing || key === this.shown) return;
    this.shown = key;
    const { heroClass, healers, learned } = standing;
    write(this.learned, learned);
    hide(this.learned, learned === "");
    this.healers.replaceChildren(
      ...healers.flatMap(({ slot, health, most, low }) => [
        element("span", "", `Healer ${slot}`),
        element("b", low ? "low" : "", health > 0 ? `${health} / ${most}` : "Down"),
      ]),
    );
    this.skills.replaceChildren(
      ...LOOKS[heroClass].skills.flatMap(([icon, name]) => [
        iconImage(icon),
        element("b", "", capital(name)),
      ]),
    );
  }

  private drawn = "";
  /** `anew`: also if nothing on it has changed. A run just loaded is seen a little later than the pause. */
  private drawMaps(anew = true): void {
    if (this.page !== "map" && this.page !== "standing") return;
    const sight = this.has.map();
    if (!sight) return;
    const { explored, heroes, places } = sight;
    const key = JSON.stringify([explored.size, heroes, places]);
    if (!anew && key === this.drawn) return;
    this.drawn = key;
    const canvas = this.page === "map" ? this.large : this.small;
    const { clientWidth: wide, clientHeight: high } = canvas.parentElement!;
    // Twice as wide as high, with its edge.
    drawMap(canvas, this.page === "map" ? Math.min(wide, 2 * high - 32) : wide, sight);
  }
}
