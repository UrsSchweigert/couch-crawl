/** No voice chat. */
import type * as Game from "../../../game/src/voiceView";

export class MicButton implements Pick<Game.MicButton, keyof Game.MicButton> {
  draw(): void {}
}
