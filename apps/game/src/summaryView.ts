/** The end screen as DOM over the game. Player names go in as text, never as HTML. */
import type { RunSummary } from "@couch-crawl/protocol";
import { language } from "./language";
import { colorOf, cssColor } from "./playerColors";
import { endScreen } from "./summary";
import { hide } from "./onPage";

export class SummaryView {
  private readonly panel = document.querySelector<HTMLElement>("#summary")!;
  private shown = "";

  /**
   * Once per drawn frame: the run that is over, or undefined while one is running. `stopped`: see
   * `endScreen`.
   */
  show(
    summary: RunSummary | undefined,
    nameOf: (slot: number) => string,
    next: string,
    stopped = false,
  ): void {
    hide(this.panel, summary === undefined);
    if (!summary) {
      this.shown = "";
      return;
    }
    const screen = endScreen(summary, stopped);
    const names = screen.awards.map((a) => nameOf(a.slot));
    const key = JSON.stringify([screen, names, next]);
    if (key === this.shown) return;
    this.shown = key;
    const element = (tag: string, text: string): HTMLElement => {
      const node = document.createElement(tag);
      node.textContent = text;
      return node;
    };
    const story = element("p", screen.story);
    story.className = "story";
    if (!stopped) story.lang = language();
    const list = document.createElement("ul");
    screen.awards.forEach(({ slot, name, reason }, i) => {
      const item = document.createElement("li");
      const pennant = element("i", "");
      pennant.style.background = cssColor(colorOf(slot));
      item.append(pennant, element("b", names[i]!), ` ${name}: ${reason}`);
      list.append(item);
    });
    this.panel.replaceChildren(
      element("h1", screen.title),
      story,
      ...(screen.reward ? [element("h2", "Your reward"), element("strong", screen.reward)] : []),
      ...screen.lines.map((line) => element("p", line)),
      list,
      element("p", next),
    );
  }
}
