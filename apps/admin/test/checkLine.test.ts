/** The page's end of the connection test against a real game server. */
import { afterEach, describe, expect, it } from "vitest";
import { makeTicket } from "../../../services/game/src/checkTicket";
import { MAX_CHECKS } from "../../../services/game/src/checks";
import { startGameServer, type GameServer } from "../../../services/game/src/server";
import type { MediaServer } from "../../../services/game/src/voice";
import { Line } from "../src/check/server";

const KEY = "the shared key";
const media: MediaServer = {
  url: "wss://media.example.test",
  createRoom: async () => {},
  token: async () => "token",
  setCanSpeak: async () => {},
  remove: async () => {},
  participants: async () => [],
  deleteRoom: async () => {},
};
let server: GameServer;
const lines: Line[] = [];
afterEach(async () => {
  for (const line of lines.splice(0)) line.close();
  await server.close();
});
const open = async (ticket = makeTicket(KEY, "check", Date.now())) => {
  const line = await Line.open(`ws://127.0.0.1:${server.port}`, ticket);
  if (line instanceof Line) lines.push(line);
  return line;
};
const opened = async (): Promise<Line> => (await open()) as Line;

describe("the line to the game server", () => {
  it("measures, and tells a server that is full from one that does not take the ticket", async () => {
    server = await startGameServer({ port: 0, checkKey: KEY });
    const line = await opened();
    expect(await line.roundTrips(() => {}, 600)).toMatchObject({ is: "works" });
    expect(await open("wrong")).toBe("refused");
    for (let i = 1; i < MAX_CHECKS; i++) expect(await open()).toBeInstanceOf(Line);
    expect(await open()).toBe("busy");
  });

  it("notes a way that our server does not have, apart from one that was not tried", async () => {
    server = await startGameServer({ port: 0, checkKey: KEY, media });
    const has = { udp: true, tcp: false, tls: undefined };
    const all = await (
      await opened()
    ).voice(
      async (way) => has[way],
      () => {},
    );
    expect(all).toEqual({ is: "tried", ways: { udp: true, tcp: false, tls: "none" } });
  });

  it("does not count a way that failed because the server went away", async () => {
    server = await startGameServer({ port: 0, checkKey: KEY, media });
    const line = await opened();
    const connect = async (way: string): Promise<boolean> => {
      if (way !== "tcp") return false;
      await server.close();
      await expect.poll(() => line.closed).toBe(true);
      return false;
    };
    expect(await line.voice(connect, () => {})).toEqual({ is: "tried", ways: { udp: false } });
  });
});
