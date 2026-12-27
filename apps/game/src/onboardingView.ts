/** The card of the guided first minute and the captions of the story, over the game. */
import { say } from "./keymap";
import type { Card } from "./practice";
import type { Line } from "./storyText";

export class PracticeView {
  private readonly panel = document.querySelector<HTMLElement>("#practice")!;
  private readonly text = this.panel.querySelector<HTMLElement>("p")!;
  private readonly small = this.panel.querySelector<HTMLElement>("small")!;
  private readonly next = this.panel.querySelector<HTMLButtonElement>(".next")!;
  private readonly skip = this.panel.querySelector<HTMLButtonElement>(".skip")!;

  constructor(next: () => void, skip: () => void) {
    for (const [button, press] of [
      [this.next, next],
      [this.skip, skip],
    ] as const) {
      button.onclick = () => {
        // Or the space bar would press it again.
        button.blur();
        press();
      };
    }
  }

  /** Once per drawn frame. */
  show(card: Card | undefined): void {
    this.panel.hidden = card === undefined;
    if (!card) return;
    // Written on a change only: the panel is read out.
    put(this.text, card.text);
    put(this.small, card.small ?? "");
    put(this.skip, say(card.kind === "tip" ? "Close ({close})" : "Skip practice ({close})"));
    this.next.hidden = card.kind !== "step";
  }

  /** Its upper edge in the window, while it is there. */
  get top(): number | undefined {
    return this.panel.hidden ? undefined : this.panel.getBoundingClientRect().top;
  }
}

export class StoryView {
  private readonly panel = document.querySelector<HTMLElement>("#story")!;
  private readonly speaker = this.panel.querySelector<HTMLElement>("b")!;
  private readonly text = this.panel.querySelector<HTMLElement>("span")!;

  constructor(close: () => void) {
    this.panel.onclick = close;
  }

  /** Once per drawn frame. */
  show(line: Line | undefined): void {
    this.panel.hidden = line === undefined;
    if (!line) return;
    put(this.speaker, line.speaker ? `${line.speaker}: ` : "");
    put(this.text, line.text);
  }
}

function put(element: HTMLElement, text: string): void {
  if (element.textContent !== text) element.textContent = text;
}
