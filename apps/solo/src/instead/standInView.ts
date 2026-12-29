/** Nobody plays for somebody who is away. */
import type * as Game from "../../../game/src/standInView";

export class StandInView implements Pick<Game.StandInView, keyof Game.StandInView> {
  show(): void {}
  warn(): void {}
}
