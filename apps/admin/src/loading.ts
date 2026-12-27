/**
 * What a page shows while there is nothing else to see: that something is under way, what, and after
 * too long what to do. The markup is in the pages themselves, so that it is there before any script:
 * `<section class="loading">` with the parts named below. Shared by the game and the lead's pages.
 */

/** One thing that is being waited for. */
export interface Wait {
  title: string;
  text: string;
  /** What to do when it takes longer than `patience` ms. */
  late?: string;
  patience?: number;
  /** Then a button to load the page again is offered too: only where that helps. */
  reload?: boolean;
}

/** From the start function's call until the server answers it is mostly two to four minutes. */
const SERVER_PATIENCE_MS = 6 * 60_000;

/** Of the game server, for whoever plays. `asked`: how it goes on. */
export const SERVER_STARTS: Wait = {
  title: "The game server is starting",
  text: "It is off while nobody plays. Starting it can take a few minutes. Leave this page open: it goes on by itself.",
  late: "This takes longer than it should. This page keeps trying, but tell your team lead: they can ask us, or send you a new link.",
  patience: SERVER_PATIENCE_MS,
};

/** The same, for whoever leads. */
export const SERVER_STARTS_FOR_LEAD: Wait = {
  ...SERVER_STARTS,
  text: "It is off while nobody plays. Starting it can take a few minutes. Leave this page open: the controls appear by themselves.",
  late: "This takes longer than it should. This page keeps trying. If it was a test session, end it in the operator panel and make a new one; for a booked one, answer our last mail.",
};

/** Words for something that went wrong in the page itself, for somebody without a console. */
export function errorWords(error: unknown): string {
  if (error instanceof Error) return `${error.name}: ${error.message}`.slice(0, 200);
  return typeof error === "string" ? error.slice(0, 200) : "";
}

/** The picture alone, for a page that has its own words. */
export function brazier(): HTMLElement {
  const node = document.createElement("div");
  node.className = "brazier";
  node.setAttribute("aria-hidden", "true");
  const window = document.createElement("span");
  window.append(document.createElement("i"));
  node.append(window);
  return node;
}

export class Loading {
  private readonly title: HTMLElement;
  private readonly text: HTMLElement;
  private readonly late: HTMLElement;
  private readonly detail: HTMLElement;
  private readonly bar: HTMLElement;
  private readonly button: HTMLButtonElement;
  private timer: ReturnType<typeof setTimeout> | undefined;
  /** What is being shown, so that saying it again does not start its patience anew. */
  private saying = "";
  private current: Wait | undefined;
  /** After a final failure: what would be shown now, for when it is taken back. */
  private meanwhile: Wait | undefined;
  private recovered: (() => void)[] = [];

  /** `final`: a failure stays until `recover`, whatever goes on behind it. */
  constructor(
    private readonly root: HTMLElement,
    private readonly final = false,
  ) {
    const part = (selector: string): HTMLElement => root.querySelector<HTMLElement>(selector)!;
    this.title = part("h1, h2");
    this.text = part(".what");
    this.late = part(".late");
    this.detail = part(".detail");
    this.bar = part(".progress");
    this.button = root.querySelector("button")!;
    this.button.onclick = () => window.location.reload();
  }

  get shown(): boolean {
    return !this.root.hidden;
  }

  get failed(): boolean {
    return this.shown && this.root.classList.contains("failed");
  }

  /** A failure that nothing but `recover` takes away. */
  private get stuck(): boolean {
    return this.final && this.failed;
  }

  say(wait: Wait): void {
    if (this.stuck) {
      this.meanwhile = wait;
      return;
    }
    const saying = wait.title + wait.text;
    if (this.shown && saying === this.saying) return;
    this.write(wait.title, wait.text, "");
    this.saying = saying;
    this.current = wait;
    this.root.classList.remove("failed");
    this.button.hidden = true;
    this.wait(wait);
  }

  /** `share`: from 0 to 1. While it grows nothing is late. */
  progress(share: number, wait: Wait): void {
    if (this.stuck) return;
    const before = this.bar.getAttribute("aria-valuenow");
    const percent = String(Math.floor(Math.min(Math.max(share, 0), 1) * 100));
    this.bar.hidden = false;
    this.bar.querySelector("i")!.style.transform = `scaleX(${Math.min(Math.max(share, 0), 1)})`;
    if (before === percent) return;
    this.bar.setAttribute("aria-valuenow", percent);
    this.late.textContent = "";
    this.button.hidden = true;
    this.wait(wait);
  }

  /** The end of it: nothing goes on by itself any more, so the words say what to do. */
  fail(title: string, text: string, detail = ""): void {
    if (!this.failed) this.meanwhile = this.shown ? this.current : undefined;
    this.write(title, text, detail);
    this.root.classList.add("failed");
    this.button.hidden = false;
  }

  /** The failure is over: on with what has come meanwhile. */
  recover(): void {
    if (!this.failed) return;
    this.root.classList.remove("failed");
    if (this.meanwhile) this.say(this.meanwhile);
    else this.hide();
    for (const go of this.recovered.splice(0)) go();
  }

  /** At once, unless there is a failure: then only after `recover`, which may be never. */
  unlessFailed(): Promise<void> {
    return this.stuck ? new Promise((go) => this.recovered.push(go)) : Promise.resolve();
  }

  hide(): void {
    if (this.stuck) {
      this.meanwhile = undefined;
      return;
    }
    clearTimeout(this.timer);
    this.saying = "";
    // Called once per frame of the game: what is written again is laid out again.
    if (!this.root.hidden) this.root.hidden = true;
  }

  private wait({ late, patience, reload }: Wait): void {
    clearTimeout(this.timer);
    if (!late) return;
    this.timer = setTimeout(() => {
      this.late.textContent = late;
      this.button.hidden = !reload;
    }, patience);
  }

  private write(title: string, text: string, detail: string): void {
    clearTimeout(this.timer);
    this.saying = "";
    this.title.textContent = title;
    this.text.textContent = text;
    this.detail.textContent = detail;
    this.late.textContent = "";
    this.late.classList.remove("unscripted");
    this.bar.hidden = true;
    this.root.hidden = false;
  }
}
