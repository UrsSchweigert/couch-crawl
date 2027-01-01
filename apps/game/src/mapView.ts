/**
 * The map of the floor on the page: in the pause, small and in large. The same ground and marks as
 * the one over the game (minimap.ts), which is drawn by Phaser. The game waits meanwhile.
 */
import type { Point, Room } from "@couch-crawl/sim";
import {
  SECRET_COLOR,
  TICK,
  TICK_EDGE,
  TICK_WIDE,
  paintGround,
  paintRim,
  stairsSeen,
  type MapMark,
} from "./minimap";
import { colorOf, cssColor } from "./playerColors";
import { minimapPoint } from "./view";

export interface MapSight {
  room: Room;
  explored: ReadonlySet<number>;
  heroes: readonly (Point & { slot: number })[];
  ownSlot: number | undefined;
  places: readonly MapMark[];
  wayDown: boolean;
  /** Where to look for the floor's secret, once the map gives it away. */
  secret: Point | undefined;
}

/** At this width the marks have the size they have here; on a wider map they grow by half as much. */
const USUAL_WIDTH = 180;
const MOST_PIXELS = 2;

/** `across`: how wide it is on the page. */
export function drawMap(canvas: HTMLCanvasElement, across: number, sight: MapSight): void {
  const { room, explored, heroes, ownSlot, places, wayDown, secret } = sight;
  const c = canvas.getContext("2d");
  if (!c || across <= 0 || room.columns === 0) return;
  const pixels = Math.min(window.devicePixelRatio, MOST_PIXELS);
  // Room for the rim and for marks at the corners.
  const edge = 8;
  const width = across - 2 * edge;
  const [wide, high] = [across * pixels, (width / 2 + 2 * edge) * pixels];
  // Setting the size also clears it.
  canvas.width = Math.round(wide);
  canvas.height = Math.round(high);
  canvas.style.width = `${across}px`;
  c.scale(pixels, pixels);
  c.translate(edge, edge);
  paintRim(c, room, width);
  c.globalAlpha = 0.75;
  paintGround(c, room, width, explored);
  c.globalAlpha = 1;
  const size = (1 + width / USUAL_WIDTH) / 2;
  const on = (at: Point): Point => minimapPoint(at.x, at.y, width, room);
  c.lineWidth = 1.5;
  for (const { at, way, color } of stairsSeen(room, explored, wayDown)) {
    const { x, y } = on(at);
    c.beginPath();
    c.moveTo(x - 7 * size, y - 4 * way * size);
    c.lineTo(x + 7 * size, y - 4 * way * size);
    c.lineTo(x, y + 6 * way * size);
    c.closePath();
    c.fillStyle = cssColor(color);
    c.fill();
    c.strokeStyle = "#000";
    c.stroke();
  }
  c.lineWidth = 2 * size;
  for (const place of places) {
    const { x, y } = on(place);
    c.beginPath();
    if (place.done) {
      for (const p of TICK) c.lineTo(x + p.x * size, y + p.y * size);
      for (const [wide, color] of [
        [TICK_EDGE, "#000"],
        [TICK_WIDE, cssColor(place.color)],
      ] as const) {
        c.lineWidth = wide * size;
        c.strokeStyle = color;
        c.stroke();
      }
      continue;
    }
    const across = (place.lies ? 4 : 7) * size;
    c.ellipse(x, y, across, across * (place.lies ? 0.65 : 0.5), 0, 0, 2 * Math.PI);
    if (place.lies) {
      c.fillStyle = cssColor(place.color);
      c.fill();
    }
    c.lineWidth = place.lies ? 1 : 2 * size;
    c.strokeStyle = place.lies ? "#000" : cssColor(place.color);
    c.stroke();
  }
  if (secret) {
    const { x, y } = on(secret);
    c.font = `bold ${16 * size}px sans-serif`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.lineWidth = 4;
    c.strokeStyle = "#000";
    c.strokeText("?", x, y);
    c.fillStyle = cssColor(SECRET_COLOR);
    c.fillText("?", x, y);
  }
  // The own dot last, so that nobody hides it.
  const ordered = [...heroes].sort(
    (a, b) => Number(a.slot === ownSlot) - Number(b.slot === ownSlot),
  );
  for (const hero of ordered) {
    const { x, y } = on(hero);
    const mine = hero.slot === ownSlot;
    c.beginPath();
    c.arc(x, y, (mine ? 5 : 4) * size, 0, 2 * Math.PI);
    c.fillStyle = cssColor(colorOf(hero.slot));
    c.fill();
    c.lineWidth = mine ? 2 : 1;
    c.strokeStyle = mine ? "#fff" : "#000";
    c.stroke();
  }
}
