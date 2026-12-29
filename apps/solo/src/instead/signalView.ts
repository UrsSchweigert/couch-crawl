/** Nobody calls. */
import type * as Game from "../../../game/src/signalView";

export class SignalView implements Pick<Game.SignalView, keyof Game.SignalView> {
  draw(): void {}
}
