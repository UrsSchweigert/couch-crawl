/**
 * Where a run starts, for trying things out on the dev server only: `?floor=5` starts there, with
 * boons and gear as if the party had walked down; `&class=cleric` picks the class of local play,
 * which cannot be changed below the surface.
 */
import { HeroClass, type HeroClassValue } from "@couch-crawl/protocol";
import { LAST_FLOOR } from "@couch-crawl/sim";

const param = (name: string): string | null =>
  import.meta.env.DEV ? new URLSearchParams(window.location.search).get(name) : null;

export function startFloor(): number {
  const floor = Number(param("floor"));
  return Number.isInteger(floor) && floor > 0 && floor <= LAST_FLOOR ? floor : 0;
}

export function startClass(): HeroClassValue {
  const name = param("class")?.toLowerCase();
  const found = Object.entries(HeroClass).find(([key]) => key.toLowerCase() === name);
  return found?.[1] ?? HeroClass.Warrior;
}
