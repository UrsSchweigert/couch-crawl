/** Ties the story and the guided first minute to the page and to what the browser remembers. */
import type { Point } from "@couch-crawl/sim";
import { PracticeView, StoryView } from "./onboardingView";
import { Practice, Tips, type Card, type ForThumbs, type PracticeTick } from "./practice";
import { browser, forget, read, tab, write } from "./profile";
import { Story, type StoryState } from "./story";
import type { TipKey } from "./storyText";

const GUIDE_STORE = "cc.guide";
const TIPS_STORE = "cc.tips";
const PLACES_STORE = "cc.places";
const DONE = "done";

export class Onboarding {
  private readonly story = new Story(read(tab, PLACES_STORE), (kept) =>
    write(tab, PLACES_STORE, kept),
  );
  private readonly practice: Practice;
  private readonly tips = new Tips(read(browser, TIPS_STORE) ?? "", (seen) =>
    write(browser, TIPS_STORE, seen),
  );
  private readonly card = new PracticeView(
    () => this.practice.next(),
    () => this.skip(),
  );
  private readonly caption = new StoryView(() => this.story.close());

  /**
   * `playing`: false where nobody plays, such as `?watch`. Then there is no card. `goesOn`: this is a
   * saved run (savedRun.ts). `thumbs`: on a phone or tablet.
   */
  constructor(
    private readonly playing: boolean,
    goesOn = false,
    private readonly thumbs?: ForThumbs,
  ) {
    this.practice = new Practice(
      read(browser, GUIDE_STORE) === DONE,
      (done) => (done ? write(browser, GUIDE_STORE, DONE) : forget(browser, GUIDE_STORE)),
      thumbs,
    );
    if (goesOn) this.story.resume();
  }

  get practising(): boolean {
    return this.playing && this.practice.running;
  }

  /** From the help panel. */
  toggle(): void {
    if (this.practice.running) this.practice.finish();
    else this.practice.again();
  }

  /** The X key and the button: away with the tip, or else with the practice. */
  skip(): void {
    if (this.tips.card) this.tips.close();
    else if (this.card.top !== undefined) this.practice.finish();
  }

  /** Once per simulation tick in which the own hero can act. */
  tick(state: PracticeTick, due: Readonly<Record<TipKey, () => boolean>>): void {
    if (!this.playing) return;
    if (state.visible) this.tips.tick(due);
    // What a tip covers is not being read.
    this.practice.tick({ ...state, visible: state.visible && !this.tips.card });
  }

  /**
   * Once per drawn frame. `visible`: whether there is room and use for a card; without `state` the
   * floor is not known yet.
   */
  draw(visible: boolean, state: Omit<StoryState, "practising"> | undefined, ms: number): void {
    this.card.show(this.playing && visible ? this.shown : undefined);
    this.caption.show(state && this.story.frame({ ...state, practising: this.practising }, ms));
  }

  private get shown(): Card | undefined {
    return this.tips.card ?? this.practice.card;
  }

  /** What the arrow points at now, if the card is there and asks for it. */
  target(
    barrels: () => readonly Point[],
    stairs: Point | undefined,
    own: Point,
  ): Point | undefined {
    // For thumbs the control glows instead (`Card.wants`), and a far barrel would lead to a pack.
    if (this.thumbs || this.cardTop === undefined || this.shown?.kind !== "step") return undefined;
    if (this.practice.step === "stairs") return stairs;
    if (this.practice.step !== "attack") return undefined;
    const away = (p: Point): number => Math.hypot(p.x - own.x, p.y - own.y);
    return barrels().reduce<Point | undefined>(
      (best, p) => (best && away(best) <= away(p) ? best : p),
      undefined,
    );
  }

  /** The upper edge of the card in the window, while it is there. */
  get cardTop(): number | undefined {
    return this.card.top;
  }
}
