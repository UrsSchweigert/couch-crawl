/**
 * The merchant's barrow in the camp: a card for every ware, whom polish is for, and what has been
 * bought. The cards stay the same elements, so that a vote coming in does not swallow a click.
 */
import type { ShopAct } from "@couch-crawl/protocol";
import {
  polishChoices,
  receipt,
  shopWords,
  wareCards,
  type Choice,
  type Press,
  type ShopView,
  type WareCard,
} from "./shopText";
import { fill } from "./language";
import { hide, write } from "./onPage";
import { TOUCH } from "./touch";

const RECEIPT_MS = 4000;
/** After a card has come to mean something else, a click was still meant for what it was before. */
const SETTLE_MS = 400;
/** 1 to 3 are the boons. */
const FIRST_KEY = 4;

/** Windows of this height or less are low, in pixels; with more wares than a few also higher ones. */
const LOW = 560;
const LOW_FOR_MANY = 960;
const FEW_WARES = 3;

class Card {
  readonly box = document.createElement("div");
  private readonly main = document.createElement("button");
  private readonly name = document.createElement("b");
  private readonly text = document.createElement("span");
  private readonly status = document.createElement("em");
  private readonly label = document.createElement("strong");
  private readonly back = document.createElement("button");
  private readonly other = document.createElement("button");
  private card: WareCard | undefined;
  private meaning = "";
  private changed = 0;

  constructor(private readonly press: (press: Press) => void) {
    this.main.append(this.name, this.text, this.status, this.label);
    this.main.className = "ware";
    const small = document.createElement("div");
    small.append(this.back, this.other);
    this.box.append(this.main, small);
    for (const [button, what] of [
      [this.main, "press"],
      [this.back, "back"],
      [this.other, "other"],
    ] as const) {
      button.type = "button";
      button.onclick = () => {
        // Or the space bar would press it again.
        button.blur();
        this.use(what);
      };
    }
  }

  /** What the card, or one of the small buttons under it, now stands for. */
  use(what: "press" | "back" | "other"): void {
    const wanted = this.card?.[what];
    if (wanted && performance.now() - this.changed >= SETTLE_MS) this.press(wanted);
  }

  show(card: WareCard, key: number): void {
    this.card = card;
    const meaning = JSON.stringify([card.press, card.back, card.other]);
    if (meaning !== this.meaning) {
      this.meaning = meaning;
      this.changed = performance.now();
    }
    this.box.style.order = String(card.ware);
    write(this.name, (TOUCH ? "" : `${key}. `) + card.name);
    write(this.text, card.text);
    write(this.status, card.status);
    write(this.label, card.label);
    const { takeBack, somebodyElse } = shopWords().buttons;
    write(this.back, takeBack);
    write(this.other, somebodyElse);
    this.main.disabled = !card.press;
    this.main.classList.toggle("open", card.open);
    this.main.classList.toggle("live", card.live);
    hide(this.back, !card.back);
    hide(this.other, !card.other);
  }
}

export class BarrowView {
  private readonly box = document.querySelector<HTMLElement>("#camp .barrow")!;
  private readonly title = this.box.querySelector<HTMLElement>("h2 b")!;
  private readonly pot = this.box.querySelector<HTMLElement>("h2 span")!;
  private readonly greeting = this.box.querySelector<HTMLElement>(".greeting")!;
  private readonly row = this.box.querySelector<HTMLElement>(".wares")!;
  private readonly whom = this.box.querySelector<HTMLElement>(".whom")!;
  private readonly question = this.whom.querySelector<HTMLElement>("b")!;
  private readonly leave = this.whom.querySelector<HTMLButtonElement>("button")!;
  private readonly names = this.whom.querySelector<HTMLElement>("div")!;
  private readonly receipt = this.box.querySelector<HTMLElement>(".receipt")!;
  private readonly done = document.querySelector<HTMLButtonElement>("#camp .done")!;
  /** The same line over the game, when the camp is over before it could be read. */
  private readonly after = document.querySelector<HTMLElement>("#bought")!;
  private readonly cards = new Map<number, Card>();
  /** The wares as they are shown. */
  private order: number[] = [];
  /** A number key is being pressed, and the names are to have the focus as they come. */
  private byKey = false;
  private toNames = false;
  private asking = false;
  private choices = "";
  /** The floor whose purchases have been told, and how many. */
  private told: { floor: unknown; count: number } | undefined;
  private news: ShopView["shop"]["bought"] = [];
  private receiptView: ShopView | undefined;
  private until = 0;

  constructor(private readonly act: (act: ShopAct, ware: number, target: number) => void) {
    this.done.onclick = () => {
      this.done.blur();
      this.act("done", -1, -1);
    };
    this.leave.onclick = () => (this.asking = false);
  }

  /** Once per drawn frame, also after the camp: `floor` is another one on every floor. */
  show(view: ShopView | undefined, floor: unknown, camping: boolean, first: boolean): void {
    this.tell(view, floor);
    const fresh = performance.now() < this.until;
    // Its room stays, so that nothing moves under a click.
    this.receipt.classList.toggle("fresh", fresh);
    hide(this.after, !fresh || camping);
    const cards = view && camping ? wareCards(view) : [];
    // Little room: small letters, and the boons make room for the merchant once one is picked. On a
    // phone they always do (theme/playphone.css).
    const low = cards.length > FEW_WARES ? LOW_FOR_MANY : LOW;
    this.box.parentElement!.classList.toggle("low", !TOUCH && window.innerHeight <= low);
    if (!view || !camping) {
      this.asking = false;
      return;
    }
    const words = shopWords();
    write(this.title, words.barrow);
    write(this.pot, fill(words.pot, { gold: view.gold }));
    write(this.question, words.whom);
    write(this.leave, words.buttons.back);
    write(this.done, TOUCH ? words.buttons.done.replace(" (0)", "") : words.buttons.done);
    hide(this.greeting, !first);
    write(this.greeting, words.greeting);
    const done = (view.shop.shopped & (1 << view.own)) !== 0;
    this.done.disabled = done;
    this.done.setAttribute("aria-pressed", String(done));

    this.order = cards.map((c) => c.ware);
    cards.forEach((card, i) => {
      let shown = this.cards.get(card.ware);
      if (!shown) {
        shown = new Card((press) => this.press(press));
        this.cards.set(card.ware, shown);
        this.row.append(shown.box);
      }
      shown.box.hidden = false;
      shown.show(card, FIRST_KEY + i);
    });
    for (const [ware, card] of this.cards)
      if (!cards.some((c) => c.ware === ware)) card.box.hidden = true;
    if (this.asking && polishChoices(view).every((c) => !c.press)) this.asking = false;
    this.ask(view);
  }

  /** The number keys from 4 on, by the place of the card. */
  key(index: number): void {
    const ware = this.asking ? undefined : this.order[index];
    if (ware === undefined) return;
    this.byKey = true;
    this.cards.get(ware)?.use("press");
    this.byKey = false;
  }

  private press(press: Press): void {
    if (press === "whom") [this.asking, this.toNames] = [true, this.byKey];
    else {
      this.asking = false;
      this.act(press.act, press.ware, press.target);
    }
  }

  private ask(view: ShopView): void {
    hide(this.row, this.asking);
    // In a low window the boons make room for the names.
    this.box.parentElement!.classList.toggle("asking", this.asking);
    hide(this.whom, !this.asking);
    if (!this.asking) return;
    const choices = polishChoices(view);
    const key = JSON.stringify(choices);
    if (key !== this.choices) this.name(choices);
    this.choices = key;
    // Whoever plays with the keyboard goes on from there with Tab and Enter.
    if (this.toNames) this.names.querySelector<HTMLElement>("button:enabled")?.focus();
    this.toNames = false;
  }

  private name(choices: readonly Choice[]): void {
    const at = [...this.names.children].indexOf(document.activeElement!);
    this.names.replaceChildren(
      ...choices.map(({ name, text, press }) => {
        const button = document.createElement("button");
        button.type = "button";
        button.disabled = !press;
        const who = document.createElement("b");
        who.textContent = name;
        const what = document.createElement("span");
        what.textContent = text;
        button.append(who, what);
        button.onclick = () => press && this.press(press);
        return button;
      }),
    );
    if (at >= 0) (this.names.children[at] as HTMLElement | undefined)?.focus();
  }

  /** What was bought before one came is no news. */
  private tell(view: ShopView | undefined, floor: unknown): void {
    if (!view) return;
    const { bought } = view.shop;
    if (this.told && this.told.floor === floor && bought.length > this.told.count) {
      this.news = bought.slice(this.told.count);
      this.receiptView = view;
      this.until = performance.now() + RECEIPT_MS;
    }
    // Asked for in every frame, as the language may change; the pot stays that of the purchase.
    if (this.receiptView && performance.now() < this.until) {
      const line = receipt(this.news, this.receiptView);
      write(this.receipt, line);
      write(this.after, line);
    }
    this.told = { floor, count: bought.length };
  }
}
