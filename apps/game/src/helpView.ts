/** The H key: every control and every option in one panel. The game goes on behind it. */

import { KeySettings } from "./keySettings";
import { keyMap, say, type KeyAction } from "./keymap";
import { SOLO_APP } from "./soloApp";
import { TOUCH } from "./touch";

export interface Option {
  /** None: only to be clicked. */
  key?: KeyAction;
  name: string;
  /** "on", "off" or whatever it stands at; empty if it only does something. */
  state: () => string;
  toggle: () => void;
  /** Absent: always. */
  shown?: () => boolean;
}

/** In braces the keys (keymap.ts). */
const CONTROLS: readonly (readonly [string, string])[] = [
  ["Click the ground, or {walk}", "walk; hold the button to steer"],
  ["Click a fiend, or {attack}", "attack once; hold to keep attacking"],
  ["{skill1}, {skill2}, {skill3}", "your three skills"],
  ["Click a skill, the potion or dodge below the game", "use it, without a key"],
  ["Ctrl / Cmd + click", "attack towards the pointer without walking; hold to go on"],
  ["Right click", "the skill you used last, at the pointer"],
  ["Click a hurt friend, or their name on the left", "heal them (Cleric)"],
  ["Click a door, or {use}", "open or shut it"],
  ["Click the stairs, or {use} on them", "ready to take them"],
  ["{potion}", "drink the potion"],
  ["{dodge}", "dodge"],
  ["Tab, then Enter or Space", "go to a button and press it; Esc goes back to the game"],
  ["Stand beside a fallen friend", "help them up"],
  ["Stand beside a friend with burrs or no light", "take it off them"],
  ["A golden bell over somebody", "get under it with them, all together"],
];

/** The same on a phone (touch.ts). */
const TOUCHES: readonly (readonly [string, string])[] = [
  ["Your thumb anywhere on the side of the stick", "walk: the stick stands where the thumb lands"],
  [
    "The large button",
    "attack; hold it to go on. It takes the nearest fiend where the stick points",
  ],
  ["A window, tapped", "a skill that aims by itself"],
  ["A window, held", "slide to aim and let go; back onto the window, and nothing happens"],
  ["The boot and the flask", "dodge the way the stick points, and drink the potion"],
  [
    "The button with words",
    "stairs, shrines and doors, when you stand at one; a tap on them works too",
  ],
  [
    "Mend (Cleric)",
    "tap: whoever is hurt most; hold: slide to a healer's face. Or tap their face at the upper left",
  ],
  ["Stand beside a fallen friend", "help them up; your healers do it for you"],
  ["Stand beside a friend with burrs or no light", "take it off them"],
  ["A golden bell over somebody", "get under it with them, all together"],
];

export class HelpView {
  private readonly panel = document.querySelector<HTMLElement>("#help")!;
  private readonly hint = document.querySelector<HTMLButtonElement>("#help-hint")!;
  private readonly keys: KeySettings;
  private readonly rows: { option: Option; button: HTMLButtonElement }[];
  /** Told each time it opens. */
  onOpen: (() => void) | undefined;

  constructor(options: readonly Option[], local: boolean) {
    const list = this.panel.querySelector("dl")!;
    const forComputers = SOLO_APP
      ? TOUCHES
      : local
        ? [...CONTROLS, ["{bot} / {unbot}", "add or remove a bot (local play)"] as const]
        : [
            ...CONTROLS,
            ["{write}", "write to the others; Esc goes back to the game"] as const,
            [
              "{here} / {rescue}",
              "To me, Rescue needed (to those who can help); again to turn it off",
            ] as const,
          ];
    const controls = TOUCH ? TOUCHES : forComputers;
    const terms = controls.map(([keys, text]) => {
      const term = document.createElement("dt");
      const what = document.createElement("dd");
      what.textContent = text;
      list.append(term, what);
      return () => (term.textContent = say(keys));
    });
    const name = (): void => terms.forEach((write) => write());
    keyMap.onChange(name);
    name();
    this.keys = new KeySettings();
    this.rows = options.map((option) => {
      const button = document.createElement("button");
      button.type = "button";
      button.onclick = () => {
        option.toggle();
        this.refresh();
      };
      return { option, button };
    });
    this.panel.querySelector(".options")!.append(...this.rows.map((r) => r.button));
    const close = this.panel.querySelector<HTMLButtonElement>(".close")!;
    for (const button of [this.hint, close]) {
      button.onclick = () => {
        this.toggle();
        button.blur();
      };
    }
  }

  get open(): boolean {
    return !this.panel.hidden;
  }

  toggle(open = !this.open): void {
    const was = this.open;
    this.panel.hidden = !open;
    if (!open) this.keys.stop();
    // The next Tab goes to what is in it, and not to the start of the page.
    else if (!was) this.panel.focus({ preventScroll: true });
    this.hint.ariaPressed = String(open);
    this.refresh();
    if (open && !was) this.onOpen?.();
  }

  /** Once per drawn frame: keys change the options too. */
  refresh(): void {
    if (!this.open) return;
    for (const { option, button } of this.rows) {
      const key = option.key && !TOUCH ? ` (${keyMap.name(option.key)})` : "";
      const state = option.state();
      const text = option.name + (state && `: ${state}`) + key;
      if (button.textContent !== text) button.textContent = text;
      button.hidden = option.shown?.() === false;
    }
  }
}
