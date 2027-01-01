/**
 * With which part of `?measure=why` a thing in the room goes: at most one, or the parts could not be
 * compared. No Phaser, so it is tested in Node.
 */
import {
  CAST_DEPTH,
  EFFECT_AIR_DEPTH,
  MARK_DEPTH,
  MISSILE_AIR_DEPTH,
  MISSILE_FLOOR_DEPTH,
  SHADE_DEPTH,
} from "./depths";
import { TEXTURE } from "./effectsTexture";
import { AIR } from "./livingTexture";
import { COAT_PAGES, FIGURE_PAGES } from "./pages";
import { RING_LIGHT } from "./ringTexture";
import { SHRINE_LIGHT } from "./shrineTexture";
import type { Cut } from "./why";
import { WITCH_LIGHT } from "./witchTexture";

export interface Thing {
  kind: "shape" | "emitter" | "words" | "picture";
  /** Of its picture; "" for a shape. */
  key: string;
  depth: number;
  /** Added to what is behind it. */
  shines: boolean;
}

export type ThingCut = Extract<Cut, "shadows" | "glows" | "effects" | "air" | "fiends" | "panels">;

const FIENDS = new Set([...Object.values(FIGURE_PAGES).flat(), ...COAT_PAGES]);
/** Without WebGL each colour of these has a picture of its own, whose name begins the same. */
const LIGHTS = [RING_LIGHT, SHRINE_LIGHT, WITCH_LIGHT];

/** Marks, arcs and blows on the floor, the warnings (enemyView.ts) among them; or all of it above. */
function isBlow(depth: number): boolean {
  if (depth < 0) return depth >= MARK_DEPTH;
  return depth >= MISSILE_AIR_DEPTH && depth < EFFECT_AIR_DEPTH + 1;
}

/** Undefined: it stays in every part. */
export function cutOf({ kind, key, depth, shines }: Thing): ThingCut | undefined {
  if (kind === "words" || key === "minimap") return "panels";
  if (kind === "emitter") return "effects";
  if (kind === "shape") {
    if (isBlow(depth)) return "effects";
    // Health bars, afflictions, signs and the marks on the map; not the litter on the floor.
    return depth < 0 ? undefined : "panels";
  }
  if (key === TEXTURE) return "effects";
  if (key === AIR) return "air";
  if (depth === SHADE_DEPTH || depth === CAST_DEPTH) return "shadows";
  if (shines || LIGHTS.some((light) => key.startsWith(light))) return "glows";
  // The moss a Ranger lays is a picture.
  if (Math.abs(depth - MISSILE_FLOOR_DEPTH) < 0.05) return "effects";
  return FIENDS.has(key) ? "fiends" : undefined;
}
