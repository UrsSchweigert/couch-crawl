import { describe, expect, it } from "vitest";
import {
  TICK_RATE,
  TILE_SIZE,
  addHero,
  createWorld,
  generateFloor,
  parseRoom,
  step,
} from "@couch-crawl/sim";
import { HeroClass } from "@couch-crawl/protocol";
import { PROFILES, Ways, decide, newBot } from "./bots";

const ROOM = [
  "##############",
  "#............#",
  "#............#",
  "#............#",
  "#...........H#",
  "##############",
];
const at = (column: number, row = 2) => ({
  x: (column + 0.5) * TILE_SIZE,
  y: (row + 0.5) * TILE_SIZE,
});

/** A Ranger at column 4 with a Warrior on the same row, and the stairs to the east. */
function pair(warriorFromRanger: number, rows: readonly string[] = ROOM) {
  const world = createWorld(1, parseRoom(rows));
  addHero(world, 0, HeroClass.Ranger);
  addHero(world, 1, HeroClass.Warrior);
  const [ranger, warrior] = [world.heroes[0]!, world.heroes[1]!];
  Object.assign(ranger, at(4));
  Object.assign(warrior, { x: ranger.x + warriorFromRanger, y: ranger.y });
  const walks = () =>
    decide(
      world,
      ranger,
      newBot(1),
      { ...PROFILES["practised"]!, idle: 0 },
      new Ways(world.room),
      at(12),
    );
  return { ranger, warrior, walks };
}

describe("a bot that keeps by the Warrior", () => {
  it("waits near the end of the leash and does not walk on and turn round", () => {
    // The Warrior behind: close, near the end of the leash, past it.
    expect(pair(-60).walks().stickX).toBeGreaterThan(0);
    expect(pair(-155).walks().stickX).toBe(0);
    expect(pair(-200).walks().stickX).toBeLessThan(0);
    // The Warrior ahead, on the way to the stairs: nothing to wait for.
    expect(pair(155).walks().stickX).toBeGreaterThan(0);
  });

  it("goes on to a Warrior who waits at the stairs, where two ways lead there", () => {
    // Behind a wall from the stairs, 150 to 170 from the Warrior: whole runs ended here (#84).
    const room = generateFloor(503106, 7);
    const exit = room.exit!;
    const world = createWorld(1, room);
    addHero(world, 0, HeroClass.Cleric);
    addHero(world, 1, HeroClass.Warrior);
    const [cleric, warrior] = [world.heroes[0]!, world.heroes[1]!];
    Object.assign(cleric, { x: exit.x - 10, y: exit.y - 164 });
    Object.assign(warrior, { x: exit.x + 30, y: exit.y });
    const [bot, ways] = [newBot(1), new Ways(room)];
    const profile = { ...PROFILES["practised"]!, idle: 0 };
    const reached = () => Math.hypot(cleric.x - exit.x, cleric.y - exit.y) <= 48;
    for (let tick = 0; tick < 20 * TICK_RATE && !reached(); tick++) {
      step(world, new Map([[0, decide(world, cleric, bot, profile, ways, exit)]]));
    }
    expect(reached()).toBe(true);
  });

  it("goes round a corner to a fallen friend it cannot see", () => {
    const corner = ROOM.map((row, y) => (y === 2 ? `${row.slice(0, 5)}#${row.slice(6)}` : row));
    const walks = (rows: readonly string[]) => {
      const bot = pair(0, rows);
      bot.warrior.health = 0;
      // 30 apart, close enough to help, one above and one beside the corner of one tile.
      Object.assign(bot.ranger, { x: 5 * TILE_SIZE - 4, y: 2 * TILE_SIZE + 14 });
      Object.assign(bot.warrior, { x: 5 * TILE_SIZE + 20, y: 2 * TILE_SIZE - 4 });
      return bot.walks();
    };
    // With nothing between them: stays.
    expect(walks(ROOM)).toMatchObject({ stickX: 0, stickY: 0 });
    const around = walks(corner);
    expect([around.stickX, around.stickY]).not.toEqual([0, 0]);
  });
});
