import { describe, expect, it } from "vitest";
import { Broken } from "../src/broken";

function setup() {
  const said: unknown[] = [];
  const broken = new Broken(3, (cause) => said.push(cause));
  const pass = (seconds: number, visible = true): void => {
    for (let i = 0; i < seconds; i++) broken.check(visible);
  };
  return { broken, said, pass };
}

describe("a game that broke", () => {
  it("is said once, with the first cause, when nothing goes on", () => {
    const { broken, said, pass } = setup();
    pass(10);
    broken.broke("first");
    broken.broke("second");
    pass(2);
    expect(said).toEqual([]);
    pass(1);
    expect(said).toEqual(["first"]);
    broken.broke("third");
    pass(10);
    expect(said).toEqual(["first"]);
  });

  it("is none if it goes on", () => {
    const { broken, said, pass } = setup();
    broken.broke("one");
    pass(2);
    broken.fine();
    pass(10);
    broken.leave();
    expect(said).toEqual([]);
  });

  it("cannot be told in a hidden tab, which draws nothing", () => {
    const { broken, said, pass } = setup();
    broken.broke("one");
    pass(100, false);
    expect(said).toEqual([]);
    pass(3);
    expect(said).toEqual(["one"]);
  });

  it("is certain once the page is left", () => {
    const { broken, said, pass } = setup();
    broken.broke("one");
    pass(1);
    broken.leave();
    expect(said).toEqual(["one"]);
  });
});
