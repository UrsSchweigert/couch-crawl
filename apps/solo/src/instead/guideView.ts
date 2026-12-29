/** The classes are told apart on the start screen; the app never shows the surface. */
import type * as Game from "../../../game/src/guideView";

export class GuideView implements Pick<Game.GuideView, keyof Game.GuideView> {
  readonly visible = false;
  readonly open = false;
  toggle(): void {}
  fit(): void {}
  show(): void {}
}
