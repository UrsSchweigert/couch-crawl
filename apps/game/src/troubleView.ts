/** The panel over the game that says why the player is not in the session. */
import type { Trouble } from "./trouble";

export class TroubleView {
  private readonly panel = document.querySelector<HTMLElement>("#trouble")!;
  private readonly title = this.panel.querySelector("h1")!;
  private readonly text = this.panel.querySelector("p")!;

  /** Once per drawn frame. Written only when it is news: it is read aloud. */
  show(trouble: Trouble | undefined): void {
    this.panel.hidden = trouble === undefined;
    const { title, text } = trouble ?? { title: "", text: "" };
    if (this.title.textContent !== title) this.title.textContent = title;
    if (this.text.textContent !== text) this.text.textContent = text;
  }
}
