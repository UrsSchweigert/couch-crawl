/// <reference types="node" />
/**
 * What is free, and the purchase of the rest, against a store that the test answers for. The
 * screens are in e2e/solo.spec.ts.
 */
import { readFileSync } from "node:fs";
import { Button, HeroClass } from "@couch-crawl/protocol";
import {
  CASTING_HALL,
  FINAL_FLOOR,
  RunResult,
  addHero,
  catchUp,
  createWorld,
  generateFloor,
  packWorld,
  step,
  unpackWorld,
  type World,
} from "@couch-crawl/sim";
import { describe, expect, it, vi } from "vitest";
import { Below } from "../../game/src/below";
import * as inBrowser from "../../game/src/fullGame";
import { FREE_FLOORS, FullGame, SAYS, beyondFree, gate, type Store } from "../src/instead/fullGame";
import { at } from "./built";

function run(level: number): World {
  const world = createWorld(11, generateFloor(11, level));
  addHero(world, 0, HeroClass.Warrior);
  catchUp(world, world.heroes[0]!);
  return world;
}
const USE = new Map([[0, { stickX: 0, stickY: 0, buttons: Button.Use }]]);

/** The hero uses the stairs down. */
function goDown(world: World): void {
  world.spawnPacks = true;
  world.packsSpawned.fill(true);
  Object.assign(world, { bossesBeaten: 9 });
  const { x, y } = world.room.exit!;
  Object.assign(world.heroes[0]!, { x, y });
  // The way opens in the first of them.
  for (let i = 0; i < 4 && world.clearedTicks === 0; i++) step(world, i % 2 ? USE : new Map());
  expect(world.clearedTicks).toBeGreaterThan(0);
}

describe("what is free", () => {
  it("ends within the run, so that there is something to sell", () => {
    expect(FREE_FLOORS).toBeGreaterThan(0);
    expect(FREE_FLOORS).toBeLessThan(FINAL_FLOOR);
  });

  it("is every floor down to the last free one, and none below it", () => {
    for (let level = 1; level <= FINAL_FLOOR; level++)
      expect(beyondFree(run(level)), `floor ${level}`).toBe(level > FREE_FLOORS);
  });

  it("ends on the stairs down from the last free floor, before anything of the next", () => {
    const world = run(FREE_FLOORS);
    goDown(world);
    expect(world.room.level).toBe(FREE_FLOORS);
    expect(beyondFree(world)).toBe(true);
    // The other way, and the stairs of a floor above, are free.
    expect(beyondFree({ ...world, travel: -1 })).toBe(false);
    expect(beyondFree({ ...world, room: { ...world.room, level: FREE_FLOORS - 1 } })).toBe(false);
  });

  it("keeps the run on the stairs, saved or not, and lets it go on from there", () => {
    const world = run(FREE_FLOORS);
    goDown(world);
    const kept = unpackWorld(JSON.parse(JSON.stringify(packWorld(world))))!;
    expect(beyondFree(kept)).toBe(true);
    while (kept.clearedTicks > 0) step(kept, new Map());
    expect(kept.room.level).toBe(FREE_FLOORS + 1);
  });

  it("does not shut a run that is over, which may be played again from the top", () => {
    const world = run(FINAL_FLOOR);
    expect(beyondFree({ ...world, result: RunResult.Wiped })).toBe(false);
  });

  it("sells the hall below the King with the rest: before the first try and before the next", () => {
    const world = run(FINAL_FLOOR);
    Object.assign(world, { result: RunResult.Won, bossesBeaten: 4, deepest: FINAL_FLOOR });
    const below = new Below();
    // The offer itself can be read; the way down cannot be gone.
    expect(beyondFree(world)).toBe(false);
    below.go(world);
    expect(beyondFree(world)).toBe(true);
    expect(gate.holds(world)).toBe(true);
    const fallen = { ...world, room: generateFloor(14, CASTING_HALL), result: RunResult.Wiped };
    expect(beyondFree(below.again(fallen))).toBe(true);
  });

  it("is everything in a browser", () => {
    expect(inBrowser.gate.holds(run(FINAL_FLOOR))).toBe(false);
    expect(inBrowser.fullGameRows(() => {})).toEqual([]);
  });

  it("is all there is as long as the store has not said otherwise", () => {
    expect(gate.holds(run(FREE_FLOORS + 1))).toBe(true);
    expect(gate.holds(run(FREE_FLOORS))).toBe(false);
  });

  it("is what the floorkeeper has maps of, and in a browser he has all", () => {
    expect([FREE_FLOORS, FREE_FLOORS + 1].map(gate.locks)).toEqual([false, true]);
    expect(inBrowser.gate.locks(FINAL_FLOOR)).toBe(false);
  });
});

/** A store that knows nobody and has the game for sale, unless `answers` says otherwise. */
async function shop(answers: Partial<Store> = {}) {
  let tell: (now: { owned: boolean }) => void = () => {};
  const store = {
    status: vi.fn(async () => ({ owned: false })),
    price: vi.fn(async (): Promise<{ price?: string }> => ({ price: "4,99 €" })),
    buy: vi.fn(async () => ({ outcome: "bought" as const })),
    restore: vi.fn(async () => ({ owned: true })),
    addListener: vi.fn(async (_: "changed", then: typeof tell) => void (tell = then)),
    ...answers,
  };
  const full = new FullGame(store);
  // Its first answer has come.
  await new Promise((next) => setTimeout(next));
  const drawn = vi.fn();
  full.show(drawn);
  return { full, store, drawn, tell: (owned: boolean) => tell({ owned }) };
}
const refuses = async (): Promise<never> => {
  throw new Error("no");
};

describe("the purchase", () => {
  it("is known from the start if it was bought before, without a price or a network", async () => {
    const { full } = await shop({ status: async () => ({ owned: true }), price: refuses });
    expect(full).toMatchObject({ owned: true, price: undefined, words: "" });
  });

  it("stays shut if the store cannot say", async () => {
    const { full } = await shop({ status: refuses, addListener: refuses });
    expect(full.owned).toBe(false);
  });

  it("has the price of the store, and asks for it once", async () => {
    const { full, store } = await shop();
    expect(full.price).toBeUndefined();
    await full.look();
    await full.look();
    expect(full.price).toBe("4,99 €");
    expect(store.price).toHaveBeenCalledTimes(1);
  });

  it("says so if the store cannot be reached, or does not have it, and asks again", async () => {
    const price = vi
      .fn<Store["price"]>()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({ price: "$4.99" });
    const { full } = await shop({ price });
    await full.look();
    expect(full).toMatchObject({ price: undefined, words: SAYS.unreachable, busy: false });
    await full.look();
    expect(full).toMatchObject({ price: undefined, words: SAYS.missing, busy: false });
    await full.look();
    expect(full).toMatchObject({ price: "$4.99", words: "", owned: false });
  });

  it("opens the rest once it is bought", async () => {
    const { full, drawn } = await shop();
    drawn.mockClear();
    const buying = full.buy();
    expect(full.busy).toBe(true);
    await buying;
    expect(full).toMatchObject({ owned: true, busy: false, words: "" });
    expect(drawn).toHaveBeenCalled();
  });

  it("changes nothing if it is cancelled", async () => {
    const { full } = await shop({ buy: async () => ({ outcome: "cancelled" }) });
    await full.buy();
    expect(full).toMatchObject({ owned: false, busy: false, words: "" });
  });

  it("waits for approval, and opens by itself when that comes", async () => {
    const { full, tell, drawn } = await shop({ buy: async () => ({ outcome: "pending" }) });
    await full.buy();
    expect(full).toMatchObject({ owned: false, busy: false, words: SAYS.pending });
    // Still said on another screen.
    full.show(drawn);
    expect(full.words).toBe(SAYS.pending);
    drawn.mockClear();
    tell(true);
    expect(full).toMatchObject({ owned: true, words: "" });
    expect(drawn).toHaveBeenCalled();
  });

  it("says that it failed, and can be tried again", async () => {
    const buy = vi
      .fn<Store["buy"]>()
      .mockRejectedValueOnce(new Error("no"))
      .mockResolvedValueOnce({ outcome: "bought" });
    const { full } = await shop({ buy });
    await full.buy();
    expect(full).toMatchObject({ owned: false, busy: false, words: SAYS.failed });
    await full.buy();
    expect(full.owned).toBe(true);
  });

  it("is asked for once, however often somebody taps", async () => {
    const { full, store } = await shop();
    await Promise.all([full.buy(), full.buy(), full.restore()]);
    expect(store.buy).toHaveBeenCalledTimes(1);
    expect(store.restore).not.toHaveBeenCalled();
  });

  it("comes back with Restore purchase, or it is said that there is none", async () => {
    const { full } = await shop();
    await full.restore();
    expect(full).toMatchObject({ owned: true, words: "" });
    const none = (await shop({ restore: async () => ({ owned: false }) })).full;
    await none.restore();
    expect(none).toMatchObject({ owned: false, words: SAYS.nothing });
    const offline = (await shop({ restore: refuses })).full;
    await offline.restore();
    expect(offline).toMatchObject({ owned: false, words: SAYS.unreachable });
  });

  it("shuts again once it is refunded", async () => {
    const { full, tell, drawn } = await shop();
    await full.buy();
    drawn.mockClear();
    tell(false);
    expect(full.owned).toBe(false);
    expect(drawn).toHaveBeenCalled();
  });
});

describe("the plug-in for Apple's store", () => {
  const read = (file: string): string => readFileSync(at(`ios/App/${file}`), "utf8");
  const swift = read("App/FullGamePlugin.swift");
  const id = /^private let fullGame = "([^"]+)"$/m.exec(swift)?.[1];

  it("sells one thing, by the same id everywhere", () => {
    expect(id).toBe("com.wickwardens.game.full");
    const { products } = JSON.parse(read("App/FullGame.storekit")) as { products: unknown[] };
    expect(products).toMatchObject([
      { productID: id, type: "NonConsumable", familyShareable: false },
    ]);
    expect(readFileSync(at("README.md"), "utf8")).toContain(`\`${id}\``);
  });

  it("has every method that the pages call, by the name they call it", () => {
    const own = readFileSync(at("src/instead/fullGame.ts"), "utf8");
    const store = /export interface Store \{([\s\S]*?)\n\}/.exec(own)![1]!;
    const called = [...store.matchAll(/^ {2}(\w+)\(\)/gm)].map(([, name]) => name);
    expect(called).toEqual(["status", "price", "buy", "restore"]);
    const listed = [...swift.matchAll(/CAPPluginMethod\(name: "(\w+)"/g)].map(([, name]) => name);
    expect(listed).toEqual(called);
    for (const name of called)
      expect(swift).toContain(`@objc public func ${name}(_ call: CAPPluginCall)`);
    const jsName = /jsName = "(\w+)"/.exec(swift)![1];
    expect(own).toContain(`registerPlugin<Store>("${jsName}")`);
    expect(swift).toContain('notifyListeners("changed"');
  });

  it("is registered and compiled, and the test prices are not in the app", () => {
    expect(read("App/CapacitorView.swift")).toContain("registerPluginInstance(FullGamePlugin())");
    const project = read("App.xcodeproj/project.pbxproj");
    const phase = (name: string): string =>
      new RegExp(`Begin PBX${name}BuildPhase section[\\s\\S]*?End PBX`).exec(project)![0];
    expect(phase("Sources")).toContain("FullGamePlugin.swift in Sources");
    expect(phase("Resources")).not.toContain("storekit");
  });
});

describe("a purchase that takes its time", () => {
  const store = (more: Partial<Store>): Store => ({
    status: async () => ({ owned: false }),
    price: async () => ({ price: "4,99 €" }),
    buy: () => new Promise(() => {}),
    restore: async () => ({ owned: false }),
    addListener: async () => {},
    ...more,
  });

  it("keeps its screen from being left, and only while money may change hands", async () => {
    const full = new FullGame(store({ price: () => new Promise(() => {}) }));
    void full.look();
    expect([full.busy, full.buying]).toEqual([true, false]);
    const paying = new FullGame(store({}));
    void paying.buy();
    expect([paying.busy, paying.buying]).toEqual([true, true]);
  });

  it("opens the game when the store tells of it, though the call is never answered", () => {
    let tell: (now: { owned: boolean }) => void = () => {};
    const full = new FullGame(store({ addListener: async (_, then) => void (tell = then) }));
    void full.buy();
    tell({ owned: true });
    expect(full.owned).toBe(true);
  });

  it("is asked about again, and is there once it has gone through", async () => {
    let owned = false;
    const full = new FullGame(store({ status: async () => ({ owned }) }));
    await Promise.resolve();
    owned = true;
    full.check();
    await Promise.resolve();
    expect(full.owned).toBe(true);
  });

  it("says nothing of a restore that was called off", async () => {
    const full = new FullGame(store({ restore: async () => ({ owned: false, cancelled: true }) }));
    await full.restore();
    expect([full.owned, full.words]).toEqual([false, ""]);
    const none = new FullGame(store({}));
    await none.restore();
    expect(none.words).toBe(SAYS.nothing);
  });
});
