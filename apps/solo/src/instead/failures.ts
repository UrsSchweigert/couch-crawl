/** The app sends nothing to anybody. */
import type * as Game from "../../../game/src/failures";

export const reportFailure: typeof Game.reportFailure = () => {};
