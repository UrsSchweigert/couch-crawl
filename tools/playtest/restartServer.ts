/// <reference types="node" />
/**
 * The game server as a program of its own, for `restart.test.ts`: with one booked session, and told
 * by its parent when the party takes the stairs. Everything else goes over the sockets.
 */
import { TICK_RATE } from "@couch-crawl/sim";
import { startGameServer } from "../../services/game/src/server";

const [port, folder, code, adminKey, endsAt] = process.argv.slice(2);
const server = await startGameServer({
  port: Number(port),
  decisionFile: `${folder}/decisions.json`,
  runFolder: `${folder}/runs`,
  bookings: async (asked) =>
    asked === code
      ? {
          ...{ plan: "team", start: "2027-01-05T00:00:00.000Z", startsIn: 0, pictures: "none" },
          ...{ endsIn: Number(endsAt) - Date.now(), adminKey: adminKey! },
        }
      : undefined,
});

/** What a restart has to bring back. */
function party() {
  const session = server.sessions.get(code!);
  if (!session) return undefined;
  const { world, phase, locked, players } = session;
  const { gold, quests, questDone, bossesBeaten, deepest, runTicks, campTicks } = world;
  return {
    ...{ phase, locked, connected: players.size, level: world.room.level, seed: world.room.seed },
    ...{ gold, quests, questDone, bossesBeaten, deepest, runTicks, campTicks },
    heroes: world.heroes.map((h) => h && { heroClass: h.heroClass, gear: h.gear, boons: h.boons }),
  };
}
export type Party = NonNullable<ReturnType<typeof party>>;

process.on("message", (wish: "party" | "down" | "riches") => {
  const world = server.sessions.get(code!)?.world;
  if (world && wish === "down") {
    // The rest of the camp and of the way: the party stands at the stairs.
    Object.assign(world, { campTicks: 0, enemies: [], travel: 1, clearedTicks: TICK_RATE / 10 });
  }
  if (world && wish === "riches") {
    Object.assign(world, { gold: 123, bossesBeaten: 1, questDone: [0b1011, 0b1, 0, 0, 0, 0] });
    world.heroes.forEach((hero, slot) => hero && (hero.gear = [slot % 6, 2, 1]));
  }
  process.send!(party() ?? null);
});
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => void server.close().finally(() => process.exit(0)));
}
process.send!("up");
