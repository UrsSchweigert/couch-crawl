/** What the booking pages and the session's screens are made of. Words go in as text only. */
import { icon, type IconName } from "./session/icons";

export function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  text = "",
  className = "",
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

export function box(className: string, ...inside: (Node | string)[]): HTMLDivElement {
  const node = element("div", "", className);
  node.append(...inside);
  return node;
}

export function tapped(node: HTMLButtonElement, tap: () => void): HTMLButtonElement {
  node.type = "button";
  node.onclick = tap;
  return node;
}

/** The room behind everything (screens.css); dim where there is much to read. */
export type Room = "crypt" | "moss" | "ice" | "hall";
export function setRoom(room: Room, dim = false): void {
  document.body.dataset.room = room;
  document.body.classList.toggle("dim", dim);
}

export type Tone = "amber" | "ruby" | "emerald";

/** Fills a button or link with an icon in a ring, a name and a line under it. */
export function fillPlaque(node: HTMLElement, name: IconName, words: string, sub = ""): void {
  const ring = element("span", "", "ring");
  ring.append(icon(name, 32));
  const text = element("span");
  text.append(element("b", words), ...(sub ? [" ", element("small", sub)] : []));
  node.replaceChildren(ring, text);
}

/** The one large button of a screen. */
export function plaque(
  name: IconName,
  words: string,
  sub: string,
  tap: () => void,
  tone: Tone = "amber",
): HTMLButtonElement {
  const node = element("button", "", `plaque ${tone}`);
  fillPlaque(node, name, words, sub);
  return tapped(node, tap);
}

/** A line that leads further, or does one thing. */
export function line(
  name: IconName,
  words: string,
  sub: string,
  tap: () => void,
  className = "",
): HTMLButtonElement {
  const node = element("button", "", `line ${className}`.trim());
  const text = element("span");
  text.append(words, ...(sub ? [" ", element("small", sub)] : []));
  node.append(icon(name, 30), text);
  return tapped(node, tap);
}

/** A thin brass rule with stones. */
export function rule(): HTMLElement {
  const node = element("div", "", "rule");
  node.setAttribute("aria-hidden", "true");
  node.append(element("i"), element("i"), element("i"));
  return node;
}
