import { describe, expect, it } from "vitest";
import { decodeServerMessage, encodeMessage, type ServerMessage } from "../src/index";

describe("what the own blows and heals have done", () => {
  it("comes over as it was sent", () => {
    const message: ServerMessage = {
      type: "numbers",
      rows: [
        [0, 500, 240, -3, 12],
        [1, 0, 100, 90, 45],
      ],
    };
    expect(decodeServerMessage(encodeMessage(message))).toEqual(message);
  });

  it("is refused where it is none", () => {
    for (const rows of ["1", "[1]", "[[0,1,2,3]]", "[[2,1,2,3,4]]", "[[0,-1,2,3,4]]"]) {
      expect(decodeServerMessage(`{"type":"numbers","rows":${rows}}`)).toBeUndefined();
    }
    for (const amount of ["0", "-4", "1.5", '"9"']) {
      const text = `{"type":"numbers","rows":[[0,1,2,3,${amount}]]}`;
      expect(decodeServerMessage(text)).toBeUndefined();
    }
    expect(decodeServerMessage('{"type":"numbers"}')).toBeUndefined();
  });
});
