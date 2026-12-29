/** No chat. */
import type * as Game from "../../../game/src/chatView";

export class ChatView implements Pick<Game.ChatView, keyof Game.ChatView> {
  readonly open = false;
  write(): void {}
  close(): void {}
  show(): void {}
  add(): void {}
  refused(): void {}
}
