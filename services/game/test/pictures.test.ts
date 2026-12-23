/** From the scene to the store, over real sockets: a player's browser is not to be trusted. */
import { request } from "node:http";
import {
  MAX_PICTURE_BYTES,
  PICTURES_PER_SESSION,
  TICKET_MS,
  decodeServerMessage,
  encodeMessage,
  joinMessage,
  webSocketTransport,
  type Pictures,
  type ServerMessage,
} from "@couch-crawl/protocol";
import { addHero, createWorld, dummyEnemy, type World } from "@couch-crawl/sim";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WebSocket } from "ws";
import { jpeg, segment } from "../../../packages/protocol/test/jpeg";
import type { Booked } from "../src/bookings";
import {
  ASK_AGAIN_MS,
  ASK_PLAYER_AGAIN_MS,
  Photographer,
  type NewPicture,
  type PictureStore,
} from "../src/photographer";
import { startGameServer, type GameServer } from "../src/server";

const CODE = "ABCDEFGH";

function fight(fiends = 10): World {
  const world = createWorld(1);
  for (const slot of [0, 1]) addHero(world, slot, 0);
  const { x, y } = world.heroes[0]!;
  world.enemies = Array.from({ length: fiends }, (_, i) => dummyEnemy(i + 1, x + i, y));
  return world;
}

function fakeStore() {
  const kept = new Map<string, NewPicture>();
  const store = {
    kept,
    on: true,
    down: false,
    switches: [] as boolean[],
    async keep(picture: NewPicture) {
      if (store.down) throw new Error("down");
      if (!store.on) return false;
      if (picture.drop) kept.delete(picture.drop);
      kept.set(picture.id, picture);
      return true;
    },
    async switch(on: boolean) {
      if (store.down) throw new Error("down");
      store.switches.push(on);
      store.on = on;
      if (!on) kept.clear();
    },
  } satisfies PictureStore & Record<string, unknown>;
  return store;
}

function setup(on = true) {
  const store = fakeStore();
  let time = 1_000_000;
  let tokens = 0;
  const token = (): string => String(++tokens).padStart(32, "0");
  const photographer = new Photographer(store, token, () => time, on);
  return {
    store,
    photographer,
    wait: (ms: number) => (time += ms),
    send: (ticket: unknown, bytes: Uint8Array | undefined = jpeg()) =>
      photographer.receive(ticket, async () => bytes),
  };
}

afterEach(() => vi.restoreAllMocks());

describe("the photographer", () => {
  it("asks one who sees the fight, seldom, and nobody twice in a row", () => {
    const { photographer, wait } = setup();
    const world = fight();
    const first = photographer.look(world, [0, 1])!;
    expect(first.ticket).toMatch(/^[0-9a-f]{32}$/);
    expect(photographer.look(world, [0, 1])).toBe(undefined);
    wait(ASK_AGAIN_MS);
    const second = photographer.look(world, [0, 1])!;
    expect(second.slot).not.toBe(first.slot);
    wait(ASK_AGAIN_MS);
    expect(photographer.look(world, [0, 1])).toBe(undefined);
    wait(ASK_PLAYER_AGAIN_MS);
    expect(photographer.look(world, [0, 1])).toBeDefined();
    // Nobody is connected.
    wait(ASK_PLAYER_AGAIN_MS);
    expect(photographer.look(world, [])).toBe(undefined);
  });

  it("takes a ticket once, in its time, and no other", async () => {
    const { photographer, store, send, wait } = setup();
    expect(await send(undefined)).toBe("no-ticket");
    const { ticket } = photographer.look(fight(), [0])!;
    expect(await send("0".repeat(32))).toBe("no-ticket");
    expect(await send(ticket)).toBe("kept");
    expect(await send(ticket)).toBe("no-ticket");
    expect(store.kept.size).toBe(1);
    wait(ASK_PLAYER_AGAIN_MS);
    const late = photographer.look(fight(), [0])!;
    wait(TICKET_MS);
    expect(await send(late.ticket)).toBe("no-ticket");
  });

  it("hands on nothing but the picture, and nothing that is none", async () => {
    const { photographer, store, send, wait } = setup();
    const exif = segment(0xe1, [...Buffer.from("Exif Ada")]);
    await send(photographer.look(fight(), [0])!.ticket, jpeg([exif]));
    expect([...store.kept.values()][0]!.jpeg).toEqual(jpeg());
    for (const bytes of [new Uint8Array(Buffer.from("<html>")), new Uint8Array()]) {
      wait(ASK_PLAYER_AGAIN_MS);
      const { ticket } = photographer.look(fight(), [0])!;
      expect(await send(ticket, bytes)).toBe("no-picture");
      expect(await send(ticket)).toBe("no-ticket");
    }
    expect(store.kept.size).toBe(1);
  });

  it("keeps no more than the best ten, few of one fight", async () => {
    const { photographer, store, send, wait } = setup();
    for (let round = 0; round < 40; round++) {
      // Every fourth look is another fight, and the later ones are larger.
      const world = fight(8 + Math.floor(round / 10));
      world.room = { ...world.room, seed: Math.floor(round / 4) };
      const asked = photographer.look(world, [0]);
      if (asked) await send(asked.ticket);
      wait(ASK_PLAYER_AGAIN_MS);
    }
    expect(store.kept.size).toBe(PICTURES_PER_SESSION);
  });

  it("deletes with the switch, also what is still on its way", async () => {
    const { photographer, store, send, wait } = setup();
    await send(photographer.look(fight(), [0])!.ticket);
    wait(ASK_PLAYER_AGAIN_MS);
    const { ticket } = photographer.look(fight(), [0])!;
    const underWay = photographer.receive(ticket, async () => {
      await photographer.switch(false);
      return jpeg();
    });
    expect(await underWay).toBe("unwanted");
    expect(store.kept.size).toBe(0);
    expect(photographer.state).toBe("off");
    wait(ASK_PLAYER_AGAIN_MS);
    expect(photographer.look(fight(), [0])).toBe(undefined);
    await photographer.switch(true);
    expect(photographer.look(fight(), [0])).toBeDefined();
  });

  it("deletes later if it cannot now, and takes none before it has", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { photographer, store, send, wait } = setup();
    await send(photographer.look(fight(), [0])!.ticket);
    wait(ASK_PLAYER_AGAIN_MS);
    store.down = true;
    await photographer.switch(false);
    await photographer.switch(true);
    expect(store.kept.size).toBe(1);
    expect(photographer.look(fight(), [0])).toBe(undefined);
    store.down = false;
    // The next look at the booking, which still says what was before.
    await photographer.follow(async () => "on");
    expect(store.switches).toEqual([false, true]);
    expect(store.kept.size).toBe(0);
    expect(photographer.look(fight(), [0])).toBeDefined();
  });

  it("follows the account page, but no answer from before its own switch", async () => {
    const { photographer } = setup();
    const switched = vi.fn();
    photographer.onSwitched = switched;
    await photographer.follow(async () => undefined);
    await photographer.follow(async () => "on");
    expect(switched).not.toHaveBeenCalled();
    await photographer.follow(async () => "off");
    expect([photographer.state, switched.mock.calls.length]).toEqual(["off", 1]);
    await photographer.follow(async () => {
      await photographer.switch(true);
      return "off";
    });
    expect(photographer.state).toBe("on");
  });
});

let server: GameServer | undefined;
afterEach(async () => {
  await server?.close();
  server = undefined;
});

const booking: Booked = {
  ...{ plan: "trial", start: "", startsIn: 0, endsIn: 600_000, adminKey: "the-lead-key" },
  pictures: "on",
};

async function online(pictures: Pictures = "on", withStore = true) {
  const store = fakeStore();
  const booked = { ...booking, pictures };
  let there = true;
  server = await startGameServer({
    port: 0,
    bookingCheckMs: 20,
    bookings: async () => (there ? { ...booked } : undefined),
    ...(withStore ? { pictures: () => store } : {}),
  });
  const base = `http://127.0.0.1:${server.port}/sessions/${CODE}`;
  const asked = await (await fetch(base)).json();
  const connect = (role: "client" | "admin", hello: string) => {
    const socket = new WebSocket(`ws://127.0.0.1:${server!.port}/s/${CODE}?role=${role}`);
    const transport = webSocketTransport(socket, role);
    const messages: ServerMessage[] = [];
    transport.onReliable((text) => messages.push(decodeServerMessage(text)!));
    transport.sendReliable(hello);
    return { transport, messages };
  };
  const session = server.sessions.get(CODE)!;
  const last = (messages: ServerMessage[]) => messages.filter((m) => m.type === "state").at(-1);
  const over = (): void => void (there = false);
  return { store, booked, base, asked, connect, session, last, over };
}

const post = (base: string, ticket: string | undefined, body: Uint8Array<ArrayBuffer>) =>
  fetch(`${base}/pictures`, {
    method: "POST",
    headers: ticket ? { "X-Ticket": ticket } : {},
    body,
  }).then((response) => response.status);
const good = (): Uint8Array<ArrayBuffer> => new Uint8Array(jpeg());

describe("the game server", () => {
  /** A session in which the player has just been asked for a picture. */
  async function askedFor() {
    const it = await online();
    const lead = it.connect("admin", encodeMessage({ type: "auth", key: "the-lead-key" }));
    const player = it.connect("client", encodeMessage(joinMessage("")));
    await vi.waitFor(() => expect(it.session.players.size).toBe(1));
    lead.transport.sendReliable(encodeMessage({ type: "admin", command: "start" }));
    await vi.waitFor(() => expect(it.session.phase).toBe("running"));
    const { world } = it.session;
    const { x, y } = world.heroes[[...it.session.players.values()][0]!.slot]!;
    world.enemies = Array.from({ length: 10 }, (_, i) => dummyEnemy(i + 900, x + 30 + i, y));
    const ticket = await vi.waitFor(() => {
      const found = player.messages.find((m) => m.type === "picture");
      expect(found).toBeDefined();
      return (found as { ticket: string }).ticket;
    });
    return { ...it, lead, player, ticket };
  }

  it("asks a player, keeps the picture and tells everybody that some are taken", async () => {
    const { asked, player, lead, last, base, store, ticket } = await askedFor();
    expect(asked).toEqual({ pictures: true });
    for (const { messages } of [player, lead])
      expect(last(messages)).toMatchObject({ pictures: "on" });
    // The ticket goes to the player alone.
    expect(lead.messages.some((m) => m.type === "picture")).toBe(false);
    expect(await post(base, ticket, good())).toBe(204);
    expect(store.kept.size).toBe(1);
    expect(await post(base, ticket, good())).toBe(403);
    expect(store.kept.size).toBe(1);
  });

  it("refuses what has no ticket, is no picture or is too large", async () => {
    const { base, store, ticket } = await askedFor();
    expect(await post(base, undefined, good())).toBe(403);
    expect(await post(base, "f".repeat(32), good())).toBe(403);
    expect(await post(base.replace(CODE, "HGFEDCBA"), ticket, good())).toBe(403);
    const large = await new Promise<number | string>((resolve) => {
      // Without a length, so that only counting finds out.
      const sent = request(`${base}/pictures`, {
        method: "POST",
        headers: { "X-Ticket": ticket, "Transfer-Encoding": "chunked" },
      });
      sent.on("response", ({ statusCode }) => resolve(statusCode!));
      sent.on("error", () => resolve("cut off"));
      const chunk = Buffer.alloc(64 * 1024, 1);
      for (let size = 0; size <= MAX_PICTURE_BYTES * 2; size += chunk.length) sent.write(chunk);
      sent.end();
    });
    expect([400, "cut off"]).toContain(large);
    // The ticket is used up by it.
    expect(await post(base, ticket, good())).toBe(403);
    expect(store.kept.size).toBe(0);
  });

  it("switches them off for good at the lead's word, and only at theirs", async () => {
    const { base, store, ticket, lead, player, last, booked } = await askedFor();
    await post(base, ticket, good());
    player.transport.sendReliable(encodeMessage({ type: "pictures", on: false }));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(store.kept.size).toBe(1);
    // As the account service does: the booking says "off" from the moment it has been told.
    const { switch: tell } = store;
    store.switch = (on) => {
      booked.pictures = on ? "on" : "off";
      return tell(on);
    };
    lead.transport.sendReliable(encodeMessage({ type: "pictures", on: false }));
    await vi.waitFor(() => expect(last(player.messages)).toMatchObject({ pictures: "off" }));
    await vi.waitFor(() => expect(store.kept.size).toBe(0));
    expect(await (await fetch(base)).json()).toEqual({});
  });

  it("follows the switch on the account page", async () => {
    const { booked, connect, last, session } = await online();
    const player = connect("client", encodeMessage(joinMessage("")));
    await vi.waitFor(() => expect(last(player.messages)).toMatchObject({ pictures: "on" }));
    booked.pictures = "off";
    await vi.waitFor(() => expect(last(player.messages)).toMatchObject({ pictures: "off" }));
    expect(session.photographer!.state).toBe("off");
  });

  it('hands on an "off" also after the session is over', async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { store, connect, session, over } = await online();
    const lead = connect("admin", encodeMessage({ type: "auth", key: "the-lead-key" }));
    await vi.waitFor(() => expect(lead.messages.length).toBeGreaterThan(0));
    store.down = true;
    lead.transport.sendReliable(encodeMessage({ type: "pictures", on: false }));
    await vi.waitFor(() => expect(session.photographer!.state).toBe("off"));
    // The account service does not know the session as a running one any more.
    over();
    await vi.waitFor(() => expect(session.phase).toBe("ended"));
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(store.switches).toEqual([]);
    store.down = false;
    await vi.waitFor(() => expect(store.switches).toEqual([false]));
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(store.switches).toEqual([false]);
  });

  it("takes none where there is nowhere to keep them", async () => {
    for (const [pictures, withStore] of [
      ["none", true],
      ["on", false],
    ] as const) {
      const { asked, session, connect, last, base } = await online(pictures, withStore);
      expect(asked).toEqual({});
      expect(session.photographer).toBe(undefined);
      const player = connect("client", encodeMessage(joinMessage("")));
      await vi.waitFor(() => expect(last(player.messages)).toMatchObject({ pictures: "none" }));
      expect(await post(base, "f".repeat(32), good())).toBe(403);
      await server!.close();
    }
  });
});
