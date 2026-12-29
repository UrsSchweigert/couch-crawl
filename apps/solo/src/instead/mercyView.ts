/** Nobody helps from outside, and no server starts again. */
import type * as Game from "../../../game/src/mercyView";

export class MercyView implements Pick<Game.MercyView, keyof Game.MercyView> {
  restarted = "";
  show(): void {}
  resumed(): void {}
}
