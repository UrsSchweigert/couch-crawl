/**
 * What the party has seen of a floor, for the minimap. A coarse grid lies over the room; its
 * squares are found once any hero comes near. Shared by everybody and kept per floor.
 */
import type { Room } from "./room";
import { Shrine } from "./shrines";
import type { World } from "./world";

/** World units per side of a square. */
export const EXPLORE_CELL = 40;
/** About as far as the light of a hero reaches. */
export const EXPLORE_RADIUS = 170;
/** By daylight one sees the whole screen. */
export const EXPLORE_RADIUS_SURFACE = 340;
/** Four times a second: a hero walks about one square in that time. */
export const EXPLORE_TICKS = 15;

export const exploreColumns = (room: Pick<Room, "width">): number =>
  Math.ceil(room.width / EXPLORE_CELL);

/** The square a place lies in, as it is numbered in `World.explored`. */
export const exploreCell = (room: Pick<Room, "width">, x: number, y: number): number =>
  Math.floor(y / EXPLORE_CELL) * exploreColumns(room) + Math.floor(x / EXPLORE_CELL);

export function stepExplore(world: World): void {
  if (world.tick % EXPLORE_TICKS !== 0) return;
  const { room, explored } = world;
  const radius = room.level === 0 ? EXPLORE_RADIUS_SURFACE : EXPLORE_RADIUS;
  const columns = exploreColumns(room);
  const rows = Math.ceil(room.height / EXPLORE_CELL);
  for (const hero of world.heroes) {
    if (!hero) continue;
    // By the Lantern shrine's light a dungeon looks as far as the surface does.
    const sees =
      hero.shrine === Shrine.Lantern && hero.health > 0 ? EXPLORE_RADIUS_SURFACE : radius;
    const from = (at: number): number => Math.max(Math.floor((at - sees) / EXPLORE_CELL), 0);
    const to = (at: number, count: number): number =>
      Math.min(Math.floor((at + sees) / EXPLORE_CELL), count - 1);
    for (let row = from(hero.y); row <= to(hero.y, rows); row++) {
      for (let column = from(hero.x); column <= to(hero.x, columns); column++) {
        const x = (column + 0.5) * EXPLORE_CELL - hero.x;
        const y = (row + 0.5) * EXPLORE_CELL - hero.y;
        if (x * x + y * y > sees * sees) continue;
        const cell = row * columns + column;
        if (explored.has(cell)) continue;
        explored.add(cell);
        hero.stats.explored++;
      }
    }
  }
}
