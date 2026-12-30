/** The short page on entering, over the game. On a computer everybody plays on behind it. */
import { language } from "./language";
import { hide, write } from "./onPage";
import { welcomeWords } from "./welcomeText";

/** Its title and lines in the language of the player, for "How to play" too. */
export function welcomeParts(level: "h2" | "h3" = "h2"): HTMLElement[] {
  const { title, lines } = welcomeWords();
  const heading = document.createElement(level);
  heading.textContent = title;
  const list = document.createElement("ul");
  list.append(
    ...lines.map((line) => {
      const item = document.createElement("li");
      item.textContent = line;
      return item;
    }),
  );
  for (const part of [heading, list]) part.lang = language();
  return [heading, list];
}

export class WelcomeView {
  private readonly panel = document.createElement("section");
  private readonly text = document.createElement("div");
  private readonly button = document.createElement("button");
  private written = "";

  constructor(close: () => void) {
    this.panel.id = "welcome";
    this.panel.ariaLabel = "What to do";
    this.panel.hidden = true;
    this.button.type = "button";
    this.button.className = "main";
    this.button.onclick = () => {
      // Or the space bar would press it again.
      this.button.blur();
      close();
    };
    this.panel.append(this.text, this.button);
    document.querySelector("#top")!.after(this.panel);
  }

  /** Once per drawn frame. */
  show(yes: boolean): void {
    hide(this.panel, !yes);
    if (!yes || this.written === language()) return;
    this.written = language();
    this.text.replaceChildren(...welcomeParts());
    this.button.lang = language();
    write(this.button, welcomeWords().button);
  }
}
