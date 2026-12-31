import type Phaser from "phaser";
import type { ShopAct, ShopState } from "@couch-crawl/protocol";
import { EVERYBODY, Ware } from "@couch-crawl/sim";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { KeeperSight } from "../src/keeperText";
import { KeeperView } from "../src/keeperView";
import { speak } from "../src/language";

let touch = false;
vi.mock("phaser", () => ({ default: { Math: { Vector2: class {} } } }));
vi.mock("../src/art", () => ({ keeperPage: () => undefined }));
vi.mock("../src/touch", async (original) =>
  Object.defineProperty({ ...(await original<object>()) }, "TOUCH", { get: () => touch }),
);

/** As much of an element as the panel needs. */
class Fake {
  hidden = false;
  textContent = "";
  onclick = (): void => {};
  readonly inside = new Map<string, Fake>();
  querySelector(name: string): Fake {
    if (!this.inside.has(name)) this.inside.set(name, new Fake());
    return this.inside.get(name)!;
  }
  querySelectorAll(name: string): Fake[] {
    return [1, 2, 3].map((i) => this.querySelector(name + i));
  }
  blur(): void {}
}

let now = 0;
let box: Fake;
let acts: ShopAct[];
let view: KeeperView;
let sight: KeeperSight;

const shop = (more: Partial<ShopState> = {}): ShopState => ({
  ...{ offers: [[Ware.FloorMap, EVERYBODY, 12, -1, 0]], proposals: [] },
  ...{ bought: [], shopped: 0, needed: 1 },
  ...more,
});
/** Jonas asks for the map, and the own hero has not said yes. */
const vote = (): ShopState => shop({ proposals: [[Ware.FloorMap, 1, EVERYBODY, 0b10]], needed: 2 });

const main = (): Fake => box.querySelector(".main");
const draw = (more: Partial<KeeperSight> = {}): void => {
  sight = { ...sight, ...more };
  const at = { x: 0, y: 0 };
  view.draw(at, at, at, sight, false, now);
};
/** Time goes by, with a frame drawn at its end. */
const wait = (ms: number): void => {
  now += ms;
  draw();
};
const pressKey = (): void => {
  view.press(true);
  view.press(false);
  draw();
};

beforeEach(() => {
  touch = false;
  now = 10_000;
  acts = [];
  box = new Fake();
  vi.spyOn(performance, "now").mockImplementation(() => now);
  vi.stubGlobal("document", { querySelector: () => box });
  vi.stubGlobal("window", { matchMedia: () => ({ matches: false }) });
  const tag: unknown = new Proxy({}, { get: () => () => tag });
  const scene = { add: { text: () => tag } } as unknown as Phaser.Scene;
  sight = {
    ...{ left: { secrets: 1, quests: 0, shrines: 0, loot: 0 }, near: true, mapped: false },
    ...{ shop: shop(), gold: 115, own: 0, nameOf: () => "Jonas" },
  };
  view = new KeeperView(
    scene,
    () => false,
    () => {},
    0,
    (act) => acts.push(act),
  );
});
afterEach(() => {
  speak("en");
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("the key at the floorkeeper's", () => {
  it("spends nothing with one press: the first arms the button and says so", () => {
    draw();
    wait(1000);
    expect(main().textContent).toBe("Buy the map (E)");
    pressKey();
    expect(acts).toEqual([]);
    expect(main().textContent).toBe("Buy the map (press E again)");
    speak("de");
    draw();
    expect(main().textContent).toBe("Karte kaufen (nochmal E drücken)");
    wait(400);
    pressKey();
    expect(acts).toEqual(["propose"]);
  });

  it("agrees to somebody else's proposal with the second press only", () => {
    draw({ shop: vote() });
    wait(1000);
    pressKey();
    expect(acts).toEqual([]);
    wait(400);
    pressKey();
    expect(acts).toEqual(["yes"]);
  });

  it("takes neither a key held down nor one pressed twice in a hurry for the second press", () => {
    draw();
    wait(1000);
    for (let tick = 0; tick < 60; tick++) {
      view.press(true);
      wait(16);
    }
    expect(acts).toEqual([]);
    view.press(false);
    wait(5000);
    pressKey();
    wait(200);
    pressKey();
    expect(acts).toEqual([]);
  });

  it("forgets the first press after a while, on leaving, and when the button means something else", () => {
    draw();
    wait(1000);
    pressKey();
    wait(5000);
    expect(main().textContent).toBe("Buy the map (E)");
    pressKey();
    draw({ near: false });
    draw({ near: true });
    wait(1000);
    expect(main().textContent).toBe("Buy the map (E)");
    pressKey();
    draw({ shop: vote() });
    wait(1000);
    pressKey();
    expect(acts).toEqual([]);
  });

  it("is one tap on a phone, where the button says what it buys", () => {
    touch = true;
    draw();
    wait(1000);
    pressKey();
    expect(acts).toEqual(["propose"]);
  });

  it("does nothing in the first second after walking up while a vote is open", () => {
    draw({ near: false, shop: vote() });
    wait(5000);
    draw({ near: true });
    wait(500);
    pressKey();
    expect(main().textContent).toBe("Yes: 1 of 2 (E)");
    wait(400);
    pressKey();
    expect(acts).toEqual([]);
    wait(100);
    pressKey();
    expect(main().textContent).toBe("Yes: 1 of 2 (press E again)");
  });
});

describe("the button at the top", () => {
  it("takes no click of a fight in the second after it has come up, wherever the hero is", () => {
    draw({ near: false });
    wait(5000);
    draw({ shop: vote() });
    expect(main().textContent).toBe("Yes: 1 of 2");
    wait(900);
    main().onclick();
    expect(acts).toEqual([]);
    wait(100);
    main().onclick();
    expect(acts).toEqual(["yes"]);
  });

  it("buys with one click for who stands there", () => {
    draw();
    wait(1000);
    main().onclick();
    expect(acts).toEqual(["propose"]);
  });
});
