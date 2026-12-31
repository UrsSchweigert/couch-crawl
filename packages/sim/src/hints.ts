/** What the map gives away to a party that has been on a floor for a while. */
import { TICK_RATE } from "./constants";
import { hasFloorMap } from "./keeper";
import type { World } from "./world";

/** After so long on a floor the stairs down are on the map, explored or not. */
export const STAIRS_HINT_TICKS = 8 * 60 * TICK_RATE;
/**
 * And the places of the quests, with the elite packs that carry keys. Not from arrival: that left
 * nothing to explore (owner, 2026-12-26).
 */
export const QUEST_HINT_TICKS = 10 * 60 * TICK_RATE;

/** Ticks the run has spent on this floor, on all visits; camps, pauses and the lobby do not count. */
export const floorTicks = (world: World): number => world.floorTicks[world.room.level ?? 0] ?? 0;

export const stairsHinted = (world: World): boolean => floorTicks(world) >= STAIRS_HINT_TICKS;
export const questsHinted = (world: World): boolean =>
  floorTicks(world) >= QUEST_HINT_TICKS || hasFloorMap(world);
