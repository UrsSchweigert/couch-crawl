/** Nothing is measured in the app. */
import type * as Game from "../../../game/src/whyProbe";

export class WhyProbe implements Pick<Game.WhyProbe, keyof Game.WhyProbe> {
  readonly costs = [];
  apply(): void {}
  fought(): void {}
}
