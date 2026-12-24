/** H: every control and every option in one panel. The game goes on behind it. */

export interface Option {
  /** None: only to be clicked. */
  key?: string;
  name: string;
  /** "on", "off" or whatever it stands at. */
  state: () => string;
  toggle: () => void;
  /** Absent: always. */
  shown?: () => boolean;
}

const CONTROLS: readonly (readonly [string, string])[] = [
  ["Click the ground, or WASD / arrow keys", "walk; hold the button to steer"],
  ["Click a fiend, or Space", "attack once; hold to keep attacking"],
  ["1, 2, 3", "your three skills"],
  ["Ctrl / Cmd + click", "attack towards the pointer without walking; hold to go on"],
  ["Right click", "the skill you used last, at the pointer"],
  ["Click a hurt friend, or their name on the left", "heal them (Cleric)"],
  ["Click a door, or E", "open or shut it"],
  ["Click the stairs, or E on them", "ready to take them"],
  ["Q", "drink the potion"],
  ["Shift", "dodge"],
  ["Stand beside a fallen friend", "help them up"],
  ["Stand beside a friend with burrs or no light", "take it off them"],
  ["A golden bell over somebody", "get under it with them, all together"],
];

export class HelpView {
  private readonly panel = document.querySelector<HTMLElement>("#help")!;
  private readonly hint = document.querySelector<HTMLButtonElement>("#help-hint")!;
  private readonly rows: { option: Option; button: HTMLButtonElement }[];

  constructor(options: readonly Option[], local: boolean) {
    const list = this.panel.querySelector("dl")!;
    const controls = local
      ? [...CONTROLS, ["B / N", "add or remove a bot (local play)"] as const]
      : [
          ...CONTROLS,
          ["Enter", "write to the others; Esc goes back to the game"] as const,
          ["G / R", "To me, Rescue needed (to those who can help); again to turn it off"] as const,
        ];
    for (const [keys, text] of controls) {
      const term = document.createElement("dt");
      const what = document.createElement("dd");
      term.textContent = keys;
      what.textContent = text;
      list.append(term, what);
    }
    this.rows = options.map((option) => {
      const button = document.createElement("button");
      button.type = "button";
      button.onclick = () => {
        option.toggle();
        button.blur();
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
    this.panel.hidden = !open;
    this.hint.ariaPressed = String(open);
    this.refresh();
  }

  /** Once per drawn frame: keys change the options too. */
  refresh(): void {
    if (!this.open) return;
    for (const { option, button } of this.rows) {
      const key = option.key ? ` (${option.key})` : "";
      const text = `${option.name}: ${option.state()}${key}`;
      if (button.textContent !== text) button.textContent = text;
      button.hidden = option.shown?.() === false;
    }
  }
}
