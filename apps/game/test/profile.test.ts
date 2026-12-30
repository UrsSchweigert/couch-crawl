import { describe, expect, it } from "vitest";
import { switchedOn, write } from "../src/profile";

/** As much of a browser's storage as is needed. */
function storage(): Storage {
  const kept = new Map<string, string>();
  return {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
  } as Storage;
}

describe("what is on from the start", () => {
  it("is on until the player switches it off, and stays as they left it", () => {
    const own = storage();
    expect(switchedOn(() => own, "cc.auto")).toBe(true);
    write(() => own, "cc.auto", "0");
    expect(switchedOn(() => own, "cc.auto")).toBe(false);
    write(() => own, "cc.auto", "1");
    expect(switchedOn(() => own, "cc.auto")).toBe(true);
  });

  it("is on where the browser keeps nothing", () => {
    const blocked = (): Storage => {
      throw new Error("blocked");
    };
    expect(switchedOn(blocked, "cc.marks")).toBe(true);
  });
});
