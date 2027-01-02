/** The card of the guided first minute and the captions of the story, over the game. */
import { say } from "./keymap";
import type { Card } from "./practice";
import type { Line } from "./storyText";
import { hide, write } from "./onPage";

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
    hide(this.panel, card === undefined);
    // theme/playphone.css lets the control glow.
    const { dataset } = document.body;
    if (card?.wants !== dataset.wants) {
      if (card?.wants) dataset.wants = card.wants;
      else delete dataset.wants;
    }
    if (!card) return;
    // Written on a change only: the panel is read out.
    write(this.text, card.text);
    write(this.small, card.small ?? "");
    write(this.skip, say(card.kind === "tip" ? "Close ({close})" : "Skip practice ({close})"));
    hide(this.next, card.kind !== "step");
    // Other buttons under the finger, which freshPanels.ts has to know.
    for (const kind of ["good", "tip"]) this.panel.classList.toggle(kind, card.kind === kind);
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
    hide(this.panel, line === undefined);
    if (!line) return;
    write(this.speaker, line.speaker ? `${line.speaker}: ` : "");
    write(this.text, line.text);
  }
}
