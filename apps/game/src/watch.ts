/**
 * `?watch`: six bots play the run and whoever opens the page looks on. On the dev server only:
 * main.ts loads this file there and nowhere else, so neither it nor the bots are in the built
 * game. `&safe` keeps the party from being wiped, `&bots=strong` (or `new`) takes other bots than
 * the casual ones, `&seed=7` plays the same run again, and `&floor=` and `&puzzle=` work as ever.
 */
import { RunResult, type Point, type World } from "@couch-crawl/sim";
import { PROFILES } from "../../../tools/playtest/bots";
import { BotParty, WATCHED, watchedWorld } from "../../../tools/playtest/party";

const SPEEDS = [1, 2, 4, 8] as const;
/** The camera catches up with the middle of the party by this share a second, or faster. */
const CATCH_UP = 4;
/** Further away than this the camera jumps, as on a new floor. */
const JUMP = 500;
/** Heroes this close to one another are in the picture together. */
const TOGETHER = 200;
const BOSS_NEAR = 400;

const STYLE = `
#watch {
  flex: none;
  box-sizing: border-box;
  padding: 0 4px;
  color: var(--bone);
  background: var(--slab);
  background-origin: border-box;
  border: 12px solid transparent;
  border-image: url("${new URL("./theme/frame.svg", import.meta.url).href}") 34 / 24px / 4px stretch;
}
body:not([data-around="both"]) #watch {
  margin-top: auto;
}
#watch > b {
  font: var(--title);
  font-size: 24px;
  color: var(--gold);
}
#watch .row {
  display: flex;
  gap: 6px;
  margin: 6px 0;
}
#watch .row button {
  flex: 1 auto;
  padding: 4px 0;
}
#watch dl {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 1px 10px;
  margin: 0;
}
#watch dt {
  font-weight: 700;
}
#watch dd {
  margin: 0;
  color: var(--dim);
}
#party li {
  cursor: pointer;
}
#chat {
  display: none;
}`;

const KEYS = [
  ["1 to 6", "follow one hero, or click a name"],
  ["Tab", "the next hero"],
  ["0", "the whole party"],
  ["Left / Right", "slower / faster"],
  ["Space", "pause"],
] as const;

export class Watch {
  /** Whose health, skills and cards are shown. */
  slot = 0;
  readonly seed: number;
  /** The camera is on the middle of the party, not on that hero. */
  private together = true;
  private speed = 1;
  private paused = false;
  private party: BotParty | undefined;
  private camera: Point | undefined;
  /** Whom the picture of the party is around. */
  private anchor = 0;
  private readonly profile;
  private readonly safe: boolean;
  private readonly note = document.createElement("p");
  private readonly buttons: { button: HTMLButtonElement; on: () => boolean }[] = [];

  constructor() {
    const params = new URLSearchParams(window.location.search);
    const seed = Number(params.get("seed") || NaN);
    this.seed = (Number.isInteger(seed) ? seed : Date.now()) >>> 0;
    const wanted = params.get("bots") ?? "casual";
    const name = wanted === "strong" ? "practised" : wanted;
    this.profile = PROFILES[name] ?? PROFILES["casual"]!;
    this.safe = params.has("safe");
    this.panel();
    // To look at from the console, as main.ts does with the scene.
    Object.assign(window, { couchWatch: this });
  }

  newWorld(level: number, puzzle: number): World {
    return watchedWorld(this.seed, level, puzzle);
  }

  /** How often the bots of this run had to be set down where they were going, and where. */
  get helped(): readonly string[] {
    return this.party?.helped ?? [];
  }

  /** Seconds of play to a second; the end screen counts down in real ones. */
  pace(world: World): number {
    if (world.result !== RunResult.None) return 1;
    return this.paused ? 0 : this.speed;
  }

  /** One tick. */
  step(world: World): void {
    if (this.party?.world !== world) {
      this.party = new BotParty(world, { profile: this.profile, safe: this.safe });
    }
    this.party.step();
  }

  nameOf(slot: number): string {
    return `Bot ${slot + 1}`;
  }

  follow(slot: number): void {
    this.slot = slot;
    this.together = false;
    this.refresh();
  }

  /** True when the key was for this. */
  key(event: KeyboardEvent): boolean {
    const { code, repeat, shiftKey } = event;
    const digit = /^(?:Digit|Numpad)(\d)$/.exec(code)?.[1];
    const count = WATCHED.length;
    if (code === "Tab") this.follow((this.slot + (shiftKey ? count - 1 : 1)) % count);
    else if (digit === "0") this.showParty();
    else if (digit && Number(digit) <= count) this.follow(Number(digit) - 1);
    else if (code === "ArrowLeft") this.faster(-1);
    else if (code === "ArrowRight") this.faster(1);
    else if (code === "Space") {
      if (!repeat) this.pause();
    } else return code === "KeyB" || code === "KeyN" || !!digit;
    event.preventDefault();
    return true;
  }

  /** Where the camera looks, in the world. */
  look(
    heroes: readonly (Point & { slot: number; health: number })[],
    boss: Point | undefined,
    seconds: number,
  ): Point {
    const seen = this.together ? this.most(heroes) : [];
    const one = heroes.find((h) => h.slot === this.slot);
    const mean = (of: (p: Point) => number): number =>
      seen.reduce((sum, h) => sum + of(h), 0) / seen.length;
    let goal = seen.length > 0 ? { x: mean((h) => h.x), y: mean((h) => h.y) } : one;
    if (!goal) return this.camera ?? { x: 0, y: 0 };
    // A fight with a boss is about both sides.
    if (seen.length > 0 && boss && Math.hypot(boss.x - goal.x, boss.y - goal.y) < BOSS_NEAR)
      goal = { x: (goal.x + boss.x) / 2, y: (goal.y + boss.y) / 2 };
    const at = this.camera;
    const jump = !at || Math.hypot(goal.x - at.x, goal.y - at.y) > JUMP;
    // Somebody falling or getting up moves the middle at once: the camera glides there.
    const share = this.together && !jump ? 1 - Math.exp(-CATCH_UP * this.speed * seconds) : 1;
    const from = at ?? goal;
    this.camera = {
      x: from.x + (goal.x - from.x) * share,
      y: from.y + (goal.y - from.y) * share,
    };
    return this.camera;
  }

  /** Where most of the party is: the middle between two halves of it would show neither. */
  private most<T extends Point & { slot: number; health: number }>(heroes: readonly T[]): T[] {
    const up = heroes.filter((h) => h.health > 0);
    const all = up.length > 0 ? up : heroes;
    const around = (hero: T): T[] =>
      all.filter((h) => Math.hypot(h.x - hero.x, h.y - hero.y) <= TOGETHER);
    // It stays with the same hero until another one clearly has more company.
    let middle = all.find((h) => h.slot === this.anchor) ?? all[0];
    if (!middle) return [];
    let best = around(middle);
    for (const hero of all) {
      const others = around(hero);
      if (others.length > best.length + 1) [middle, best] = [hero, others];
    }
    this.anchor = middle.slot;
    return best;
  }

  private showParty(): void {
    this.together = true;
    this.refresh();
  }

  private pause(): void {
    this.paused = !this.paused;
    this.refresh();
  }

  private faster(by: number): void {
    const at = SPEEDS.indexOf(this.speed as (typeof SPEEDS)[number]) + by;
    this.setSpeed(SPEEDS[Math.min(Math.max(at, 0), SPEEDS.length - 1)]!);
  }

  private setSpeed(speed: number): void {
    this.speed = speed;
    this.paused = false;
    this.refresh();
  }

  private refresh(): void {
    for (const { button, on } of this.buttons) button.setAttribute("aria-pressed", String(on()));
    const who = this.together ? "the party" : this.nameOf(this.slot);
    this.note.textContent = `Following ${who}${this.safe ? ". The party cannot be wiped" : ""}.`;
  }

  private panel(): void {
    const element = (tag: string, text = ""): HTMLElement => {
      const node = document.createElement(tag);
      node.textContent = text;
      return node;
    };
    const style = element("style", STYLE);
    document.head.append(style);
    const row = element("div");
    row.className = "row";
    const add = (text: string, press: () => void, on: () => boolean): void => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = text;
      button.onclick = () => {
        press();
        // Or the space bar would press it again.
        button.blur();
      };
      row.append(button);
      this.buttons.push({ button, on });
    };
    add(
      "Pause",
      () => this.pause(),
      () => this.paused,
    );
    for (const speed of SPEEDS) {
      add(
        `${speed}x`,
        () => this.setSpeed(speed),
        () => !this.paused && this.speed === speed,
      );
    }
    const keys = element("dl");
    for (const [key, what] of KEYS) keys.append(element("dt", key), element("dd", what));
    const panel = element("section");
    panel.id = "watch";
    panel.setAttribute("aria-label", "Watching the bots");
    panel.append(element("b", "The bots are playing"), this.note, row, keys);
    document.querySelector("#right")!.append(panel);
    this.refresh();
  }
}
