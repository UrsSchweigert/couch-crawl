/** Everybody's name, class, health, state and call, above the game. Names go in as text. */
import { HOST_SLOT } from "@couch-crawl/protocol";
import { style, write } from "./onPage";
import { colorOf, cssColor } from "./playerColors";
import type { PartyLine } from "./partyRows";

interface Row {
  line: HTMLElement;
  color: HTMLElement;
  name: HTMLElement;
  role: HTMLElement;
  bar: HTMLElement;
  health: HTMLElement;
  call: HTMLElement;
}

export class PartyList {
  private readonly list = document.querySelector<HTMLElement>("#party")!;
  private readonly rows: Row[];
  private lines: readonly PartyLine[] = [];
  private shown = "";

  /** `press`: the slot of the player whose row was pressed. */
  constructor(press: (slot: number) => void) {
    this.rows = Array.from({ length: HOST_SLOT + 1 }, (_, i) => {
      const line = document.createElement("li");
      const part = (tag: string, parent: HTMLElement = line): HTMLElement => {
        const element = document.createElement(tag);
        parent.append(element);
        return element;
      };
      const [color, name, role, health] = [part("i"), part("b"), part("small"), part("div")];
      const call = part("em");
      const bar = part("i", health);
      const row = { line, color, name, role, bar, health: part("span", health), call };
      line.onpointerdown = () => {
        const pressed = this.lines[i];
        if (pressed) press(pressed.slot);
      };
      return row;
    });
  }

  /** Once per drawn frame. */
  draw(lines: readonly PartyLine[], mends: boolean): void {
    this.lines = lines;
    const key = JSON.stringify([mends, lines, lines.map((l) => colorOf(l.slot))]);
    if (key === this.shown) return;
    this.shown = key;
    this.list.classList.toggle("mends", mends);
    const used = this.rows.slice(0, lines.length);
    // Never more than two rows: ten players in two of five, with a host one more in a row.
    this.list.style.setProperty("--per", String(Math.max(Math.ceil(lines.length / 2), 5)));
    if (this.list.childElementCount !== used.length)
      this.list.replaceChildren(...used.map((r) => r.line));
    used.forEach((row, i) => {
      const { slot, name, role, plight, own, away, bot, down, share, text } = lines[i]!;
      row.line.classList.toggle("own", own);
      row.line.classList.toggle("host", lines[i]!.host);
      row.line.classList.toggle("away", away);
      row.line.classList.toggle("bot", bot);
      row.line.classList.toggle("down", down);
      row.line.classList.toggle("speaking", lines[i]!.speaking);
      row.line.classList.toggle("low", share <= 1 / 3);
      style(row.color, "background-color", cssColor(colorOf(slot)));
      write(row.name, name);
      if (row.name.title !== name) row.name.title = name;
      write(row.role, plight || role);
      row.line.classList.toggle("plight", plight !== "");
      style(row.bar, "width", `${share * 100}%`);
      write(row.health, text);
      write(row.call, lines[i]!.call);
      row.call.classList.toggle("help", lines[i]!.call === "Rescue needed");
    });
  }
}
