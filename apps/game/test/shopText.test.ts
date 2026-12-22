import type { ShopState } from "@couch-crawl/protocol";
import { Ware } from "@couch-crawl/sim";
import { describe, expect, it } from "vitest";
import { polishChoices, receipt, wareCards, type ShopView } from "../src/shopText";

const { Soup, Wick, Polish, ChalkNote } = Ware;
const NAMES = ["Ann", "Bo", "Cy"];
const view = (shop: Partial<ShopState> = {}, gold = 100, party = [0, 1, 2]): ShopView => ({
  shop: {
    offers: [
      [Soup, -1, 60, -1, 0],
      [Wick, -1, 120, -1, 0],
      [Polish, 0, 30, 1, 1],
      [Polish, 1, 180, 2, 4],
    ],
    proposals: [],
    bought: [],
    shopped: 0,
    needed: 2,
    ...shop,
  },
  gold,
  own: 0,
  party,
  nameOf: (slot) => NAMES[slot]!,
});

describe("the merchant's cards", () => {
  it("say the price, or how much is missing, and only show what there is", () => {
    const cards = wareCards(view());
    expect(cards.map((c) => [c.name, c.status, c.label])).toEqual([
      ["Barrow Soup", "60 gold", "Propose"],
      ["Spare Wick", "The pot needs 20 more", ""],
      ["Mend and Polish", "From 30 gold", "Propose"],
    ]);
    expect(cards.map((c) => c.press)).toEqual([
      { act: "propose", ware: Soup, target: -1 },
      undefined,
      "whom",
    ]);
    expect(wareCards(view({ offers: [[ChalkNote, -1, 40, -1, 0]] }))).toHaveLength(4);
  });

  it("alone buy at once, polish without a question", () => {
    const [, , polish] = wareCards(view({ needed: 1, offers: [[Polish, 0, 30, 1, 1]] }, 100, [0]));
    expect(polish).toMatchObject({
      text: "Ann's armour becomes common.",
      status: "30 gold",
      label: "Buy",
      press: { act: "propose", ware: Polish, target: 0 },
    });
    const [soup, , none] = wareCards(view({ offers: [], bought: [[Soup, -1, 40]] }, 100, [0]));
    expect(soup!.status).toBe("Bought");
    expect(none!.status).toBe("All Ann's gear is legendary");
  });

  it("show who proposes what for whom, and how many agree", () => {
    const shop = { proposals: [[Polish, 1, 0, 0b010]] as ShopState["proposals"] };
    expect(wareCards(view(shop))[2]).toMatchObject({
      text: "Ann's armour becomes common.",
      status: "Bo proposes this for you: 30 gold",
      label: "Yes: 1 of 2",
      press: { act: "yes", ware: Polish, target: 0 },
      other: "whom",
      open: true,
    });
    const mine = wareCards(view({ needed: 3, proposals: [[Soup, 0, -1, 0b011]] }))[0]!;
    expect(mine).toMatchObject({
      status: "You propose this for everybody: 60 gold",
      label: "You said yes: 2 of 3",
      back: { act: "no", ware: Soup, target: -1 },
    });
    // A second click does not take it back.
    expect(mine.press).toBeUndefined();
  });

  it("ask whom polish is for", () => {
    expect(polishChoices(view()).map((c) => [c.name, c.text, !!c.press])).toEqual([
      ["Ann", "armour becomes common: 30 gold", true],
      ["Bo", "The pot needs 80 more", false],
      ["Cy", "All legendary", false],
    ]);
  });

  it("tell what was bought", () => {
    expect(receipt([[Soup, -1, 60]], view({}, 40))).toBe(
      "Bought: Barrow Soup for everybody, 60 gold. Pot: 40.",
    );
    // Two at once, when somebody who had not agreed drops out.
    const both: ShopState["bought"] = [
      [Soup, -1, 60],
      [Polish, 2, 30],
    ];
    expect(receipt(both, view({}, 0))).toBe(
      "Bought: Barrow Soup for everybody, 60 gold; Mend and Polish for Cy, 30 gold. Pot: 0.",
    );
  });
});
