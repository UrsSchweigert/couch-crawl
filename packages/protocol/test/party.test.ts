import { describe, expect, it } from "vitest";
import { decodeServerMessage, encodeMessage } from "../src/index";

const party = (...heroes: unknown[]): string => JSON.stringify({ type: "party", heroes });

describe("what is told of the party", () => {
  it("carries each hero's aura and how near its end it is", () => {
    const message = {
      type: "party" as const,
      heroes: [
        [0, 180, 3, 4],
        [7, 60, 0, 0],
      ] as never,
    };
    expect(decodeServerMessage(encodeMessage(message))).toEqual(message);
  });

  it("refuses rows that cannot be", () => {
    expect(decodeServerMessage(party([0, 180, 3]))).toBeUndefined();
    expect(decodeServerMessage(party([0, 180, 6, 4]))).toBeUndefined();
    expect(decodeServerMessage(party([0, 180, 3, 5]))).toBeUndefined();
    expect(decodeServerMessage(party([0, 180, 3, -1]))).toBeUndefined();
  });
});
