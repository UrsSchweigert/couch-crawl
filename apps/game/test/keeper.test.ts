import type { ShopState } from "@couch-crawl/protocol";
import { DropKind, EVERYBODY, Ware, type Left } from "@couch-crawl/sim";
import { afterEach, describe, expect, it } from "vitest";
import { lootMarks } from "../src/keeperMarks";
import { keeperPanel, leftList as list, type KeeperSight } from "../src/keeperText";
import { speak } from "../src/language";

afterEach(() => speak("en"));

const leftList = (left: Left): string => list(left).replaceAll("\u00a0", " ");
const NOTHING: Left = { secrets: 0, quests: 0, shrines: 0, loot: 0 };
const LEFT: Left = { secrets: 1, quests: 3, shrines: 2, loot: 4 };
const shop = (more: Partial<ShopState> = {}): ShopState => ({
  ...{ offers: [[Ware.FloorMap, EVERYBODY, 12, -1, 0]], proposals: [] },
  ...{ bought: [], shopped: 0, needed: 2 },
  ...more,
});
const sight = (more: Partial<KeeperSight> = {}): KeeperSight => ({
  ...{ left: LEFT, near: true, mapped: false, shop: shop(), gold: 115, own: 0 },
  nameOf: (slot) => ["Anna", "Jonas", "Bo"][slot]!,
  ...more,
});
const asked = (by: number, yes: number): Partial<KeeperSight> => ({
  shop: shop({ proposals: [[Ware.FloorMap, by, EVERYBODY, yes]], needed: 3 }),
});

describe("what the floorkeeper says", () => {
  it("lists what is left, each by its number, and nothing that is not there", () => {
    expect(leftList(LEFT)).toBe("1 secret, 3 things for the quests, 2 shrines, 4 bits of loot");
    expect(leftList({ ...NOTHING, shrines: 2 })).toBe("2 shrines");
    speak("de");
    expect(leftList({ ...NOTHING, secrets: 1, loot: 1 })).toBe("1 Geheimnis, 1 Stück Beute");
  });

  it("keeps each number with its word at the end of a line", () => {
    expect(list(LEFT)).toMatch(/^1\u00a0secret, 3\u00a0things for the quests, /);
  });

  it("says it to who is near, and names the price", () => {
    expect(keeperPanel(sight({ near: false }))).toBeUndefined();
    const panel = keeperPanel(sight())!;
    expect(panel.left).toMatch(/^Still on this floor: 1\u00a0secret, /);
    expect(panel.offers).toEqual([
      {
        ...{ ware: Ware.FloorMap, lines: ["My map shows where. It costs 12 gold."] },
        ...{ press: "propose", label: "Propose the map", back: false },
      },
    ]);
    const alone = keeperPanel(sight({ shop: shop({ needed: 1 }) }))!;
    expect(alone.offers).toMatchObject([{ press: "propose", label: "Buy the map" }]);
  });

  it("asks everybody for a yes once somebody has proposed it, wherever they are", () => {
    const other = keeperPanel(sight({ near: false, own: 1, ...asked(0, 0b001) }))!;
    expect(other.left).not.toBe("");
    expect(other.offers).toMatchObject([
      {
        lines: ["Anna wants to buy the floorkeeper's map: 12 gold"],
        ...{ press: "yes", label: "Yes: 1 of 3", back: false },
      },
    ]);
    const [mine] = keeperPanel(sight(asked(0, 0b101)))!.offers;
    expect(mine!.lines).toEqual([
      "You want to buy his map of this floor: 12 gold",
      "You said yes: 2 of 3",
    ]);
    expect([mine!.press, mine!.back]).toEqual([undefined, true]);
  });

  it("sells nothing twice, nothing without gold, and nothing on an empty floor", () => {
    const [bought] = keeperPanel(sight({ mapped: true, shop: shop({ offers: [] }) }))!.offers;
    expect([bought!.lines, bought!.press]).toEqual([["It is all on your map."], undefined]);
    const [poor] = keeperPanel(sight({ gold: 0, shop: shop({ offers: [] }) }))!.offers;
    expect(poor!.lines[0]).toMatch(/costs 1 gold, and you have none/);
    expect(poor!.press).toBeUndefined();
    const empty = keeperPanel(sight({ left: NOTHING }))!;
    expect(empty.left).toBe("Nothing left on this floor. Mind the step.");
    expect(empty.offers).toEqual([]);
  });

  it("offers no button before the server has the hero there", () => {
    expect(keeperPanel(sight({ shop: shop({ offers: [] }) }))!.offers[0]!.press).toBeUndefined();
  });
});

describe("what he says of the next floor's map", () => {
  const next = (price = 12): ShopState["offers"][number] => [Ware.NextMap, EVERYBODY, price, -1, 0];
  const both = shop().offers.concat([next()]);

  it("comes after this floor's, each with its own button", () => {
    const { offers } = keeperPanel(sight({ shop: shop({ offers: both }) }))!;
    expect(offers.map(({ ware, press, label }) => [ware, press, label])).toEqual([
      [Ware.FloorMap, "propose", "Propose the map"],
      [Ware.NextMap, "propose", "Propose the next map"],
    ]);
    expect(offers[1]!.lines).toEqual(["My map of the next floor costs 12 gold."]);
  });

  it("is there also where this floor has nothing left, and says so without gold", () => {
    const empty = { left: NOTHING, shop: shop({ offers: [next()], needed: 1 }) };
    const panel = keeperPanel(sight(empty))!;
    expect(panel.left).toMatch(/^Nothing left/);
    expect(panel.offers).toMatchObject([{ ware: Ware.NextMap, label: "Buy the next map" }]);
    const [poor] = keeperPanel(
      sight({ ...empty, gold: 0, shop: shop({ offers: [next(1)] }) }),
    )!.offers;
    expect(poor!.lines[0]).toMatch(/costs 1 gold, and you have none/);
    expect(poor!.press).toBeUndefined();
  });

  it("asks who is elsewhere about this map alone", () => {
    const vote = shop({ offers: both, proposals: [[Ware.NextMap, 0, EVERYBODY, 1]], needed: 3 });
    const far = keeperPanel(sight({ near: false, own: 1, shop: vote }))!;
    expect(far.left).toBe("");
    expect(far.offers).toMatchObject([
      {
        lines: ["Anna wants to buy the floorkeeper's map of the next floor: 12 gold"],
        ...{ ware: Ware.NextMap, press: "yes", label: "Yes: 1 of 3" },
      },
    ]);
  });

  it("says that they have it once it is bought, to who stands there", () => {
    const bought = shop({ offers: [], bought: [[Ware.NextMap, EVERYBODY, 12]] });
    const { offers } = keeperPanel(sight({ mapped: true, shop: bought }))!;
    expect(offers.map(({ lines }) => lines)).toEqual([
      ["It is all on your map."],
      ["You have my map of the next floor."],
    ]);
    expect(keeperPanel(sight({ near: false, mapped: true, shop: bought }))).toBeUndefined();
  });
});

describe("the marks of his map", () => {
  it("are one for each coin and potion that lies there, as small spots, and none for gear", () => {
    const drops = [DropKind.Gear, DropKind.Gold, DropKind.Potion].map((kind, i) => ({
      ...{ kind, x: 10 * i, y: 5 },
    }));
    const marks = lootMarks(drops);
    expect(marks.map(({ x }) => x)).toEqual([10, 20]);
    expect(marks.every(({ lies }) => lies)).toBe(true);
    expect(new Set(marks.map(({ color }) => color)).size).toBe(2);
    expect(lootMarks([])).toEqual([]);
  });
});
