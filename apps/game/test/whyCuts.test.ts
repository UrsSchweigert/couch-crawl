import { describe, expect, it } from "vitest";
import {
  CAST_DEPTH,
  EFFECT_AIR_DEPTH,
  EFFECT_FLOOR_DEPTH,
  FLOOR_DEPTH,
  MARK_DEPTH,
  MISSILE_AIR_DEPTH,
  MISSILE_FLOOR_DEPTH,
  SHADE_DEPTH,
} from "../src/depths";
import { cutOf, type Thing } from "../src/whyCuts";

const shape = (depth: number, shines = false): Thing => ({ kind: "shape", key: "", depth, shines });
const picture = (key: string, depth: number, shines = false): Thing => ({
  kind: "picture",
  key,
  depth,
  shines,
});

describe("with which part a thing goes", () => {
  it.each<[string, Thing, ReturnType<typeof cutOf>]>([
    ["a shot in the air", shape(MISSILE_AIR_DEPTH), "effects"],
    ["the light of a shot in the air", shape(MISSILE_AIR_DEPTH + 0.1, true), "effects"],
    ["what is laid on the floor", shape(MISSILE_FLOOR_DEPTH), "effects"],
    ["the light of it", shape(MISSILE_FLOOR_DEPTH + 0.01, true), "effects"],
    ["a patch of moss", picture("moss", MISSILE_FLOOR_DEPTH - 0.01), "effects"],
    ["the arc of a blow", shape(MARK_DEPTH), "effects"],
    ["a warning", shape(MARK_DEPTH + 1), "effects"],
    ["burrs on their way", shape(MARK_DEPTH + 1.1), "effects"],
    ["cracks in the floor", shape(EFFECT_FLOOR_DEPTH), "effects"],
    ["the light of a slash", shape(EFFECT_AIR_DEPTH + 0.05, true), "effects"],
    ["a spark", picture("fx", EFFECT_AIR_DEPTH + 0.1, true), "effects"],
    ["embers", { kind: "emitter", key: "glow", depth: 40000, shines: true }, "effects"],
    ["the halo of a fire", picture("glow", 40000, true), "glows"],
    ["a ring", picture("ringLight", MARK_DEPTH + 0.02, true), "glows"],
    ["the shade under a ring", picture("ringLight", MARK_DEPTH + 0.01), "glows"],
    ["the shade under a shrine's light", picture("shrineLight", -4.71), "glows"],
    ["a shrine's own glow", picture("shrines", 900, true), "glows"],
    ["fog", picture("air", -9.47), "air"],
    ["snow", picture("air", 40000, true), "air"],
    ["a soft shadow", picture("atlas", SHADE_DEPTH), "shadows"],
    ["the shadow a fiend casts", picture("frostling", CAST_DEPTH), "shadows"],
    ["a fiend", picture("frostling", 900), "fiends"],
    ["a health bar", shape(50000), "panels"],
    ["the health bar of a hero", shape(899.5), "panels"],
    ["the map", picture("minimap", 100000), "panels"],
    ["the marks on the map", shape(100001), "panels"],
    ["a name", { kind: "words", key: "a-uuid", depth: 900.5, shines: false }, "panels"],
    ["the floor", picture("icehouse", FLOOR_DEPTH), undefined],
    ["a hero", picture("warrior", 900), undefined],
    ["litter", shape(FLOOR_DEPTH + 0.7), undefined],
  ])("%s", (_, thing, cut) => expect(cutOf(thing)).toBe(cut));
});
