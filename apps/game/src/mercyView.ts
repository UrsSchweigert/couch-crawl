/**
 * The line everybody sees when the team lead's divine intervention has weakened a boss, or when the
 * run goes on after a restart of the game server.
 */
import { ALL_BOSSES, BOSSES, CASTING_HALL, INTERVENTION_PERCENT } from "@couch-crawl/sim";

const SHOWN_MS = 8000;
/** Longer: the page has just come back, and not everybody is looking. */
const RESUMED_MS = 20_000;

export const mercyLine = (boss: number): string => {
  const whose =
    boss === ALL_BOSSES
      ? ["All four bosses lose", "their"]
      : [`${BOSSES[boss]?.name ?? "The boss"} loses`, "its"];
  return `Divine intervention! ${whose[0]} ${INTERVENTION_PERCENT}% of ${whose[1]} full strength.`;
};

export const resumedLine = (floor: number): string =>
  `The game server was restarted. The run goes on from ${floor === 0 ? "the surface" : floor === CASTING_HALL ? "the way into the Casting Hall" : `the start of floor ${floor}`}.`;

export class MercyView {
  private readonly panel = document.querySelector<HTMLElement>("#mercy")!;
  private timer: ReturnType<typeof setTimeout> | undefined;
  /** The line about the restart while it shows: a camp says it instead. */
  restarted = "";

  show(boss: number): void {
    this.say(mercyLine(boss), SHOWN_MS);
  }

  resumed(floor: number): void {
    this.say(resumedLine(floor), RESUMED_MS);
    this.restarted = resumedLine(floor);
  }

  private say(text: string, ms: number): void {
    clearTimeout(this.timer);
    this.restarted = "";
    this.panel.textContent = text;
    this.panel.hidden = false;
    this.timer = setTimeout(() => {
      this.panel.hidden = true;
      this.restarted = "";
    }, ms);
  }
}
