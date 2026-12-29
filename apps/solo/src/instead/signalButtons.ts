/** Nobody to call. */
import type * as Game from "../../../game/src/signalButtons";

export class SignalButtons implements Pick<Game.SignalButtons, keyof Game.SignalButtons> {
  show(): void {}
  press(): void {}
  reflect(): void {}
}
