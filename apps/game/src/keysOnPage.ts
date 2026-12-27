/** Brings the player's keys from the browser, and writes them on the buttons that name one. */
import { keyMap, say } from "./keymap";
import { browser, read, write } from "./profile";

const KEYS_STORE = "cc.keys";

/** In Chrome and Edge: what this keyboard has on its keys. */
interface WithKeyboard {
  keyboard?: { getLayoutMap?(): Promise<Iterable<[string, string]>> };
}

export function followKeys(online: boolean): void {
  keyMap.place = online ? "session" : "local";
  const named = [...document.querySelectorAll<HTMLElement>("[data-keys]")];
  keyMap.onChange(() => {
    for (const element of named) {
      const text = say(element.dataset.keys!);
      if (element instanceof HTMLInputElement) element.placeholder = text;
      else element.textContent = text;
    }
  });
  keyMap.load(read(browser, KEYS_STORE), (kept) => write(browser, KEYS_STORE, kept));
  void (navigator as WithKeyboard).keyboard
    ?.getLayoutMap?.()
    .then((layout) => keyMap.learn(layout))
    // Not in a frame of another page, for example: then they keep the names they have.
    .catch(() => {});
}
