/** No voice chat. */
import type * as Game from "../../../game/src/voiceLink";

export const connectVoice: typeof Game.connectVoice = () => Promise.reject(new Error("offline"));
