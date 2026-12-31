/** The own hero's health, class resource, skills and potion, under the play area. */
import { Button } from "@couch-crawl/protocol";
import { RESOURCE_MAX } from "@couch-crawl/sim";
import { iconImage } from "./effectsIcons";
import { LOOKS, hudSlots, type IconName, type SlotState } from "./hudState";
import { cssColor } from "./playerColors";
import { hide, inPixels, style, write } from "./onPage";
import { TOUCH } from "./touch";

export interface OwnState extends SlotState {
  health: number;
  most: number;
  /** The skill on the right mouse button, 0 to 4. */
  right: number;
}

interface SlotView {
  slot: HTMLElement;
  picture: HTMLElement;
  icon?: IconName;
  time: HTMLElement;
  key: HTMLElement;
  name: HTMLElement;
  /** How many potions are left. */
  count?: HTMLElement;
}

/** What each window does: the four skills, the ultimate, the potion and the dodge. */
const BUTTONS = [
  ...[Button.Skill1, Button.Skill2, Button.Skill3, Button.Skill4, Button.Skill5],
  ...[Button.Potion, Button.Dodge],
];
/** What the style of a window goes by. */
const KINDS: Partial<Record<number, string>> = {
  [Button.Skill5]: "ultimate",
  [Button.Potion]: "supply",
};

/** How high the light in a window rises, in CSS pixels (`.shade` in game.css). */
const WINDOW = 75;

const percent = (share: number): string => `${Math.min(Math.max(share, 0), 1) * 100}%`;

export class Hud {
  private readonly panel = document.querySelector<HTMLElement>("#bar")!;
  private readonly health = this.panel.querySelector<HTMLElement>(".health")!;
  private readonly resource = this.panel.querySelector<HTMLElement>(".resource")!;
  private readonly slots: SlotView[];
  private shown = "";

  /** `use`: one of them has been clicked. On a phone thumbView.ts listens to them instead. */
  constructor(use: (button: number) => void) {
    this.slots = BUTTONS.map((button) => {
      const slot = document.createElement("button");
      slot.type = "button";
      slot.className = KINDS[button] ?? "";
      // The keyboard has a key for each.
      slot.tabIndex = -1;
      const press = (): void => {
        slot.blur();
        use(button);
      };
      if (!TOUCH) slot.onclick = press;
      const part = (name: string): HTMLElement => {
        const element = document.createElement("span");
        element.className = name;
        slot.append(element);
        return element;
      };
      part("shade");
      return {
        slot,
        picture: part("picture"),
        time: part("time"),
        key: part("key"),
        name: part("name"),
        ...(button === Button.Potion ? { count: part("count") } : {}),
      };
    });
    this.panel.querySelector(".slots")!.replaceChildren(...this.slots.map((s) => s.slot));
  }

  /** Once per drawn frame. */
  draw(state: OwnState | undefined): void {
    hide(this.panel, state === undefined);
    if (!state) return;
    const slots = hudSlots(state);
    const { health, most, resource, heroClass, right } = state;
    const key = JSON.stringify([slots, health, most, resource, heroClass, right]);
    if (key === this.shown) return;
    this.shown = key;
    const look = LOOKS[heroClass];
    const color = cssColor(look.color);
    const numbers = `${health} / ${most}`;
    fill(this.health, health / most, TOUCH ? numbers : `Health ${numbers}`);
    this.health.classList.toggle("low", health <= most / 3);
    fill(this.resource, resource / RESOURCE_MAX, `${look.resource} ${resource}`);
    style(this.resource.querySelector("i")!, "background-color", color);
    slots.forEach((slot, i) => {
      const view = this.slots[i]!;
      if (view.icon !== slot.icon) {
        view.icon = slot.icon;
        view.picture.replaceChildren(iconImage(slot.icon));
      }
      view.slot.classList.toggle("starved", slot.starved);
      view.slot.classList.toggle("cooling", slot.cooling > 0);
      view.slot.classList.toggle("active", slot.active > 0);
      // The window fills with light as the cooldown runs, and drains while a skill goes on.
      const lit = slot.active || (slot.cooling > 0 ? 1 - slot.cooling : 0);
      style(view.slot, "--fill", String(inPixels(lit, WINDOW, devicePixelRatio)));
      write(view.time, slot.seconds > 0 ? String(slot.seconds) : "");
      write(view.key, slot.key);
      if (view.count) write(view.count, String(slot.count));
      view.slot.classList.toggle("none", slot.count === 0);
      view.key.classList.toggle("right", i === right);
      if (TOUCH) {
        // The windows of a phone show no words.
        const label = slot.count === undefined ? slot.name : `${slot.name}, ${slot.count} left`;
        if (view.slot.ariaLabel !== label) view.slot.ariaLabel = label;
        return;
      }
      const title = `Click to use it${i === right ? ". Also on the right mouse button" : ""}`;
      if (view.slot.title !== title) view.slot.title = title;
      write(view.name, slot.name);
    });
  }
}

function fill(bar: HTMLElement, share: number, text: string): void {
  style(bar.querySelector("i")!, "width", percent(share));
  write(bar.querySelector("span")!, text);
}
