/** Puts the play area and the panels around it in their places; index.html has the styles. */
import { SIZES, fillWith, frameIn, isSize, type Frame, type Size } from "./frameSize";
import { SCREEN_HEIGHT, SCREEN_WIDTH, followWindow } from "./pixelScale";
import { browser, read, write } from "./profile";
import { SOLO_APP } from "./soloApp";
import { TOUCH } from "./touch";

const SIZE_STORE = "cc.size";
/** The hero panel, the card of the practice and the open chat side by side. */
const CRAMPED_WIDTH = 1040;
const NAMES: Record<Size, string> = {
  auto: "Auto",
  small: "Small",
  large: "Large",
  fill: "Fill window",
};

export class PageLayout {
  frame!: Frame;
  /** After every change of the window or the size. */
  onChange = (): void => {};
  private size: Size;

  constructor() {
    const stored = read(browser, SIZE_STORE);
    this.size = isSize(stored) ? stored : "large";
    window.addEventListener("resize", () => this.place());
    this.watchDensity();
    this.place();
  }

  /**
   * The panels lie over so small a game that nothing fits beside an open one. Held upright a phone
   * has room above and below the game.
   */
  get cramped(): boolean {
    const { innerWidth, innerHeight } = window;
    if (this.frame.around !== "none" || innerWidth * 4 <= innerHeight * 3) return false;
    return innerHeight <= 560 || innerWidth <= CRAMPED_WIDTH;
  }

  /** For the help panel. */
  get name(): string {
    const cramped = this.size !== "fill" && this.frame.around === "none";
    return NAMES[this.size] + (cramped ? ", but this window is too small for a frame" : "");
  }

  next(): void {
    this.size = SIZES[(SIZES.indexOf(this.size) + 1) % SIZES.length]!;
    write(browser, SIZE_STORE, this.size);
    this.place();
  }

  /** Moving the window to another screen need not resize it. */
  private watchDensity(): void {
    const same = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
    same.addEventListener(
      "change",
      () => {
        this.place();
        this.watchDensity();
      },
      { once: true },
    );
  }

  private place(): void {
    const { innerWidth, innerHeight, devicePixelRatio } = window;
    if (SOLO_APP) followWindow();
    this.frame = TOUCH
      ? fillWith(innerWidth, innerHeight, SCREEN_WIDTH / SCREEN_HEIGHT)
      : frameIn(innerWidth, innerHeight, devicePixelRatio, this.size);
    const { x, y, width, height, column, around, low } = this.frame;
    const { style } = document.documentElement;
    for (const [name, value] of Object.entries({ x, y, w: width, h: height, column }))
      style.setProperty(`--${name}`, `${value}px`);
    // What lies over the game shrinks and grows with it.
    style.setProperty("--k", String(Math.min(Math.max(width / SCREEN_WIDTH, 0.5), 1.5)));
    // The app is drawn to any size, and the place where its map is tapped grows as far.
    if (SOLO_APP) style.setProperty("--km", String(Math.max(width / SCREEN_WIDTH, 0.5)));
    document.body.dataset.around = around;
    document.body.classList.toggle("low", low);
    this.onChange();
  }
}
