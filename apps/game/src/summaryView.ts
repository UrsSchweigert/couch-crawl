/** The end screen as DOM over the game. Player names go in as text, never as HTML. */
import { PLAYER_COLORS, type RunSummary } from "@couch-crawl/protocol";
import { endScreen } from "./summary";

export class SummaryView {
  private readonly panel = document.querySelector<HTMLElement>("#summary")!;
  private shown = "";

  /** Once per drawn frame: the run that is over, or undefined while one is running. */
  show(summary: RunSummary | undefined, nameOf: (slot: number) => string, next: string): void {
    this.panel.hidden = summary === undefined;
    if (!summary) {
      this.shown = "";
      return;
    }
    const screen = endScreen(summary);
    const names = screen.awards.map((a) => nameOf(a.slot));
    const key = JSON.stringify([screen, names, next]);
    if (key === this.shown) return;
    this.shown = key;
    const element = (tag: string, text: string): HTMLElement => {
      const node = document.createElement(tag);
      node.textContent = text;
      return node;
    };
    const list = document.createElement("ul");
    screen.awards.forEach(({ slot, name, reason }, i) => {
      const item = document.createElement("li");
      const who = element("b", names[i]!);
      who.style.color = `#${(PLAYER_COLORS[slot] ?? 0xffffff).toString(16).padStart(6, "0")}`;
      item.append(who, ` ${name}: ${reason}`);
      list.append(item);
    });
    this.panel.replaceChildren(
      element("h1", screen.title),
      ...screen.lines.map((line) => element("p", line)),
      list,
      element("p", next),
    );
  }
}
