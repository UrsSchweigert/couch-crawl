/** In the help panel: which key does what, another one for each, and the way back (keymap.ts). */
import { ACTIONS, keyMap, type KeyAction } from "./keymap";
import { SOLO_APP } from "./soloApp";

const ASK = "Press a key…";

export class KeySettings {
  private readonly box = document.querySelector<HTMLDetailsElement>("#keys")!;
  private readonly list = this.box.querySelector<HTMLElement>(".list")!;
  private readonly note = this.box.querySelector<HTMLElement>(".note")!;
  private readonly defaults = this.box.querySelector<HTMLButtonElement>(".defaults")!;
  private readonly buttons = new Map<KeyAction, HTMLButtonElement>();
  /** The next key pressed is for this. */
  private asking: KeyAction | undefined;

  constructor() {
    const rows = keyMap.actions.map((action) => {
      const button = document.createElement("button");
      button.type = "button";
      button.onclick = () => this.ask(this.asking === action ? undefined : action);
      this.buttons.set(action, button);
      const row = document.createElement("div");
      const what = document.createElement("span");
      what.textContent = ACTIONS[action].what;
      row.append(what, button);
      return row;
    });
    this.list.prepend(...rows);
    this.defaults.onclick = () => {
      this.ask(undefined);
      keyMap.reset();
      this.say("All keys are as they were at first.", undefined);
    };
    this.box.ontoggle = () => this.stop();
    // Before the game hears of it, and whatever has the focus.
    window.addEventListener("keydown", (event) => this.heard(event), { capture: true });
    window.addEventListener("pointerdown", (event) => {
      if (!this.box.contains(event.target as Node)) this.stop();
    });
    window.addEventListener("blur", () => this.stop());
    keyMap.onChange(() => this.refresh());
    this.refresh();
  }

  /** As if nothing had been asked for. */
  stop(): void {
    if (this.asking) this.ask(undefined);
  }

  private ask(action: KeyAction | undefined): void {
    this.asking = action;
    this.refresh();
    if (action) this.say(`The new key for “${ACTIONS[action].what}”? Esc leaves it as it is.`);
    else this.say("");
  }

  private heard(event: KeyboardEvent): void {
    const action = this.asking;
    if (!action || this.list.getClientRects().length === 0) return;
    // Tab goes on to the next button, and with it the question is over.
    if (event.code === "Tab") return this.stop();
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.repeat) return;
    if (event.code === "Escape") return this.stop();
    const refused = keyMap.choose(action, event.code, event.shiftKey ? undefined : event.key);
    if (refused) return this.say(refused, action, true);
    this.asking = undefined;
    this.refresh();
    // The next Space is for the game, and does not ask again.
    this.buttons.get(action)!.blur();
    const lost = keyMap.robbed(event.code).map((a) => `“${ACTIONS[a].what}”`);
    const where = !SOLO_APP && keyMap.place === "local" ? "In a session" : "When you play alone";
    this.say(
      `“${ACTIONS[action].what}” is now ${keyMap.names(action)}.` +
        (lost.length > 0 ? ` ${where}, ${lost.join(" and ")} has no key then.` : ""),
      action,
    );
  }

  /** Under the row it is about. */
  private say(text: string, about = this.asking, refused = false): void {
    const row = about && this.buttons.get(about)!.parentElement!;
    if (row) row.after(this.note);
    else this.list.append(this.note);
    this.note.textContent = text;
    this.note.classList.toggle("refused", refused);
    if (text) this.note.scrollIntoView({ block: "nearest" });
  }

  private refresh(): void {
    for (const [action, button] of this.buttons) {
      const asked = action === this.asking;
      button.textContent = asked ? ASK : keyMap.names(action);
      button.setAttribute("aria-pressed", String(asked));
      button.setAttribute("aria-label", `${ACTIONS[action].what}: ${button.textContent}`);
    }
    this.defaults.disabled = !keyMap.changed;
  }
}
