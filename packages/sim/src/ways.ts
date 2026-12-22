/**
 * Ways across a floor for a hero, who opens every door: only the walls count. A way to one place
 * is worked out once and then kept, since it is asked for in every tick of a long walk.
 */
import { distanceMap, nextStep, type Point, type Room } from "./room";

export class HeroWays {
  private room: Room | undefined;
  /** By target cell, the last used one last. */
  private readonly maps = new Map<number, Int32Array>();

  constructor(private readonly kept = 12) {}

  /** Steps from every cell to `to`; -1 where there is no way. */
  map(room: Room, to: Point): Int32Array {
    if (this.room?.walls !== room.walls) {
      this.room = { ...room, solid: room.walls as boolean[] };
      this.maps.clear();
    }
    const cell = Math.floor(to.y / room.tile) * room.columns + Math.floor(to.x / room.tile);
    let map = this.maps.get(cell);
    if (map) this.maps.delete(cell);
    else map = distanceMap(this.room!, to);
    this.maps.set(cell, map);
    if (this.maps.size > this.kept) this.maps.delete(this.maps.keys().next().value!);
    return map;
  }

  /** The middle of the next cell on the way, if there is one. */
  next(room: Room, from: Point, to: Point): Point | undefined {
    const map = this.map(room, to);
    return nextStep(this.room!, map, from);
  }
}
