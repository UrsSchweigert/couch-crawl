/**
 * Makes `root` look like `next` by changing only what differs. The screens are drawn anew every
 * second: a button that were replaced under a finger would lose the tap, and the keyboard its place.
 */
const HANDLERS = ["onclick", "onchange"] as const;

function same(a: Node, b: Node): boolean {
  if (a.nodeName !== b.nodeName) return false;
  // Another key is another thing: a tap begun on one must not count for the other.
  return !(a instanceof HTMLElement) || a.dataset.key === (b as HTMLElement).dataset.key;
}

function patch(old: Node, next: Node): void {
  if (old.nodeType === Node.TEXT_NODE) {
    if (old.nodeValue !== next.nodeValue) old.nodeValue = next.nodeValue;
    return;
  }
  if (!(old instanceof Element) || !(next instanceof Element)) return;
  for (const { name } of [...old.attributes])
    if (!next.hasAttribute(name)) old.removeAttribute(name);
  for (const { name, value } of [...next.attributes]) {
    if (old.getAttribute(name) !== value) old.setAttribute(name, value);
  }
  if (old instanceof HTMLElement && next instanceof HTMLElement) {
    for (const handler of HANDLERS) old[handler] = next[handler] as never;
  }
  if (old instanceof HTMLInputElement && next instanceof HTMLInputElement) {
    old.checked = next.checked;
  }
  morph(old, [...next.childNodes]);
}

export function morph(root: Element, next: readonly Node[]): void {
  next.forEach((node, i) => {
    const old = root.childNodes[i];
    if (!old) root.append(node);
    else if (same(old, node)) patch(old, node);
    else old.replaceWith(node);
  });
  while (root.childNodes.length > next.length) root.lastChild!.remove();
}
