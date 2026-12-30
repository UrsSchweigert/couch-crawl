/** Name and colour as this browser remembers them. The tab's own name comes first on a reload. */
import { cleanName, isColor } from "@couch-crawl/protocol";

const NAME_KEY = "cc.name";
const COLOR_KEY = "cc.color";

export const tab = (): Storage => window.sessionStorage;
export const browser = (): Storage => window.localStorage;

/** Storage can be blocked by the browser; the game then only forgets. */
export function read(storage: () => Storage, key: string): string | undefined {
  try {
    return storage().getItem(key) ?? undefined;
  } catch {
    return undefined;
  }
}
export function write(storage: () => Storage, key: string, value: string): void {
  try {
    storage().setItem(key, value);
  } catch {
    // Nothing to do.
  }
}

/** What is on for everybody but those who have switched it off. */
export const switchedOn = (storage: () => Storage, key: string): boolean =>
  read(storage, key) !== "0";

export function forget(storage: () => Storage, key: string): void {
  try {
    storage().removeItem(key);
  } catch {
    // Nothing to do.
  }
}

export const nameIn = (storage: () => Storage): string => cleanName(read(storage, NAME_KEY) ?? "");
export const rememberName = (storage: () => Storage, name: string): void =>
  write(storage, NAME_KEY, name);

export function wishedColor(): number | undefined {
  const stored = read(browser, COLOR_KEY);
  const color = stored === undefined ? undefined : Number(stored);
  return isColor(color) ? color : undefined;
}
export const rememberColor = (color: number): void => write(browser, COLOR_KEY, String(color));
