import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { EnemyType, HAMMER_RADIUS, SHOT_RADIUS } from "@couch-crawl/sim";
import { THROWS_PAGES, atlasPages } from "../src/pages";
import {
  HAMMER_BOXES,
  HANDLE_END,
  type ThrowKind,
  flying,
  hammerCovers,
  lying,
  throwKind,
} from "../src/throwMotion";

const frames = (page: string): string[] =>
  Object.keys(
    JSON.parse(
      readFileSync(new URL(`../public/assets/atlas/${page}.json`, import.meta.url), "utf8"),
    ).frames,
  );
const THROWN: readonly (readonly [number, readonly ThrowKind[]])[] = [
  [EnemyType.Clapper, ["bell"]],
  [EnemyType.Morel, ["spore"]],
  [EnemyType.Hog, ["ice"]],
  [EnemyType.King, ["lantern", "hammer"]],
];
const KINDS = THROWN.flatMap(([, kinds]) => kinds);
/** A drawn frame is 1/60 to 1/90 of the way. */
const WAY = Array.from({ length: 361 }, (_, i) => i / 360);
/** Of the ellipse that a circle on the floor is on the screen. */
const wide = (radius: number): number => radius * 2 * Math.SQRT2;

describe("what the bosses throw", () => {
  it("is known by who throws it and how wide it hits", () => {
    expect(throwKind(EnemyType.Clapper, SHOT_RADIUS)).toBe("bell");
    expect(throwKind(EnemyType.Morel, 50)).toBe("spore");
    expect(throwKind(EnemyType.Hog, SHOT_RADIUS)).toBe("ice");
    expect(throwKind(EnemyType.King, SHOT_RADIUS)).toBe("lantern");
    expect(throwKind(EnemyType.King, HAMMER_RADIUS)).toBe("hammer");
    // Rings around the boss, and what a fiend spits, are something else.
    expect(throwKind(EnemyType.King, 100)).toBeUndefined();
    expect(throwKind(EnemyType.Puffcap, SHOT_RADIUS)).toBeUndefined();
  });

  it.each(THROWN)(
    "has a picture for all that boss %i throws, and uses every one",
    (boss, kinds) => {
      const used = new Set<string>();
      for (const kind of kinds) {
        for (const t of WAY) for (const id of [0, 1, 2]) used.add(flying(kind, t, id).frame);
        for (let ms = 0; ms < 1000; ms += 5) {
          const pose = lying(kind, ms);
          if (pose) used.add(pose.frame);
        }
      }
      expect([...used].sort()).toEqual(frames(THROWS_PAGES[boss]!).sort());
    },
  );

  it("is loaded only where its boss is", () => {
    expect(atlasPages(Object.values(THROWS_PAGES).map((page) => `${page}.json`))).toEqual([]);
  });

  it.each(KINDS)("comes down in the middle of its circle as that is full: %s", (kind) => {
    const [start, end] = [flying(kind, 0, 1), flying(kind, 1, 1)];
    expect(start).toMatchObject({ along: 0, alpha: 0 });
    expect(end).toMatchObject({ along: 1, alpha: 1 });
    // Not on the floor before: from the last tenth but one down to it.
    expect(flying(kind, 0.85, 1).up).toBeGreaterThan(40);
    if (kind === "hammer") {
      const down = lying(kind, 0)!;
      expect(end.frame).toBe("throwHammer0");
      expect(end.turn).toBeCloseTo(0);
      expect([end.aside, end.up]).toEqual([down.aside, down.up]);
    } else {
      expect(end.up).toBeCloseTo(0);
      expect(end.aside).toBe(0);
    }
  });

  it.each(KINDS)("never jumps on its way: %s", (kind) => {
    for (let i = 1; i < WAY.length; i++) {
      const [a, b] = [flying(kind, WAY[i - 1]!, 0), flying(kind, WAY[i]!, 0)];
      expect(Math.hypot(b.up - a.up, b.aside - a.aside), `${kind} ${WAY[i]}`).toBeLessThan(16);
      expect(Math.abs(b.along - a.along)).toBeLessThan(0.02);
      expect(b.along).toBeGreaterThanOrEqual(a.along);
    }
  });

  it("holds the hammer over the place for most of a second, clear of the hero's head", () => {
    const held = WAY.filter((t) => t >= 0.36 && t <= 0.9).map((t) => flying("hammer", t, 0));
    for (const pose of held) {
      expect(pose).toMatchObject({ along: 1, over: true });
      expect(pose.up).toBeGreaterThan(139);
    }
  });

  it("is smaller than its circle, so that it does not seem to hit further", () => {
    const sizeOf = (page: string, name: string): number =>
      JSON.parse(
        readFileSync(new URL(`../public/assets/atlas/${page}.json`, import.meta.url), "utf8"),
      ).frames[name].frame.w / 1.5;
    for (const [boss] of THROWN) {
      for (const name of frames(THROWS_PAGES[boss]!)) {
        const hammer = name.startsWith("throwHammer");
        const radius = hammer ? HAMMER_RADIUS : boss === EnemyType.Morel ? 50 : SHOT_RADIUS;
        // Of the hammer, handle and all.
        expect(sizeOf(THROWS_PAGES[boss]!, name), name).toBeLessThan(2 * wide(radius) * 0.7);
      }
    }
  });

  it("lies there for a moment and is gone; the husks burst", () => {
    expect(lying("spore", 0)).toBeUndefined();
    for (const kind of KINDS.filter((k) => k !== "spore")) {
      expect(lying(kind, 0)).toMatchObject({ alpha: 1, over: false });
      expect(lying(kind, 300)).toMatchObject({ alpha: 1 });
      expect(lying(kind, 800)).toBeUndefined();
    }
  });

  it("neither tumbles nor rocks for who wants less motion", () => {
    for (const kind of KINDS.filter((k) => k !== "hammer")) {
      const seen = new Set(WAY.map((t) => `${flying(kind, t, 1, true).frame}`));
      expect(seen.size, kind).toBe(1);
      for (const t of WAY) expect(flying(kind, t, 1, true).turn).toBe(0);
    }
    // The hammer comes without the turn in the air; its blow says when it hits.
    for (const t of WAY) expect(Math.abs(flying("hammer", t, 0, true).turn)).toBeLessThan(0.2);
  });

  it("knows what each picture of the hammer fills", () => {
    const { frames: all } = JSON.parse(
      readFileSync(new URL("../public/assets/atlas/throws-king.json", import.meta.url), "utf8"),
    ) as { frames: Record<string, { spriteSourceSize: Record<"x" | "y" | "w" | "h", number> }> };
    HAMMER_BOXES.forEach((box, i) => {
      const { x, y, w, h } = all[`throwHammer${i}`]!.spriteSourceSize;
      const [endX, endY] = [HANDLE_END.x * 320, HANDLE_END.y * 320];
      const real = [x / 1.5 - endX, y / 1.5 - endY, (x + w) / 1.5 - endX, (y + h) / 1.5 - endY];
      box.forEach((side, k) => expect(Math.abs(side - real[k]!), `${i} ${k}`).toBeLessThan(4));
    });
  });

  it("knows whom the hammer hides, in the air and on the floor", () => {
    const at = { x: 500, y: 500 };
    const back = (d: number) => ({ x: 500 - d, y: 500 - d });
    const held = flying("hammer", 0.6, 0);
    // Clear over the head of whoever it is meant for, but before those further up the screen.
    expect(hammerCovers(held, at, at)).toBe(false);
    expect(hammerCovers(held, at, back(60))).toBe(true);
    expect(hammerCovers(held, at, back(250))).toBe(false);
    expect(hammerCovers(held, at, { x: 620, y: 380 })).toBe(false);
    const down = lying("hammer", 200)!;
    expect(hammerCovers(down, at, at)).toBe(true);
    expect(hammerCovers(down, at, back(40))).toBe(true);
    // Under the handle, further off than the head is wide.
    expect(hammerCovers(down, at, { x: 460, y: 500 })).toBe(true);
    expect(hammerCovers(down, at, { x: 520, y: 520 })).toBe(false);
  });
});
