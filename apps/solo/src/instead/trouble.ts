/** Without a connection there is no trouble with it. */
import type * as Game from "../../../game/src/trouble";

export const outForGood: typeof Game.outForGood = () => false;
export const troubleOf: typeof Game.troubleOf = () => undefined;
