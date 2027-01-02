/**
 * Panels that open under a finger, on the phone page only (playphone.ts): somebody taps the stairs
 * once more, the camp opens, and the tap would pick an upgrade or buy something. So a panel takes a
 * press only if that began when the panel had been there for a moment.
 */
/** For so long after it can be seen: more than an impatient second tap, less than reading takes. */
export const FRESH_MS = 600;
/** Marks a panel that does not take presses yet. */
const MARK = "data-fresh";
/**
 * The panels with buttons that come up by themselves, or in the place of something tapped. They have
 * to be in the page before `guardFreshPanels` runs, which looks for them once.
 */
export const PANELS =
  "#camp, #intro, #summary, #help, #deed, #practice, #title, #leaf, #phone-start, #unlock, #prologue, #welcome";
/**
 * Classes with which a panel puts other buttons under the finger: the camp's; the title's, the film's;
 * those of the first minute, whose "Skip practice" comes to where "Next" was and becomes "Close".
 */
const TURNS = ["chosen", "asking", "good", "tip"];

/** Which panels are ready, and which were as the last press began. */
export class FreshPanels<Panel> {
  private readonly ready = new Set<Panel>();
  private pressed: ReadonlySet<Panel> = new Set();
  private readonly looks = new Map<Panel, string>();
  private readonly turns = new Map<Panel, number>();

  /**
   * `look`: what it shows, undefined while it is closed. `soon` runs what it is given once the panel
   * has been there for a moment; `mark` is told whether it is fresh.
   */
  shows(
    panel: Panel,
    look: string | undefined,
    soon: (then: () => void) => void,
    mark: (fresh: boolean) => void,
  ): void {
    if (this.looks.get(panel) === look) return;
    const turn = (this.turns.get(panel) ?? 0) + 1;
    this.turns.set(panel, turn);
    this.ready.delete(panel);
    if (look === undefined) this.looks.delete(panel);
    else this.looks.set(panel, look);
    mark(look !== undefined);
    if (look === undefined) return;
    soon(() => {
      // Closed or changed meanwhile.
      if (this.turns.get(panel) !== turn) return;
      this.ready.add(panel);
      mark(false);
    });
  }

  /** A finger comes down, wherever that is. */
  press(): void {
    this.pressed = new Set(this.ready);
  }

  /** Whether the click that came of the last press is meant for this panel. */
  takes(panel: Panel): boolean {
    return this.pressed.has(panel) && this.ready.has(panel);
  }
}

export function guardFreshPanels(): void {
  const panels = new FreshPanels<HTMLElement>();
  // From when it has been painted: the frame in which a panel opens may be a long one.
  const soon = (then: () => void): void => {
    requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(then, FRESH_MS)));
  };
  const pause = document.querySelector<HTMLElement>("#help");
  for (const panel of document.querySelectorAll<HTMLElement>(PANELS)) {
    // The pause may cover one that is open, which then comes up again under the finger that closes it.
    const covered = (): boolean => getComputedStyle(panel).visibility === "hidden";
    const look = (): void =>
      panels.shows(
        panel,
        panel.hidden || covered()
          ? undefined
          : TURNS.filter((c) => panel.classList.contains(c)).join(),
        soon,
        (fresh) => panel.toggleAttribute(MARK, fresh),
      );
    const watch = new MutationObserver(look);
    watch.observe(panel, { attributeFilter: ["hidden", "class"] });
    if (pause && pause !== panel) watch.observe(pause, { attributeFilter: ["hidden"] });
    look();
  }
  // Before anything else hears of it. Only the first finger makes clicks.
  window.addEventListener("pointerdown", (event) => event.isPrimary && panels.press(), true);
  window.addEventListener(
    "click",
    (event) => {
      const panel = (event.target as Element).closest<HTMLElement>(PANELS);
      // Without `detail` it comes from a key or a program.
      if (!panel || event.detail === 0 || panels.takes(panel)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    },
    true,
  );
}
