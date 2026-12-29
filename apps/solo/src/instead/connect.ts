/** No server: the app plays alone. */
import type * as Game from "../../../game/src/connect";

export const wantsOnline: typeof Game.wantsOnline = () => false;
export const command: typeof Game.command = undefined;
