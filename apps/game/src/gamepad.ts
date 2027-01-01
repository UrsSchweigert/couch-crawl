/**
 * A game controller on a phone or tablet (docs/specs/solo-app.md, "Settings"): in play it does what the
 * thumbs do, with the same automatic aim; in a panel it goes from button to button. It asks the browser
 * once per picture, and only while a controller is there. What it reads is tested in Node.
 */
import { Button } from "@couch-crawl/protocol";
import type { Thumbs } from "./thumbs";
import type { Point } from "./view";

/** By the numbers of the browsers' "standard" layout, named as on an Xbox controller. */
export const PAD = {
  ...{ a: 0, b: 1, x: 2, y: 3, l1: 4, r1: 5, l2: 6, r2: 7, select: 8, start: 9 },
  /** The left and the right stick, pressed. */
  ...{ l3: 10, r3: 11 },
  ...{ up: 12, down: 13, left: 14, right: 15 },
} as const;
export type PadButton = keyof typeof PAD;
const NAMES = Object.keys(PAD) as PadButton[];

/** As much of a controller as this looks at. */
export interface PadLike {
  buttons: readonly { pressed: boolean }[];
  axes: readonly number[];
}

/** A stick that nobody touches is seldom quite in its middle. */
const REST = 0.3;
/** A way held down in a menu goes on after the first, then after each of the second, in ms. */
const AGAIN_FIRST = 400;
const AGAIN = 160;

export interface Pressed {
  /** Since the last look. */
  down: ReadonlySet<PadButton>;
  up: ReadonlySet<PadButton>;
  /** Where the left stick or the cross points, as on the screen, with a length of 1. */
  way: Point | undefined;
  /** One step in a menu, now. */
  step: Point | undefined;
  /** How far the right stick is pushed up or down. */
  scroll: number;
}

export class PadReader {
  private held = new Set<PadButton>();
  private heading = "";
  private due = 0;

  /** `now` in milliseconds. */
  read({ buttons, axes }: PadLike, now: number): Pressed {
    const held = new Set(NAMES.filter((name) => buttons[PAD[name]]?.pressed));
    const down = new Set([...held].filter((name) => !this.held.has(name)));
    const up = new Set([...this.held].filter((name) => !held.has(name)));
    this.held = held;
    const cross = {
      x: Number(held.has("right")) - Number(held.has("left")),
      y: Number(held.has("down")) - Number(held.has("up")),
    };
    const stick = { x: axes[0] ?? 0, y: axes[1] ?? 0 };
    const pushed = cross.x || cross.y ? cross : stick;
    const length = Math.hypot(pushed.x, pushed.y);
    const way = length > REST ? { x: pushed.x / length, y: pushed.y / length } : undefined;
    const lean = axes[3] ?? 0;
    return { down, up, way, step: this.step(way, now), scroll: Math.abs(lean) > REST ? lean : 0 };
  }

  private step(way: Point | undefined, now: number): Point | undefined {
    const sideways = !!way && Math.abs(way.x) > Math.abs(way.y);
    const to = way && {
      x: sideways ? Math.sign(way.x) : 0,
      y: sideways ? 0 : Math.sign(way.y),
    };
    const heading = to ? `${to.x},${to.y}` : "";
    if (heading !== this.heading) {
      this.heading = heading;
      this.due = now + AGAIN_FIRST;
      return to;
    }
    if (!to || now < this.due) return undefined;
    this.due = now + AGAIN;
    return to;
  }
}

interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}
const middle = ({ left, top, width, height }: Box): Point => ({
  x: left + width / 2,
  y: top + height / 2,
});

/** Which of the boxes is next from this one that way; -1: none. What lies straight ahead goes first. */
export function nextBox(from: Box, step: Point, boxes: readonly Box[]): number {
  const at = middle(from);
  let [best, least] = [-1, Infinity];
  boxes.forEach((box, i) => {
    const to = middle(box);
    const [dx, dy] = [to.x - at.x, to.y - at.y];
    const ahead = dx * step.x + dy * step.y;
    if (ahead <= 1) return;
    const cost = ahead + 3 * Math.abs(dx * step.y + dy * step.x);
    if (cost < least) [best, least] = [i, cost];
  });
  return best;
}

const TAPS: Partial<Record<PadButton, (thumbs: Thumbs) => void>> = {
  a: (thumbs) => thumbs.attack(true),
  b: (thumbs) => thumbs.tap(Button.Dodge),
  x: (thumbs) => thumbs.use(0),
  y: (thumbs) => thumbs.use(1),
  r1: (thumbs) => thumbs.use(2),
  l1: (thumbs) => thumbs.tap(Button.Potion),
  l2: (thumbs) => thumbs.use(3),
  // Not the left one too: whoever walks with it presses it unmeant.
  r3: (thumbs) => thumbs.use(4),
  r2: (thumbs) => thumbs.tap(Button.Use),
};

/** What a controller does while there is something to play. */
export function playWith(thumbs: Thumbs, { down, up, way }: Pressed): void {
  thumbs.padWay = way;
  for (const name of down) TAPS[name]?.(thumbs);
  if (up.has("a")) thumbs.attack(false);
}

/** The first that can be seen lies over the others. */
const PANELS = [
  ...["#unlock", "#help", "#intro", "#summary", "#camp"],
  ...["#leaf", "#title", "#phone-start", "#prologue", "#welcome"],
];
const CHOICES = "button:enabled, input:enabled, summary, #leaf a";
/** What B does in a panel, the first of these that is there: a page back goes before out of the panel. */
const BACK = [".leads-back", ".close", ".asking .main"];
/** Where A begins: at the card that has been marked, else at the first of the others. */
const MARKED = ".cards [aria-pressed=true]";
const FIRST = ".main, .close, [type=submit], input:checked, .cards button, .ware";

let player: { thumbs: Thumbs; able: () => boolean } | undefined;
/** The game is there; `able`: whether the hero can act now. */
export function padPlays(thumbs: Thumbs, able: () => boolean): void {
  player = { thumbs, able };
}

const seen = (element: HTMLElement): boolean =>
  element.getClientRects().length > 0 && getComputedStyle(element).visibility !== "hidden";

/** What had the focus last: what has been bought may lose it, and the way goes on from there. */
let last: HTMLElement | undefined;

function inPanel(panel: HTMLElement, { down, step, scroll }: Pressed): void {
  const body = panel.querySelector<HTMLElement>(".body") ?? panel;
  if (scroll) body.scrollBy(0, scroll * 12);
  // It has only just opened: the press was meant for what was there before (freshPanels.ts).
  if (panel.hasAttribute("data-fresh")) return;
  const all = [...panel.querySelectorAll<HTMLElement>(CHOICES)].filter(seen);
  const on = all.find((one) => one === document.activeElement);
  last = on ?? (last && panel.contains(last) && seen(last) ? last : undefined);
  const first =
    all.find((one) => one.matches(MARKED)) ?? all.find((one) => one.matches(FIRST)) ?? all[0];
  if (step) {
    const others = all.filter((one) => one !== last);
    const next = last
      ? others[
          nextBox(
            last.getBoundingClientRect(),
            step,
            others.map((one) => one.getBoundingClientRect()),
          )
        ]
      : first;
    if (next) next.focus();
    else body.scrollBy(0, step.y * 60);
  }
  if (down.has("a")) {
    if (on) {
      on.click();
      // Many buttons give the focus back to the game when they are clicked, for the sake of the space
      // bar. A controller has nothing else to know its place by.
      if (on.isConnected && seen(on)) on.focus({ preventScroll: true });
    }
    // The film of a boss, where a tap anywhere brings the button.
    else if (!first) panel.click();
    else first.focus();
  }
  const within = (selector: string): HTMLElement | undefined =>
    [...panel.querySelectorAll<HTMLElement>(selector)].find(seen);
  if (down.has("b")) {
    const back = BACK.map(within).find((one) => one);
    back?.click();
  } else if (down.has("start") && panel.id === "help") within(".close")?.click();
}

function look(pressed: Pressed): void {
  const { down, way } = pressed;
  // The ring round what is chosen is for a controller only (theme/playphone.css).
  if (down.size > 0 || way) document.documentElement.classList.add("with-pad");
  const panel = PANELS.map((id) => document.querySelector<HTMLElement>(id)).find(
    (one) => one && !one.hidden && seen(one),
  );
  if (panel) {
    inPanel(panel, pressed);
    return;
  }
  if (!player) return;
  if (player.able()) playWith(player.thumbs, pressed);
  // Also while the hero is down, but not before there is something to pause.
  const loading = document.querySelector<HTMLElement>("#loading");
  if (loading && seen(loading)) return;
  if (down.has("start")) document.querySelector<HTMLElement>("#help-hint")?.click();
  else if (down.has("select")) document.querySelector<HTMLElement>("#map-open")?.click();
}

/** Nothing is held on a controller that is not there. */
const GONE: PadLike = { buttons: [], axes: [] };

export function followGamepads(): void {
  let reader = new PadReader();
  let going = false;
  const next = (now: number): void => {
    const pads = [...navigator.getGamepads()].filter((pad) => pad?.connected);
    const pad = pads.find((one) => one!.mapping === "standard") ?? pads[0];
    going = !!pad;
    if (!pad) {
      // Else the hero goes on attacking, and the next controller begins with what this one held.
      if (player) playWith(player.thumbs, reader.read(GONE, now));
      reader = new PadReader();
      return;
    }
    look(reader.read(pad, now));
    requestAnimationFrame(next);
  };
  window.addEventListener("gamepadconnected", () => {
    if (going) return;
    going = true;
    requestAnimationFrame(next);
  });
  window.addEventListener(
    "pointerdown",
    () => document.documentElement.classList.remove("with-pad"),
    true,
  );
}
