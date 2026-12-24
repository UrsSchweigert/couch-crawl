import { describe, expect, it } from "vitest";
import {
  decodeAdminMessage,
  decodeServerMessage,
  encodeMessage,
  isBackMessage,
  type ServerMessage,
} from "../src/index";

describe("a bot in place of a player", () => {
  it("is switched for one slot", () => {
    for (const command of ["bot", "unbot"] as const) {
      const message = { type: "admin", command, slot: 3 } as const;
      expect(decodeAdminMessage(encodeMessage(message))).toEqual(message);
      expect(decodeAdminMessage(JSON.stringify({ type: "admin", command }))).toBeUndefined();
    }
  });

  it("is part of the roster, and off unless the server says so", () => {
    const player = { slot: 0, name: "Ada", away: false, color: 0, muted: false, bot: true };
    const roster: ServerMessage = { type: "roster", players: [player] };
    expect(decodeServerMessage(encodeMessage(roster))).toEqual(roster);
    const odd = JSON.stringify({ type: "roster", players: [{ ...player, bot: "yes" }] });
    expect(decodeServerMessage(odd)).toMatchObject({ players: [{ bot: false }] });
  });

  it("ends with the word of the player", () => {
    expect(isBackMessage(encodeMessage({ type: "back" }))).toBe(true);
    for (const text of ['{"type":"loaded"}', "back", "null", ""]) {
      expect(isBackMessage(text)).toBe(false);
    }
  });
});
