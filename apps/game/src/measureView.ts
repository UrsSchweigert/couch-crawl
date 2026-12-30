/** What `?measure` and `&figures` show: how far it is, the result, and the figures in a session. */
import "./theme/measure.css";
import { cells, lightsOf, machineLines, remarks, report, verdict, type Machine } from "./frames";
import { SessionFrames, type Part, type Run } from "./measure";
import {
  WHY_HEAD,
  WHY_NOTE,
  whyCells,
  whyRemarks,
  whyReport,
  type Costs,
  type WhyPart,
} from "./why";

const param = (name: string): boolean => new URLSearchParams(window.location.search).has(name);
const measured = (): string | null => new URLSearchParams(window.location.search).get("measure");
export const wantsMeasure = (): boolean => param("measure");
/** What the time goes on, instead of whether it is enough. */
export const wantsWhy = (): boolean => measured() === "why";
/** The hall of all four bosses instead of the three floors. */
export const wantsHall = (): boolean => measured() === "hall";
export const wantsFigures = (): boolean => param("figures");

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  text = "",
  parent?: HTMLElement,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.textContent = text;
  parent?.append(node);
  return node;
}

const COPIED_MS = 3000;

/** Copies `text()`; where the browser forbids that, the text is there to be copied by hand. */
function copyButton(parent: HTMLElement, words: string, text: () => string): void {
  const button = element("button", words, parent);
  button.type = "button";
  button.onclick = async () => {
    // Or the next key of the game would press it again.
    button.blur();
    try {
      await navigator.clipboard.writeText(text());
      button.textContent = "Copied";
      setTimeout(() => (button.textContent = words), COPIED_MS);
    } catch {
      parent.querySelector("textarea")?.remove();
      const field = element("textarea", "", parent);
      field.readOnly = true;
      field.value = text();
      field.setAttribute("aria-label", "The result as text");
      field.select();
      button.textContent = "Press Ctrl+C to copy";
    }
  };
}

/** The panel of `?measure`: there from the start, over the loading screen too. */
export class MeasureView {
  private readonly root = element("section", "", document.body);
  private readonly state: HTMLElement;
  private readonly bar: HTMLProgressElement;

  constructor() {
    const { root } = this;
    root.id = "measure";
    // Without the button of the help, whose options would change what is measured.
    document.body.classList.add("measuring");
    root.setAttribute("aria-label", "Measuring the game");
    element("b", "Measuring the game on this computer", root);
    element(
      "p",
      `It runs by itself for about ${wantsHall() ? "a minute" : wantsWhy() ? "four minutes" : "three minutes"}. Leave this window open and in front.`,
      root,
    );
    this.bar = element("progress", "", root);
    this.bar.setAttribute("aria-label", "Measured");
    this.bar.value = 0;
    this.state = element("p", "Loading the game", root);
  }

  /** Once a frame. */
  show(run: Run<Part & { name?: string }>): void {
    const { part } = run;
    if (!part) return;
    this.root.classList.add("running");
    this.bar.value = run.share;
    const what = part.name
      ? `${run.done.length + 1} of ${run.all.length}: ${part.name}`
      : `Floor ${part.floor}, lights ${part.lit ? "on" : "off"}`;
    const words = `${what}. About ${run.secondsLeft} s left, plus loading`;
    if (this.state.textContent !== words) this.state.textContent = words;
  }

  /** The art of a floor did not come. */
  stuck(floor: number): void {
    this.state.textContent = `The pictures of floor ${floor} did not arrive. Check the network connection, then reload this page.`;
  }

  /** The game stands still, so that nothing but the page itself is drawn. */
  finishing(): void {
    this.bar.value = 1;
    this.state.textContent = "Almost done";
    document.body.classList.add("measured");
  }

  result(run: Run, machine: Machine): void {
    const answer = verdict(run.done, machine);
    const notes = remarks(machine, run.interruptions);
    this.page(
      answer,
      notes,
      ["Floor", "Lights", "Mean", "19 of 20 within", "Slowest", "60 a second"],
      run.done.map(cells),
      machine,
      () => report(`Wickwardens, measured by itself. ${answer}`, run.done, machine, notes),
    );
    // The check of a computer asks about the floors that everybody plays.
    if (!wantsHall()) tellOpener(answer);
  }

  why(run: Run<WhyPart>, costs: readonly Costs[], machine: Machine): void {
    const notes = whyRemarks(machine, run.interruptions);
    this.page(
      "What a frame takes",
      [WHY_NOTE, ...notes],
      WHY_HEAD,
      run.done.map((stretch, i) => whyCells(stretch, costs[i]!)),
      machine,
      () => whyReport("Wickwardens, what a frame takes", run.done, costs, machine, notes),
    );
  }

  private page(
    title: string,
    notes: readonly string[],
    names: readonly string[],
    rows: readonly (readonly string[])[],
    machine: Machine,
    text: () => string,
  ): void {
    const { root } = this;
    root.className = "result";
    root.setAttribute("aria-label", "The result");
    root.replaceChildren();
    element("h1", title, root);
    for (const note of notes) element("p", note, root);
    const table = element("table", "", root);
    const head = element("tr", "", element("thead", "", table));
    for (const name of names) element("th", name, head).scope = "col";
    const body = element("tbody", "", table);
    for (const cellsOfRow of rows) {
      const row = element("tr", "", body);
      for (const cell of cellsOfRow) element("td", cell, row);
    }
    const list = element("dl", "", root);
    for (const [name, value] of machineLines(machine)) {
      element("dt", name, list);
      element("dd", value, list);
    }
    copyButton(root, "Copy the result", text);
    element(
      "p",
      "Nothing has been sent: the result is only on this page. To measure again, on battery for example, reload the page.",
      root,
    );
  }
}

/** To the connection test, if that has opened this window: its page shows the answer (#124). */
function tellOpener(answer: string): void {
  const opener = window.opener as Window | null;
  // On the site both have one origin; in development each has a port of its own.
  opener?.postMessage({ measured: answer }, import.meta.env.DEV ? "*" : window.location.origin);
}

const REFRESH_MS = 1000;

/** `&figures` in a session: the same figures in a corner, floor by floor. */
export class Figures {
  private readonly root = element("section", "", document.body);
  private readonly line = element("span", "", this.root);
  private readonly counted = new SessionFrames();
  private shownAt = 0;

  constructor(machine: () => Promise<Machine>) {
    this.root.id = "figures";
    this.root.setAttribute("aria-label", "Frame times");
    // Read ahead: copying has to follow the click at once.
    let about: Machine | undefined;
    const read = (): void => void machine().then((now) => (about = now));
    read();
    // The size of the window may have changed.
    setInterval(read, 10 * REFRESH_MS);
    copyButton(this.root, "Copy", () =>
      about ? report("Wickwardens, a session", this.counted.stretches, about, remarks(about)) : "",
    );
    // What was not drawn is not slow.
    document.addEventListener("visibilitychange", () => this.counted.again());
  }

  /** One frame. `ready`: the game runs, the floor is there. */
  frame(ms: number, ready: boolean, floor: number, lit: boolean, sharp: boolean): void {
    const stretch = this.counted.frame(ms, ready, floor, lit, sharp);
    if (!stretch) return;
    const now = performance.now();
    if (now - this.shownAt < REFRESH_MS) return;
    this.shownAt = now;
    const [, , mean, p95, worst, sixty] = cells(stretch);
    this.line.textContent =
      `Floor ${floor}, lights ${lightsOf(stretch)}: mean ${mean}, p95 ${p95}, ` +
      `slowest ${worst}. 60 a second: ${sixty}`;
  }
}
