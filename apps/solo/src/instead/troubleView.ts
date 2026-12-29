/** Without a connection there is no trouble with it. */
import type * as Game from "../../../game/src/troubleView";

export class TroubleView implements Pick<Game.TroubleView, keyof Game.TroubleView> {
  show(): void {}
}
