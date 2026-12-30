import type { NumberRow } from "@couch-crawl/protocol";
import { describe, expect, it } from "vitest";
import { ADD_UP_MS, NUMBER_MS, Numbers } from "../src/numbers";

const hit = (of: number, amount: number): NumberRow => [0, of, 10, 20, amount];
const heal = (of: number, amount: number): NumberRow => [1, of, 10, 20, amount];
const texts = (numbers: Numbers, now: number) => numbers.frame(now).map(({ text }) => text);

describe("numbers over a fight", () => {
  it("adds up what hits the same one within a quarter of a second", () => {
    const numbers = new Numbers();
    numbers.add([hit(1, 12)], 0);
    numbers.add([hit(1, 12), hit(2, 5)], ADD_UP_MS - 1);
    expect(texts(numbers, ADD_UP_MS)).toEqual(["24", "5"]);
    numbers.add([hit(1, 30)], ADD_UP_MS);
    expect(texts(numbers, ADD_UP_MS)).toEqual(["24", "5", "30"]);
  });

  it("keeps healing apart from damage, with a plus", () => {
    const numbers = new Numbers();
    numbers.add([hit(1, 12), heal(1, 9)], 0);
    expect(numbers.frame(0)).toMatchObject([
      { heal: false, text: "12", x: 10, y: 20, age: 0 },
      { heal: true, text: "+9" },
    ]);
  });

  it("lets them go after a moment, and all of them with the floor", () => {
    const numbers = new Numbers();
    numbers.add([hit(1, 12)], 0);
    expect(numbers.frame(NUMBER_MS / 2)[0]!.age).toBe(0.5);
    expect(numbers.frame(NUMBER_MS)).toEqual([]);
    numbers.add([hit(1, 12)], 2000);
    numbers.clear();
    expect(numbers.frame(2000)).toEqual([]);
  });

  it("shows nothing to whoever has switched them off", () => {
    const numbers = new Numbers();
    numbers.add([hit(1, 12)], 0);
    numbers.on = false;
    numbers.add([hit(1, 12)], 0);
    expect(numbers.frame(0)).toEqual([]);
    numbers.on = true;
    expect(numbers.frame(0)).toEqual([]);
  });

  it("never fills the screen", () => {
    const numbers = new Numbers();
    numbers.add(
      Array.from({ length: 60 }, (_, i) => hit(i, i + 1)),
      0,
    );
    expect(numbers.frame(0)).toHaveLength(40);
    expect(numbers.frame(0).at(-1)!.text).toBe("60");
  });
});
