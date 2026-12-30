/** Nothing is measured in the app. */
import type * as Game from "../../../game/src/measureView";

export const wantsMeasure: typeof Game.wantsMeasure = () => false;
export const wantsWhy: typeof Game.wantsWhy = () => false;
export const wantsHall: typeof Game.wantsHall = () => false;
export const wantsFigures: typeof Game.wantsFigures = () => false;

export class MeasureView implements Pick<Game.MeasureView, keyof Game.MeasureView> {
  show(): void {}
  stuck(): void {}
  finishing(): void {}
  result(): void {}
  why(): void {}
}

export class Figures implements Pick<Game.Figures, keyof Game.Figures> {
  frame(): void {}
}
