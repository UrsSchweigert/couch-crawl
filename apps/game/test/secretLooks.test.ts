import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  HEARTHS,
  type Hearth,
  Kindling,
  LAMP_LIGHT,
  MOST_FLAMES,
  SECRET_THINGS,
  WITCH,
  flicker,
  motes,
  secretFrame,
  witchfire,
} from "../src/secretLooks";
import { hueApart } from "./hue";

const TIMES = Array.from({ length: 400 }, (_, i) => i * 0.0731);
const ALL: [string, Hearth][] = Object.entries(HEARTHS);

describe("witchfire", () => {
  it("keeps away from the red of the warnings", () => {
    const source = readFileSync(new URL("../src/enemyView.ts", import.meta.url), "utf8");
    const warning = Number(/const WARNING = (0x[0-9a-f]{6});/.exec(source)![1]);
    for (const color of [...Object.values(WITCH), LAMP_LIGHT]) {
      expect(hueApart(color, warning), color.toString(16)).toBeGreaterThan(40);
    }
  });

  it("never shows more than it may, also with four stones burning", () => {
    const most = { stone: 4, lamp: 3, chest: 1, barrel: 3 };
    for (const [name, hearth] of ALL) {
      const each = witchfire(hearth, 1, 0).length;
      expect(each).toBe(hearth.tongues + hearth.embers);
      expect(each * most[name as keyof typeof most], name).toBeLessThanOrEqual(MOST_FLAMES);
      expect(witchfire(hearth, 1, 0, 1, 0.5).length).toBeLessThanOrEqual(Math.ceil(each / 2) + 1);
      expect(witchfire(hearth, 1, 0, 0)).toEqual([]);
    }
  });

  it("stays on its thing, low in front so that the thing can be seen", () => {
    for (const [name, hearth] of ALL) {
      for (const flame of TIMES.flatMap((t) => witchfire(hearth, t, 3))) {
        expect(flame.alpha).toBeGreaterThanOrEqual(-1e-9);
        expect(flame.alpha).toBeLessThanOrEqual(1);
        expect(flame.wide).toBeGreaterThan(0);
        if (flame.frame === "ember") continue;
        expect(Math.abs(flame.x), name).toBeLessThanOrEqual(hearth.rx);
        expect(flame.tall, name).toBeLessThanOrEqual(hearth.tall * 1.1);
        if (flame.near > hearth.ry * 0.7) {
          expect(flame.tall, name).toBeLessThan(hearth.tall * 0.5);
        }
      }
    }
  });

  it("has tongues of many heights at any time", () => {
    for (const t of TIMES) {
      const tall = witchfire(HEARTHS.stone, t, 1)
        .filter((f) => f.frame !== "ember")
        .map((f) => f.tall);
      expect(Math.max(...tall)).toBeGreaterThan(2.5 * Math.min(...tall));
    }
  });

  it("comes from joints here and there on a stone, not from a ring round it", () => {
    const { rx, ry } = HEARTHS.stone;
    const tongues = TIMES.flatMap((t) => witchfire(HEARTHS.stone, t, 1)).filter(
      (f) => f.frame !== "ember",
    );
    const out = tongues.map((f) => Math.hypot(f.x / rx, f.near / ry));
    expect(out.filter((o) => o < 0.75).length).toBeGreaterThan(tongues.length / 4);
    expect(out.filter((o) => o >= 0.75).length).toBeGreaterThan(tongues.length / 4);
    // The studs in front, which tell the order, stay mostly free.
    const front = tongues.filter((f) => f.near > 0.35 * ry);
    expect(front.length).toBeLessThan(tongues.length / 8);
  });

  it("moves without jumps and follows from the time alone", () => {
    for (const [name, hearth] of ALL) {
      expect(witchfire(hearth, 12.3, 2)).toEqual(witchfire(hearth, 12.3, 2));
      for (const t of TIMES) {
        const [now, next] = [t, t + 0.004].map((at) => witchfire(hearth, at, 5));
        now!.forEach((flame, i) => {
          const then = next![i]!;
          // Only what cannot be seen may be somewhere else at once.
          if (Math.min(flame.alpha, then.alpha) < 0.1) return;
          expect(Math.hypot(flame.x - then.x, flame.y - then.y), name).toBeLessThan(4);
          expect(Math.abs(flame.tall - then.tall), name).toBeLessThan(8);
        });
      }
    }
  });

  it("flickers only a little, so that nobody is dazzled", () => {
    for (const t of TIMES) expect(Math.abs(flicker(t, 2) - 1)).toBeLessThanOrEqual(0.2);
  });
});

describe("the motes of what is not solved yet", () => {
  it("are as many as asked for and rise", () => {
    const made = motes(3, 1, 4, 30, 80);
    expect(made).toHaveLength(4);
    for (const { y } of made) expect(y).toBeLessThan(12);
  });
});

describe("the frames of a floor's secret", () => {
  it("are those of its place", () => {
    expect(secretFrame(3, "Stone1")).toBe("secretCryptStone1");
    expect(secretFrame(4, "LampCold")).toBe("secretMossLampCold");
    expect(secretFrame(9, "Chest")).toBe("secretIceChest");
    expect(new Set(SECRET_THINGS).size).toBe(19);
  });
});

describe("a fire that catches", () => {
  it("starts when the secret is found, one thing after the other", () => {
    const fire = new Kindling();
    expect(fire.next(1, false, 10)(0)).toBe(0);
    expect(fire.next(1, true, 11)(0)).toBe(0);
    const soon = fire.next(1, true, 11.4);
    expect(soon(0)).toBeGreaterThan(soon(1));
    expect(fire.next(1, true, 14)(3)).toBe(1);
  });

  it("burns at once where the party comes back to a solved floor", () => {
    const fire = new Kindling();
    fire.next(1, true, 10);
    fire.next(2, false, 20);
    expect(fire.next(1, true, 30)(3)).toBe(1);
  });

  it("is out again in a new run", () => {
    const fire = new Kindling();
    fire.next(1, true, 10);
    expect(fire.next(1, false, 11)(0)).toBe(0);
  });
});
