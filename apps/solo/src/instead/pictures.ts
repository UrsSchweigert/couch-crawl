/** No pictures of a session are taken. */
import type * as Game from "../../../game/src/pictures";

export class PictureTaker implements Pick<Game.PictureTaker, keyof Game.PictureTaker> {
  ask(): void {}
  frame(): void {}
}

export class PicturesNote implements Pick<Game.PicturesNote, keyof Game.PicturesNote> {
  show(): void {}
}

export const sendPicture: typeof Game.sendPicture = () => {};
