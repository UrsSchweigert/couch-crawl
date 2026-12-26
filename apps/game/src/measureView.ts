/** What `?measure` and `&figures` show: how far it is, the result, and the figures in a session. */
import "./theme/measure.css";
import {
  Frames,
  cells,
  lightsOf,
  machineLines,
  remarks,
  report,
  verdict,
  type Machine,
  type Stretch,
} from "./frames";
import { SETTLE_MS, type Run } from "./measure";

const param = (name: string): boolean => new URLSearchParams(window.location.search).has(name);
export const wantsMeasure = (): boolean => param("measure");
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
    root.setAttribute("aria-label", "Measuring the game");
    element("b", "Measuring the game on this computer", root);
    element(
      "p",
      "It runs by itself for about three minutes. Leave this window open and in front.",
      root,
    );
    this.bar = element("progress", "", root);
    this.bar.setAttribute("aria-label", "Measured");
    this.bar.value = 0;
    this.state = element("p", "Loading the game", root);
  }

  /** Once a frame. */
  show(run: Run): void {
    const { part } = run;
    if (!part) return;
    this.root.classList.add("running");
    this.bar.value = run.share;
    const words = `Floor ${part.floor}, lights ${part.lit ? "on" : "off"}. About ${run.secondsLeft} s left, plus loading`;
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
    const { root } = this;
    const answer = verdict(run.done, machine);
    const notes = remarks(machine, run.interruptions);
    root.className = "result";
    root.setAttribute("aria-label", "The result");
    root.replaceChildren();
    element("h1", answer, root);
    for (const note of notes) element("p", note, root);
    const table = element("table", "", root);
    const head = element("tr", "", element("thead", "", table));
    for (const name of ["Floor", "Lights", "Mean", "19 of 20 within", "Slowest", "60 a second"]) {
      element("th", name, head).scope = "col";
    }
    const body = element("tbody", "", table);
    for (const stretch of run.done) {
      const row = element("tr", "", body);
      for (const cell of cells(stretch)) element("td", cell, row);
    }
    const list = element("dl", "", root);
    for (const [name, value] of machineLines(machine)) {
      element("dt", name, list);
      element("dd", value, list);
    }
    copyButton(root, "Copy the result", () =>
      report(`Wickwardens, measured by itself. ${answer}`, run.done, machine, notes),
    );
    element(
      "p",
      "Nothing has been sent: the result is only on this page. To measure again, on battery for example, reload the page.",
      root,
    );
  }
}

const REFRESH_MS = 1000;

/** `&figures` in a session: the same figures in a corner, floor by floor. */
export class Figures {
  private readonly root = element("section", "", document.body);
  private readonly line = element("span", "", this.root);
  private readonly stretches = new Map<string, Stretch>();
  private quiet = 0;
  private last = "";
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
      about
        ? report("Wickwardens, a session", [...this.stretches.values()], about, remarks(about))
        : "",
    );
    // What was not drawn is not slow.
    document.addEventListener("visibilitychange", () => (this.quiet = 0));
  }

  /** One frame. `ready`: the game runs, the floor is there. */
  frame(ms: number, ready: boolean, floor: number, lit: boolean, sharp: boolean): void {
    const key = `${floor} ${lit} ${sharp}`;
    // Counted a while after every change.
    if (key !== this.last || !ready) this.quiet = 0;
    else this.quiet += ms;
    this.last = key;
    if (this.quiet < SETTLE_MS) return;
    let stretch = this.stretches.get(key);
    if (!stretch) {
      stretch = { floor, lit, sharp, frames: new Frames() };
      this.stretches.set(key, stretch);
    }
    stretch.frames.add(ms);
    const now = performance.now();
    if (now - this.shownAt < REFRESH_MS) return;
    this.shownAt = now;
    const [, , mean, p95, worst, sixty] = cells(stretch);
    this.line.textContent =
      `Floor ${floor}, lights ${lightsOf(stretch)}: mean ${mean}, p95 ${p95}, ` +
      `slowest ${worst}. 60 a second: ${sixty}`;
  }
}
