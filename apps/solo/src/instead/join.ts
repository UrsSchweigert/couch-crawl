/** Nobody joins anything here. */
import type * as Game from "../../../game/src/join";

export const MIC_STORE: typeof Game.MIC_STORE = "cc.mic";
export const joinFromAddress: typeof Game.joinFromAddress = () =>
  Promise.reject(new Error("offline"));
