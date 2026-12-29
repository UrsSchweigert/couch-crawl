/** No voice chat. */
import type * as Game from "../../../game/src/voice";

export class Voice implements Pick<Game.Voice, keyof Game.Voice> {
  available = false;
  connected = false;
  unreachable = false;
  blocked = false;
  speaking: ReadonlySet<number> = new Set();
  readonly microphone = "off";
  offer(): void {}
  toggle(): void {}
  hear(): void {}
  setMuted(): void {}
  stop(): void {}
  pause(): void {}
}
