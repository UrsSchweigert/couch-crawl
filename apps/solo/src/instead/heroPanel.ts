/** Name, class and colour are chosen on the surface, which the app never shows. */
import type * as Game from "../../../game/src/heroPanel";

export class HeroPanel implements Pick<Game.HeroPanel, keyof Game.HeroPanel> {
  readonly inUse = false;
  show(): void {}
}
