/** The end screen as DOM over the game. Player names go in as text, never as HTML. */
import { WEBSITE, WEBSITE_WORDS, type RunSummary } from "@couch-crawl/protocol";
import { language } from "./language";
import { colorOf, cssColor } from "./playerColors";
import { SOLO_APP } from "./soloApp";
import { endScreen, retryWords, type OfferScreen } from "./summary";
import { hide, write } from "./onPage";

export class SummaryView {
  private readonly panel = document.querySelector<HTMLElement>("#summary")!;
  private shown = "";
  /** What comes next. It counts seconds; the rest stays, or the link would lose the focus. */
  private readonly next = document.createElement("p");
  private readonly buttons = document.createElement("div");
  /** The offer to go on below the King. It counts too, and its buttons keep the focus. */
  private readonly offer = document.createElement("section");
  private readonly offered = {
    ...{ title: document.createElement("h2"), text: document.createElement("p") },
    ...{ time: document.createElement("p"), count: document.createElement("p") },
    clock: document.createElement("p"),
  };
  private readonly votes: readonly { yes: boolean; button: HTMLButtonElement }[];
  private readonly again: HTMLButtonElement;

  /** `ways`: buttons under it, by their words, for who has no keys. */
  constructor(
    ways: Readonly<Record<string, () => void>>,
    { decide, again }: { decide: (yes: boolean) => void; again: () => void },
  ) {
    const button = (words: string, go: () => void): HTMLButtonElement => {
      const node = document.createElement("button");
      node.type = "button";
      node.textContent = words;
      node.onclick = go;
      return node;
    };
    this.buttons.className = "ways";
    this.again = button("", again);
    this.buttons.append(
      this.again,
      ...Object.entries(ways).map(([words, go]) => button(words, go)),
    );
    this.votes = [true, false].map((yes) => ({ yes, button: button("", () => decide(yes)) }));
    const choice = document.createElement("div");
    choice.className = "ways";
    choice.append(...this.votes.map((vote) => vote.button));
    const { title, text, time, count, clock } = this.offered;
    this.offer.className = "offer";
    // A reader would say every second of it.
    clock.ariaLive = "off";
    this.offer.append(title, text, time, count, choice, clock);
  }

  private showOffer(offer: OfferScreen | undefined): void {
    hide(this.offer, !offer);
    // Other buttons are under the finger with it than without (freshPanels.ts).
    if (this.panel.classList.contains("asking") !== !!offer)
      this.panel.classList.toggle("asking", !!offer);
    if (!offer) return;
    for (const name of ["title", "text", "time", "count", "clock"] as const) {
      write(this.offered[name], offer[name]);
      hide(this.offered[name], offer[name] === "");
    }
    for (const { yes, button } of this.votes) {
      const way = offer.ways.find((each) => each.yes === yes);
      hide(button, !way);
      if (!way) continue;
      write(button, way.words);
      if (button.disabled === way.able) button.disabled = !way.able;
      // One press decides where nobody votes.
      const pressed = way.chosen === undefined ? null : String(way.chosen);
      if (button.ariaPressed !== pressed) button.ariaPressed = pressed;
    }
  }

  /**
   * Once per drawn frame: the run that is over, or undefined while one is running. `stopped`: see
   * `endScreen`. `website`: with its address as the last line. `offer`: to go on below the King, in
   * place of what comes next. `again`: the floor below him that can be tried once more.
   */
  show(
    summary: RunSummary | undefined,
    nameOf: (slot: number) => string,
    next: string,
    stopped = false,
    website = false,
    { offer, again }: { offer?: OfferScreen | undefined; again?: number | undefined } = {},
  ): void {
    hide(this.panel, summary === undefined);
    this.showOffer(summary && offer);
    hide(this.again, again === undefined);
    if (again !== undefined) write(this.again, retryWords(again));
    hide(this.buttons, !!offer || (again === undefined && this.buttons.childElementCount === 1));
    hide(this.next, !!offer);
    if (!summary) {
      this.shown = "";
      return;
    }
    const screen = endScreen(summary, stopped);
    const names = screen.awards.map((a) => nameOf(a.slot));
    write(this.next, next);
    const key = JSON.stringify([screen, names, website]);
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
    const address = element("p", SOLO_APP ? "" : `${WEBSITE_WORDS} `);
    address.className = "website";
    if (!SOLO_APP) {
      const link = document.createElement("a");
      link.textContent = WEBSITE;
      link.href = `https://${WEBSITE}/`;
      link.target = "_blank";
      // The address of this page has the code of the session in it.
      link.rel = "noopener noreferrer";
      address.append(link);
    }
    this.panel.replaceChildren(
      element("h1", screen.title),
      story,
      ...(screen.reward ? [element("h2", "Your reward"), element("strong", screen.reward)] : []),
      this.offer,
      ...screen.lines.map((line) => element("p", line)),
      list,
      this.next,
      this.buttons,
      ...(website ? [address] : []),
    );
  }
}
