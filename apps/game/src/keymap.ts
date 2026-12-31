/**
 * Which key does what: the defaults, what the player has chosen instead, and how a key is called in
 * the texts of the game. Keys are physical `KeyboardEvent.code` values. No DOM, so it is tested in
 * Node; choosing them on the page is keySettings.ts.
 */
import { SOLO_APP } from "./soloApp";
import { TOUCH, forFingers } from "./touch";

interface Row {
  /** In the list of keys. */
  readonly what: string;
  readonly codes: readonly string[];
  /** Only there in a session, or only in local play; else in both. */
  readonly only?: Place;
}
export type Place = "session" | "local";

const row = (what: string, codes: readonly string[], only?: Place): Row => ({
  what,
  codes,
  ...(only ? { only } : {}),
});
/** Never listed in the app for gamers, so it has no words there. */
const inSession = (what: string): string => (SOLO_APP ? "" : what);

export const ACTIONS = {
  up: row("Walk up", ["KeyW", "ArrowUp"]),
  left: row("Walk left", ["KeyA", "ArrowLeft"]),
  down: row("Walk down", ["KeyS", "ArrowDown"]),
  right: row("Walk right", ["KeyD", "ArrowRight"]),
  attack: row("Attack", ["Space"]),
  skill1: row("First skill", ["Digit1"]),
  skill2: row("Second skill", ["Digit2"]),
  skill3: row("Third skill", ["Digit3"]),
  skill4: row("Fourth skill", ["Digit4"]),
  skill5: row("Ultimate", ["Digit5"]),
  dodge: row("Dodge", ["ShiftLeft", "ShiftRight"]),
  potion: row("Drink the potion", ["KeyQ"]),
  use: row("Use a door or the stairs", ["KeyE"]),
  auto: row("Auto-attack", ["KeyF"]),
  marks: row("Attack warnings", ["KeyT"]),
  lights: row("Lighting", ["KeyL"]),
  sound: row("Sound", ["KeyM"]),
  voice: row(inSession("Microphone"), ["KeyV"], "session"),
  here: row(inSession("To me"), ["KeyG"], "session"),
  rescue: row(inSession("Rescue needed"), ["KeyR"], "session"),
  write: row(inSession("Write to the others"), ["Enter", "NumpadEnter"], "session"),
  close: row("Close a card", ["KeyX"]),
  help: row("Help", ["KeyH"]),
  bot: row("Add a bot", ["KeyB"], "local"),
  unbot: row("Remove a bot", ["KeyN"], "local"),
  again: row("New run after the end", ["Enter"], "local"),
} as const satisfies Record<string, Row>;
export type KeyAction = keyof typeof ACTIONS;
const NAMES = Object.keys(ACTIONS) as KeyAction[];
const rowOf = (action: KeyAction): Row => ACTIONS[action];

/** A letter, a digit or one of these; everything else belongs to the browser or the computer. */
const FREE = /^(Key[A-Z]|Digit\d|Numpad\w+|Arrow(Up|Down|Left|Right)|Shift(Left|Right))$/;
const NAMED: Readonly<Record<string, string>> = {
  ...{ Space: "Space", Enter: "Enter", Backspace: "Backspace", Delete: "Delete" },
  ...{ Insert: "Insert", Home: "Home", End: "End", PageUp: "Page Up", PageDown: "Page Down" },
  ...{ Minus: "-", Equal: "=", BracketLeft: "[", BracketRight: "]", Backslash: "\\" },
  ...{ Semicolon: ";", Quote: "'", Backquote: "`", Comma: ",", Period: ".", Slash: "/" },
  ...{ IntlBackslash: "<", IntlRo: "Ro", IntlYen: "Yen" },
};
/** What is not on the key itself. */
const SAID: Readonly<Record<string, string>> = {
  ...{ ArrowUp: "Up arrow", ArrowDown: "Down arrow" },
  ...{ ArrowLeft: "Left arrow", ArrowRight: "Right arrow" },
  ...{ ShiftLeft: "Left Shift", ShiftRight: "Right Shift" },
};
const PAD: Readonly<Record<string, string>> = {
  ...{ Add: "+", Subtract: "-", Multiply: "*", Divide: "/", Decimal: ".", Comma: ",", Equal: "=" },
};

export const canBeKey = (code: string): boolean => FREE.test(code) || code in NAMED;

/** One character, as it is printed on a key: "Z", not "z"; "ß" has no capital there. */
function printed(text: string | undefined): string | undefined {
  if (!text || [...text].length !== 1 || !text.trim()) return undefined;
  const upper = text.toUpperCase();
  return [...upper].length === 1 ? upper : text;
}

export class KeyMap {
  place: Place = "local";
  private chosen: Partial<Record<KeyAction, string>> = {};
  /** What this keyboard has on its keys, by code, where that is known. */
  private readonly layout = new Map<string, string>();
  private readonly listeners: (() => void)[] = [];
  private remember: (kept: string) => void = () => {};

  /** What the browser has kept, and how it goes on doing so. Anything broken in it is left out. */
  load(kept: string | undefined, remember: (kept: string) => void): void {
    this.remember = remember;
    let keys: Record<string, unknown> = {};
    let caps: Record<string, unknown> = {};
    try {
      const read = JSON.parse(kept ?? "{}") as Record<"keys" | "caps", unknown>;
      keys = { ...(read.keys as object) };
      caps = { ...(read.caps as object) };
    } catch {
      // As if nothing had been kept.
    }
    this.chosen = {};
    for (const action of NAMES) {
      const code = keys[action];
      if (typeof code !== "string" || !canBeKey(code)) continue;
      const twice = NAMES.some((a) => this.chosen[a] === code && this.meet(a, action));
      if (!twice) this.chosen[action] = code;
    }
    this.learn(Object.entries(caps).filter((c): c is [string, string] => typeof c[1] === "string"));
  }

  /** What is on the keys of this keyboard: from the browser, or as they are pressed. */
  learn(caps: Iterable<readonly [code: string, cap: string]>): void {
    const learnt = [...caps].flatMap(([code, cap]) => {
      const text = printed(cap);
      // On a French keyboard a digit takes Shift, but it is on the key all the same.
      return text && !/^(Digit|Numpad)/.test(code) && canBeKey(code) ? [[code, text] as const] : [];
    });
    for (const [code, text] of learnt) this.layout.set(code, text);
    // Where letters have changed places it is mostly two and two (Q and A, Y and Z), and without
    // this two keys would be called the same until the other one is pressed.
    for (const [code, text] of learnt) {
      const other = `Key${text}`;
      const letter = /^Key(.)$/.exec(code)?.[1];
      if (letter && other !== code && canBeKey(other) && !this.layout.has(other))
        this.layout.set(other, letter);
    }
    this.tell();
  }

  /** An ordinary press, without Shift: where the browser does not tell the layout, this does. */
  typed(code: string, cap: string): void {
    if (/^(Digit|Numpad)/.test(code) || !canBeKey(code)) return;
    const text = printed(cap);
    if (text && text !== this.capOf(code)) this.learn([[code, text]]);
  }

  onChange(listener: () => void): void {
    this.listeners.push(listener);
  }

  /** The actions there are here, in the order of the list. */
  get actions(): KeyAction[] {
    return NAMES.filter((action) => this.isHere(action));
  }

  get changed(): boolean {
    return Object.keys(this.chosen).length > 0;
  }

  /** None: a key chosen for something else was the default of this. */
  codes(action: KeyAction): readonly string[] {
    const own = this.chosen[action];
    if (own) return [own];
    const taken = (code: string): boolean =>
      NAMES.some((a) => this.chosen[a] === code && this.meet(a, action));
    return rowOf(action).codes.filter((code) => !taken(code));
  }

  /** What this key does here. */
  actionOf(code: string): KeyAction | undefined {
    return NAMES.find((action) => this.isHere(action) && this.codes(action).includes(code));
  }

  /** The key for this from now on; or, if it cannot be, why not. `cap`: what it typed. */
  choose(action: KeyAction, code: string, cap?: string): string | undefined {
    if (!canBeKey(code)) {
      return "That key belongs to the browser or the computer. Press another one.";
    }
    if (cap) this.typed(code, cap);
    // What is only there in the other kind of play cannot be changed here, so it has to give way.
    const other = NAMES.find((a) => a !== action && this.isHere(a) && this.has(a, code));
    if (other) {
      const { what } = rowOf(other);
      return `${this.capOf(code)} is already the key for “${what}”. Press another one, or change that one first.`;
    }
    for (const a of NAMES)
      if (this.chosen[a] === code && this.meet(a, action)) delete this.chosen[a];
    this.chosen[action] = code;
    this.keep();
    return undefined;
  }

  /** What is only there in the other kind of play and has lost its key to this one. */
  robbed(code: string): KeyAction[] {
    return NAMES.filter(
      (a) => !this.isHere(a) && !this.codes(a).length && rowOf(a).codes.includes(code),
    );
  }

  reset(): void {
    this.chosen = {};
    this.keep();
  }

  /** The key as a text names it: the first, if there are two. */
  name(action: KeyAction): string {
    const [first, second] = this.codes(action);
    if (!first) return "no key";
    // Either of the two.
    if (first === "ShiftLeft" && second === "ShiftRight") return "Shift";
    return this.capOf(first);
  }

  /** All its keys, for the list. */
  names(action: KeyAction): string {
    const caps = this.codes(action).map((code) => this.capOf(code));
    return this.name(action) === "Shift" ? "Shift" : caps.join(" or ") || "no key";
  }

  /** Puts the keys into a text: "Press {use}". `{walk}`: the four to walk with. */
  say(text: string): string {
    return (TOUCH ? forFingers(text) : text).replace(/\{(\w+)\}/g, (whole, what: string) => {
      if (what === "walk") return this.walk();
      return what in ACTIONS ? this.name(what as KeyAction) : whole;
    });
  }

  private walk(): string {
    const four = (["up", "left", "down", "right"] as const).map((way) => this.codes(way));
    const letters = four.map(([first]) => (first ? this.capOf(first) : "no key"));
    if (four.every(([first]) => first?.startsWith("Arrow"))) return "the arrow keys";
    // Longer names would run into one another.
    const said = letters.join(letters.every((l) => l.length === 1) ? " " : ", ");
    return four.every((codes) => codes.length === 2) ? `${said} or the arrow keys` : said;
  }

  private capOf(code: string): string {
    const pad = /^Numpad(\w+)$/.exec(code)?.[1];
    if (pad) return `Numpad ${PAD[pad] ?? pad}`;
    return SAID[code] ?? this.layout.get(code) ?? NAMED[code] ?? code.replace(/^(Key|Digit)/, "");
  }

  private has(action: KeyAction, code: string): boolean {
    return this.codes(action).includes(code);
  }

  private isHere(action: KeyAction): boolean {
    const { only } = rowOf(action);
    return !only || only === this.place;
  }

  /** Whether both can be there at once: only then one key cannot do for both. */
  private meet(a: KeyAction, b: KeyAction): boolean {
    const [one, two] = [rowOf(a).only, rowOf(b).only];
    return !one || !two || one === two;
  }

  private keep(): void {
    const caps = Object.fromEntries(
      Object.values(this.chosen).flatMap((code) => {
        const cap = this.layout.get(code);
        return cap ? [[code, cap]] : [];
      }),
    );
    this.remember(JSON.stringify({ keys: this.chosen, caps }));
    this.tell();
  }

  private tell(): void {
    for (const listener of this.listeners) listener();
  }
}

/** The one of this page. */
export const keyMap = new KeyMap();
export const say = (text: string): string => keyMap.say(text);
