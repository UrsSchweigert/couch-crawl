/** No list of players. */
import type * as Game from "../../../game/src/partyList";

export class PartyList implements Pick<Game.PartyList, keyof Game.PartyList> {
  draw(): void {}
}
