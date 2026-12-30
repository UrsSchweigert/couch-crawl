import type Phaser from "phaser";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { EnemyType, HAMMER_RADIUS, SHOT_RADIUS } from "@couch-crawl/sim";
import { ThrowView } from "../src/throwView";

/** Images that keep what they are told, by the name of the setter. */
interface Fake {
  page: string;
  gone: boolean;
  alpha: number;
}
const made: Fake[] = [];
const there = new Set<string>();
const left: string[] = [];

vi.mock("../src/calm", () => ({ isCalm: () => false }));
vi.mock("../src/art", () => ({
  fit: (image: unknown) => image,
  sprite: (...[, frame, , , page = "atlas"]: [unknown, string, number?, number?, string?]) => {
    if (page !== "atlas" && !there.has(page)) throw new Error(`${frame}: no ${page}`);
    const fake: Fake = { page, gone: false, alpha: 1 };
    made.push(fake);
    const image: unknown = new Proxy(fake, {
      get: (_target, name) => (value: never) => {
        if (name === "destroy") fake.gone = true;
        if (name === "setTexture") fake.page = value;
        if (name === "setAlpha") fake.alpha = value;
        return image;
      },
    });
    return image;
  },
  throwsPage: (_: unknown, boss: number | undefined) => {
    const page = boss === EnemyType.King ? "throws-king" : "throws-hog";
    return boss !== undefined && there.has(page) ? page : undefined;
  },
  leaveThrows: (_: unknown, pages: readonly string[]) => {
    left.push(pages.join(" "));
    for (const old of there) if (!pages.includes(old)) there.delete(old);
  },
}));

const shot = { id: 1, x: 500, y: 500, fuse: 30, from: { x: 300, y: 300 } };
const ice = { ...shot, radius: SHOT_RADIUS, boss: EnemyType.Hog };
const hammer = { ...shot, radius: HAMMER_RADIUS, boss: EnemyType.King };
const view = (): ThrowView => new ThrowView({} as Phaser.Scene, () => true);
const things = (): Fake[] => made.filter(({ page }) => page.startsWith("throws-"));

describe("the pictures of what bosses throw", () => {
  beforeEach(() => {
    made.length = 0;
    left.length = 0;
    there.clear();
  });

  it("gives back a page that was still loading as the floor was left", () => {
    const throws = view();
    expect(throws.draw([EnemyType.Hog], [ice], undefined, 0).size).toBe(0);
    expect(left).toEqual(["throws-hog"]);
    throws.draw([], [], undefined, 16);
    expect(left).toEqual(["throws-hog", ""]);
    // Once is enough.
    throws.draw([], [], undefined, 32);
    expect(left).toHaveLength(2);
  });

  it("makes new images for the next boss, none of the page that went", () => {
    const throws = view();
    there.add("throws-hog");
    expect(throws.draw([EnemyType.Hog], [ice], undefined, 0)).toEqual(new Set([1]));
    throws.draw([], [], undefined, 16);
    expect(things().every(({ gone }) => gone)).toBe(true);
    throws.draw([EnemyType.King], [], undefined, 32);
    there.add("throws-king");
    expect(throws.draw([EnemyType.King], [hammer], undefined, 48)).toEqual(new Set([1]));
    expect(things().filter(({ gone }) => !gone)).toMatchObject([{ page: "throws-king" }]);
  });

  it("shows of several bosses what each has thrown, as soon as its own page is there", () => {
    const throws = view();
    const both = [EnemyType.Hog, EnemyType.King];
    const thrown = [ice, { ...hammer, id: 2 }];
    there.add("throws-king");
    expect(throws.draw(both, thrown, undefined, 0)).toEqual(new Set([2]));
    there.add("throws-hog");
    expect(throws.draw(both, thrown, undefined, 16)).toEqual(new Set([1, 2]));
    expect(
      things()
        .map(({ page }) => page)
        .sort(),
    ).toEqual(["throws-hog", "throws-king"]);
    // Neither page is given back for the other.
    expect(left).toEqual(["throws-hog throws-king"]);
  });

  it("lets the own hero be seen through the raised hammer, and only then", () => {
    const alpha = (own: { x: number; y: number } | undefined): number => {
      made.length = 0;
      const throws = view();
      there.add("throws-king");
      for (let time = 0; time < 400; time += 16) throws.draw([EnemyType.King], [hammer], own, time);
      return things()[0]!.alpha;
    };
    expect(alpha({ x: 440, y: 440 })).toBeCloseTo(0.5);
    expect(alpha({ x: 500, y: 500 })).toBe(1);
    expect(alpha(undefined)).toBe(1);
  });
});
