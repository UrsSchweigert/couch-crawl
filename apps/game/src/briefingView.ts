/** The two pages after the story, over the game. Everybody plays on behind them. */
import {
  BUTTONS,
  PARTS,
  PICTURE,
  PLACES,
  ROLES,
  briefingWords,
  type BriefingPage,
  type Part,
} from "./briefingText";
import { keyMap, say } from "./keymap";
import { language } from "./language";
import { hide, write } from "./onPage";

// main.ts takes both from here: the app for gamers has another file in the place of this one.
export { Briefing } from "./briefingText";

const element = <Tag extends keyof HTMLElementTagNameMap>(
  tag: Tag,
  ...inside: (string | Node)[]
): HTMLElementTagNameMap[Tag] => {
  const made = document.createElement(tag);
  made.append(...inside);
  return made;
};

/** The picture with a number at each part, and what the parts are. */
function screenPage(parts: readonly Part[]): HTMLElement[] {
  const { screen } = briefingWords();
  const picture = element("img");
  Object.assign(picture, { ...PICTURE, src: `./${PICTURE.file}`, alt: screen.picture });
  const marks = parts.map((part, i) => {
    const mark = element("i", element("b", String(i + 1)));
    mark.ariaHidden = "true";
    const [left, top, width, height] = PLACES[part];
    for (const [name, value] of Object.entries({ left, top, width, height }))
      mark.style.setProperty(name, `${value}%`);
    return mark;
  });
  const names: Partial<Record<Part, string>> = { party: screen.list, map: screen.map };
  const list = element(
    "ol",
    ...parts.map((part) =>
      element("li", element("b", names[part] ?? say(BUTTONS[part]!)), " ", screen.parts[part]),
    ),
  );
  return [element("figure", picture, ...marks), list];
}

function classesPage(): HTMLElement[] {
  const { classes } = briefingWords();
  const roles = element(
    "dl",
    ...ROLES.flatMap((name, i) => {
      const { as, does } = classes.roles[i]!;
      return [element("dt", element("b", name), `, ${as}`), element("dd", does)];
    }),
  );
  const below = element("ul", ...classes.below.map((line) => element("li", line)));
  return [roles, below];
}

export class BriefingView {
  private readonly panel = document.querySelector<HTMLElement>("#briefing")!;
  private readonly body = this.panel.querySelector<HTMLElement>(".body")!;
  private readonly title = this.panel.querySelector("h2")!;
  private readonly notice = this.panel.querySelector<HTMLElement>(".notice")!;
  private readonly skip = this.panel.querySelector<HTMLButtonElement>(".skips-both")!;
  private readonly back = this.panel.querySelector<HTMLButtonElement>(".turns-back")!;
  private readonly next = this.panel.querySelector<HTMLButtonElement>(".main")!;
  private written = "";

  constructor(press: { skip(): void; back(): void; next(): void }) {
    for (const name of ["skip", "back", "next"] as const) {
      const button = this[name];
      button.onclick = () => {
        // Or the space bar would press it again.
        button.blur();
        press[name]();
      };
    }
    // Only what can be scrolled takes the mouse wheel, and is a stop for the Tab key.
    new ResizeObserver(() => this.measure()).observe(this.body);
  }

  /** Fetched while the story is there. */
  prepare(): void {
    new Image().src = `./${PICTURE.file}`;
  }

  /**
   * Once per drawn frame. `voice`: there is a microphone button. `notice`: what else stands in the
   * corner that the page lies over, such as that the lead has paused the run.
   */
  show(page: BriefingPage | undefined, voice: boolean, notice: string): void {
    if (!page) return hide(this.panel, true);
    hide(this.panel, false);
    const words = briefingWords();
    const key = ` (${keyMap.name("close")})`;
    const parts = PARTS.filter((part) => part !== "mic" || voice);
    // The keys in the texts can be changed.
    const now = [page, language(), ...parts.map((part) => say(BUTTONS[part] ?? ""))].join();
    if (this.written !== now) {
      this.written = now;
      this.panel.lang = language();
      this.panel.dataset.page = page;
      this.body.replaceChildren(...(page === "screen" ? screenPage(parts) : classesPage()));
      this.body.scrollTop = 0;
      this.measure();
    }
    write(this.title, words[page].title);
    write(this.notice, notice);
    hide(this.notice, notice === "");
    write(this.skip, words.skip);
    write(this.back, words.back);
    write(this.next, words.on + key);
    hide(this.skip, page !== "screen");
    hide(this.back, page === "screen");
  }

  private measure(): void {
    const long = this.body.scrollHeight > this.body.clientHeight + 1;
    this.body.classList.toggle("long", long);
    if (long) this.body.tabIndex = 0;
    else this.body.removeAttribute("tabindex");
  }
}
