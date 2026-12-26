import { describe, expect, it } from "vitest";
import { decodeServerMessage, encodeMessage } from "../src/index";

describe("the word that a run goes on after a restart", () => {
  it("names a floor of the game or is no message", () => {
    for (const floor of [0, 5, 10]) {
      expect(decodeServerMessage(encodeMessage({ type: "resumed", floor }))).toEqual({
        type: "resumed",
        floor,
      });
    }
    for (const floor of [-1, 1.5, 11, "5", null, undefined]) {
      expect(decodeServerMessage(JSON.stringify({ type: "resumed", floor }))).toBeUndefined();
    }
  });
});
