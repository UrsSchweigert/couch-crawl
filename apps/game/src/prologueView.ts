/** The story from the beginning, over the game. On a computer everybody plays on behind it. */
import { keyMap } from "./keymap";
import { language } from "./language";
import { hide, style, write } from "./onPage";
import { prologueWords, scrolled, type PrologueSight } from "./prologueText";
import { TOUCH } from "./touch";

/** Its title and lines in the language of the player, for "How to play" too. */
export function prologueParts(level: "h2" | "h3" = "h2"): HTMLElement[] {
  const { title, lines } = prologueWords();
  const parts = [title, ...lines].map((text, i) => {
    const part = document.createElement(i === 0 ? level : "p");
    part.textContent = text;
    part.lang = language();
    return part;
  });
  return parts;
}

export class PrologueView {
  // In the page from the start: a phone's guard against early taps has to know it (freshPanels.ts).
  private readonly panel = document.querySelector<HTMLElement>("#prologue")!;
  private readonly body = this.panel.querySelector<HTMLElement>(".body")!;
  private readonly text = this.body.querySelector<HTMLElement>("div")!;
  private readonly button = this.panel.querySelector("button")!;
  private written = "";

  constructor(close: () => void) {
    this.button.onclick = () => {
      // Or the space bar would press it again.
      this.button.blur();
      close();
    };
  }

  /** Once per drawn frame. */
  show(sight: PrologueSight | undefined): void {
    if (!sight) return hide(this.panel, true);
    const { still, share, opacity, done } = sight;
    if (this.written !== language()) {
      this.written = language();
      this.text.replaceChildren(...prologueParts());
      this.button.lang = language();
    }
    const words = prologueWords();
    write(
      this.button,
      (done ? words.done : words.skip) + (TOUCH ? "" : ` (${keyMap.name("close")})`),
    );
    if (this.panel.classList.contains("still") !== still) {
      this.panel.classList.toggle("still", still);
      // Only what can be scrolled by hand is a stop for the Tab key.
      if (still) this.body.tabIndex = 0;
      else this.body.removeAttribute("tabindex");
    }
    if (this.panel.hidden) {
      hide(this.panel, false);
      this.body.scrollTop = 0;
    }
    style(this.panel, "opacity", String(opacity));
    style(this.text, "transform", still ? "none" : `translateY(${this.down(share)}px)`);
  }

  private down(share: number): number {
    const last = this.text.lastElementChild as HTMLElement;
    return scrolled(share, this.body.clientHeight, last.offsetTop + last.offsetHeight / 2);
  }
}
