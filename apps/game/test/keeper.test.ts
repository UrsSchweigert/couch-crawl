import type { ShopState } from "@couch-crawl/protocol";
import { DropKind, EVERYBODY, Ware, type Left } from "@couch-crawl/sim";
import { afterEach, describe, expect, it } from "vitest";
import { lootMarks } from "../src/keeperMarks";
import { keeperPanel, leftList as list, type KeeperSight } from "../src/keeperText";
import { speak } from "../src/language";

afterEach(() => speak("en"));

const leftList = (left: Left): string => list(left).replaceAll("\u00a0", " ");
const NOTHING: Left = { secrets: 0, quests: 0, shrines: 0, chests: 0, loot: 0 };
const LEFT: Left = { secrets: 1, quests: 3, shrines: 2, chests: 1, loot: 4 };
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
    expect(leftList(LEFT)).toBe(
      "1 secret, 3 things for the quests, 2 shrines, 1 chest, 4 bits of loot",
    );
    expect(leftList({ ...NOTHING, chests: 2 })).toBe("2 chests");
    speak("de");
    expect(leftList({ ...NOTHING, secrets: 1, loot: 1 })).toBe("1 Geheimnis, 1 Stück Beute");
  });

  it("keeps each number with its word at the end of a line", () => {
    expect(list(LEFT)).toMatch(/^1\u00a0secret, 3\u00a0things for the quests, /);
  });

  it("says it to who is near, and names the price", () => {
    expect(keeperPanel(sight({ near: false }))).toBeUndefined();
    const panel = keeperPanel(sight())!;
    expect(panel.lines[0]).toMatch(/^Still on this floor: 1\u00a0secret, /);
    expect(panel.lines[1]).toBe("My map shows where. It costs 12 gold.");
    expect(panel).toMatchObject({ press: "propose", label: "Propose the map", back: false });
    const alone = keeperPanel(sight({ shop: shop({ needed: 1 }) }))!;
    expect(alone).toMatchObject({ press: "propose", label: "Buy the map" });
  });

  it("asks everybody for a yes once somebody has proposed it, wherever they are", () => {
    const other = keeperPanel(sight({ near: false, own: 1, ...asked(0, 0b001) }))!;
    expect(other.lines[1]).toBe("Anna wants to buy the floorkeeper's map: 12 gold");
    expect(other).toMatchObject({ press: "yes", label: "Yes: 1 of 3", back: false });
    const mine = keeperPanel(sight(asked(0, 0b101)))!;
    expect(mine.lines[1]).toBe("You want to buy his map of this floor: 12 gold");
    expect(mine.lines[2]).toBe("You said yes: 2 of 3");
    expect(mine.press).toBeUndefined();
    expect(mine.back).toBe(true);
  });

  it("sells nothing twice, nothing without gold, and nothing on an empty floor", () => {
    const bought = keeperPanel(sight({ mapped: true, shop: shop({ offers: [] }) }))!;
    expect(bought.lines[1]).toBe("It is all on your map.");
    expect(bought.press).toBeUndefined();
    const poor = keeperPanel(sight({ gold: 0, shop: shop({ offers: [] }) }))!;
    expect(poor.lines[1]).toMatch(/costs 1 gold, and you have none/);
    expect(poor.press).toBeUndefined();
    const empty = keeperPanel(sight({ left: NOTHING }))!;
    expect(empty.lines).toEqual(["Nothing left on this floor. Mind the step."]);
    expect(empty.press).toBeUndefined();
  });

  it("offers no button before the server has the hero there", () => {
    expect(keeperPanel(sight({ shop: shop({ offers: [] }) }))!.press).toBeUndefined();
  });
});

describe("the marks of his map", () => {
  it("are one for each thing that lies there, as small spots", () => {
    const drops = [DropKind.Gear, DropKind.Gold, DropKind.Potion].map((kind, i) => ({
      ...{ kind, x: 10 * i, y: 5 },
    }));
    const marks = lootMarks(drops);
    expect(marks.map(({ x }) => x)).toEqual([0, 10, 20]);
    expect(marks.every(({ lies }) => lies)).toBe(true);
    expect(new Set(marks.map(({ color }) => color)).size).toBe(3);
    expect(lootMarks([])).toEqual([]);
  });
});
