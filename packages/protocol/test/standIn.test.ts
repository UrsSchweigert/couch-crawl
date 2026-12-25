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

  it("says who is settling in, and nothing of the others", () => {
    const player = { slot: 0, name: "Ada", away: false, color: 0, muted: false, bot: false };
    const players = [{ ...player, settling: true as const }, player];
    const roster: ServerMessage = { type: "roster", players };
    expect(decodeServerMessage(encodeMessage(roster))).toEqual(roster);
    const odd = JSON.stringify({ type: "roster", players: [{ ...player, settling: 1 }] });
    expect(decodeServerMessage(odd)).toEqual({ type: "roster", players: [player] });
  });

  it("is announced to whom everybody waits for", () => {
    for (const until of [0, 123_456]) {
      const message: ServerMessage = { type: "idle", until };
      expect(decodeServerMessage(encodeMessage(message))).toEqual(message);
    }
    for (const until of ["1", "-1", "1.5"]) {
      expect(decodeServerMessage(`{"type":"idle","until":${until}}`)?.type).toBe(
        until === "1" ? "idle" : undefined,
      );
    }
    expect(decodeServerMessage('{"type":"idle"}')).toBeUndefined();
  });

  it("ends with the word of the player", () => {
    expect(isBackMessage(encodeMessage({ type: "back" }))).toBe(true);
    for (const text of ['{"type":"loaded"}', "back", "null", ""]) {
      expect(isBackMessage(text)).toBe(false);
    }
  });
});
