/** Nothing is measured in the app. */
import type * as Game from "../../../game/src/machine";

export const downloadedMB: typeof Game.downloadedMB = () => 0;
export const emptyPace: typeof Game.emptyPace = () => Promise.resolve(0);
export const machine: typeof Game.machine = () => Promise.reject(new Error("not in the app"));
