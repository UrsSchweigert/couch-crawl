/** What is on the screen of a team, and how its classes work together: one plays alone here. */
import type * as Game from "../../../game/src/briefingView";

export class Briefing implements Pick<Game.Briefing, keyof Game.Briefing> {
  readonly open = false;
  frame(): undefined {}
  again(): void {}
  next(): boolean {
    return false;
  }
  back(): void {}
  skip(): void {}
}

export class BriefingView implements Pick<Game.BriefingView, keyof Game.BriefingView> {
  prepare(): void {}
  show(): void {}
}
