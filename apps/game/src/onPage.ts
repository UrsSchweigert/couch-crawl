/**
 * Writes to the page only what is not there yet. The views run once per drawn frame, and the browser
 * lays out and paints anew whatever is written, also when it says the same as before. No DOM of its
 * own, so it is tested in Node.
 */
export function write(element: Pick<Node, "textContent">, text: string): void {
  if (element.textContent !== text) element.textContent = text;
}

export function hide(element: { hidden: boolean }, hidden: boolean): void {
  if (element.hidden !== hidden) element.hidden = hidden;
}

type Styled = { style: Pick<CSSStyleDeclaration, "setProperty"> };
/** What was written last: a browser gives colours and long numbers back in other words. */
const written = new WeakMap<Styled, Map<string, string>>();

/** For what nothing else writes to. */
export function style(element: Styled, name: string, value: string): void {
  let last = written.get(element);
  if (!last) written.set(element, (last = new Map()));
  if (last.get(name) === value) return;
  last.set(name, value);
  element.style.setProperty(name, value);
}

/**
 * How full a bar or window is, in whole pixels of the screen: what moves by less cannot be seen, but
 * would be painted. `size` in CSS pixels.
 */
export function inPixels(share: number, size: number, devicePixelRatio: number): number {
  const pixels = Math.max(size * devicePixelRatio, 1);
  return Math.round(share * pixels) / pixels;
}
