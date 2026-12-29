/** No host who walks along. */
import type * as Game from "../../../game/src/ghostView";

export class GhostView implements Pick<Game.GhostView, keyof Game.GhostView> {
  draw(): undefined {}
}
