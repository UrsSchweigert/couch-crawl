/** Personal links: one seat for each invited person, whatever they open it with. */
import {
  HOST_SLOT,
  MemoryNetwork,
  decodeServerMessage,
  encodeMessage,
  joinMessage,
  type AdminCommand,
  type ServerMessage,
} from "@couch-crawl/protocol";
import { generateFloor, heroCount } from "@couch-crawl/sim";
import { describe, expect, it } from "vitest";
import { isSeatToken, seatToken } from "../src/seats";
import { AUTOPILOT_TICKS, Session } from "../src/session";
import type { Plan } from "../src/limits";

const KEY = "admin-key";
let pages = 0;

function setup(plan: Plan = "team") {
  const network = new MemoryNetwork();
  let tokens = 0;
  const makeToken = (): string => `t${++tokens}`;
  const session = new Session("C", network.server, 5, makeToken, KEY, generateFloor(5, 0));
  session.plan = plan;
  session.hostKey = "host-key";
  const connect = (role: "client" | "admin", hello: string) => {
    const client = network.connect(role);
    const messages: ServerMessage[] = [];
    client.onReliable((text) => messages.push(decodeServerMessage(text)!));
    client.sendReliable(hello);
    network.advance(1);
    const types = (): string[] => messages.map((m) => m.type);
    const welcome = messages.find((m) => m.type === "welcome");
    return { client, messages, types, slot: welcome?.slot, token: welcome?.token };
  };
  /** A page is opened with a personal link; `back`: it was in before and comes back by itself. */
  const open = (seat: string, name = "P", page = `page${++pages}`, back = false) => ({
    page,
    ...connect(
      "client",
      encodeMessage(joinMessage(name, seat, true, undefined, undefined, undefined, page, back)),
    ),
  });
  /** With the shared link. */
  const walkIn = (name = "P", token?: string, host?: string) =>
    connect(
      "client",
      encodeMessage(joinMessage(name, token, token !== undefined, undefined, undefined, host)),
    );
  const lead = connect("admin", encodeMessage({ type: "auth", key: KEY }));
  const command = (command: AdminCommand, slot?: number): void => {
    lead.client.sendReliable(
      encodeMessage({ type: "admin", command, ...(slot === undefined ? {} : { slot }) }),
    );
    network.advance(1);
  };
  const run = (ticks: number): void => {
    for (let t = 0; t < ticks; t++) {
      session.tick();
      network.advance(1);
    }
  };
  const roster = () => {
    const last = lead.messages.filter((m) => m.type === "roster").at(-1);
    return last?.type === "roster" ? last.players : [];
  };
  const anna = session.seatFor("anna@example.com");
  const ben = session.seatFor("ben@example.com");
  return { session, network, connect, open, walkIn, command, run, roster, anna, ben };
}

describe("a seat's token", () => {
  it("is always the same for an address and good for one session only", () => {
    const token = seatToken(KEY, "ABCDEFGH", "anna@example.com");
    expect(seatToken(KEY, "ABCDEFGH", "Anna@Example.com")).toBe(token);
    expect(isSeatToken(KEY, "ABCDEFGH", token)).toBe(true);
    expect(seatToken(KEY, "ABCDEFGH", "ben@example.com")).not.toBe(token);
    expect(isSeatToken(KEY, "BBBBBBBB", token)).toBe(false);
    expect(isSeatToken("another key", "ABCDEFGH", token)).toBe(false);
  });

  it("cannot be made up or spelled another way", () => {
    const token = seatToken(KEY, "ABCDEFGH", "anna@example.com");
    for (let i = 0; i < token.length; i++) {
      const other = token[i] === "A" ? "B" : "A";
      const changed = token.slice(0, i) + other + token.slice(i + 1);
      expect(isSeatToken(KEY, "ABCDEFGH", changed)).toBe(false);
    }
    for (const text of ["", "t1", `${token}=`, `${token}A`, token.slice(1)]) {
      expect(isSeatToken(KEY, "ABCDEFGH", text)).toBe(false);
    }
  });
});

describe("a personal link", () => {
  it("opened again takes over the hero instead of adding one, and the old page is told", () => {
    const { session, open, anna, ben, run } = setup();
    const first = open(anna, "Anna");
    open(ben, "Ben");
    session.world.heroes[first.slot!]!.x += 7;
    const { x } = session.world.heroes[first.slot!]!;
    const second = open(anna, "Annie");
    expect(second.slot).toBe(first.slot);
    expect(first.messages.at(-1)).toEqual({ type: "moved" });
    expect(first.client.connected).toBe(false);
    expect([session.players.size, heroCount(session.world)]).toEqual([2, 2]);
    expect(session.world.heroes[second.slot!]!.x).toBe(x);
    run(3);
    expect(second.client.connected).toBe(true);
  });

  it("does not give the seat back to an older page that reconnects by itself", () => {
    const { open, anna, run } = setup();
    const old = open(anna);
    old.client.close();
    run(3);
    const now = open(anna);
    const back = open(anna, "P", old.page, true);
    expect(back.types()).toEqual(["moved"]);
    expect(now.client.connected).toBe(true);
    // Nor while the newer one is out for a moment; that one gets back in.
    now.client.close();
    run(3);
    expect(open(anna, "P", old.page, true).types()).toEqual(["moved"]);
    expect(open(anna, "P", now.page, true).slot).toBe(now.slot);
    // Loaded anew by hand it does take over.
    expect(open(anna, "P").slot).toBe(now.slot);
  });

  it("is not taken from a newer page by an older one that never got in", () => {
    const { open, anna } = setup();
    const now = open(anna);
    // Its first try was lost on the way; this is the next one, by itself.
    expect(open(anna, "P", "older", true).types()).toEqual(["moved"]);
    expect(now.client.connected).toBe(true);
  });

  it("brings the hero back after it has left, and any page into a session that was made anew", () => {
    const { session, open, walkIn, anna, run } = setup();
    walkIn();
    const first = open(anna);
    session.world.heroes[first.slot!]!.gear = [2, 1, 0];
    first.client.close();
    run(AUTOPILOT_TICKS + 5);
    expect(heroCount(session.world)).toBe(1);
    const again = open(anna);
    expect(session.world.heroes[again.slot!]!.gear).toEqual([2, 1, 0]);
    // The game server was started again and knows nobody.
    expect(setup().open(anna, "P", first.page, true).slot).toBe(0);
  });

  it("is muted as a seat: through a new page, a new run, and the end taken back", () => {
    const { open, anna, command, roster, run } = setup();
    const { slot } = open(anna);
    command("mute", slot);
    open(anna);
    expect(roster()).toMatchObject([{ muted: true }]);
    command("start");
    command("restart");
    open(anna);
    expect(roster()).toMatchObject([{ muted: true }]);
    command("end");
    command("restart");
    run(3);
    const back = open(anna);
    expect(roster()).toMatchObject([{ muted: true }]);
    command("unmute", back.slot);
    open(anna);
    expect(roster()).toMatchObject([{ muted: false }]);
  });

  it("is removed as a seat: no page gets in with it, also after the end is taken back", () => {
    const { session, open, anna, ben, command } = setup();
    const { slot, page } = open(anna);
    command("remove", slot);
    expect(open(anna).types()).toEqual(["removed"]);
    expect(open(anna, "P", page, true).types()).toEqual(["removed"]);
    command("start");
    command("end");
    command("restart");
    expect(open(anna).types()).toEqual(["removed"]);
    expect(open(ben).slot).toBe(0);
    expect(session.players.size).toBe(1);
  });

  it("gives no admin rights", () => {
    const { session, connect, open, anna } = setup();
    expect(connect("admin", encodeMessage({ type: "auth", key: anna })).types()).toEqual([
      "denied",
    ]);
    const { client } = open(anna);
    client.sendReliable(encodeMessage({ type: "admin", command: "lock" }));
    expect(session.locked).toBe(false);
    expect(anna).not.toContain(KEY);
  });

  it("does not open a locked session to somebody new", () => {
    const { open, anna, ben, command } = setup();
    open(anna);
    command("lock");
    expect(open(ben).types()).toEqual(["locked"]);
    expect(open(anna).slot).toBe(0);
  });
});

describe("the shared link", () => {
  it("lets nobody new in once it is switched off, and personal links still do", () => {
    const { open, walkIn, anna, command, run } = setup();
    const early = walkIn("Early");
    command("unshare");
    expect(walkIn("Late").types()).toEqual(["personal"]);
    expect(walkIn("Guess", "a".repeat(40)).types()).toEqual(["personal"]);
    expect(open(anna).slot).toBe(1);
    // Who was in comes back.
    early.client.close();
    run(3);
    expect(walkIn("Early", early.token).slot).toBe(early.slot);
    command("share");
    expect(walkIn("Late").slot).toBe(2);
  });

  it("stays off when the lead takes the end back", () => {
    const { open, walkIn, anna, command } = setup();
    open(anna);
    const early = walkIn("Early");
    command("unshare");
    command("end");
    command("restart");
    expect(walkIn().types()).toEqual(["personal"]);
    // Nobody is known any more: who came by the shared link before is somebody new as well.
    expect(walkIn("Early", early.token).types()).toEqual(["personal"]);
    expect(open(anna).slot).toBe(0);
  });

  it("is not needed by the host", () => {
    const { session, open, walkIn, anna, command } = setup();
    command("unshare");
    expect(walkIn("Vera", undefined, "host-key").slot).toBe(HOST_SLOT);
    open(anna);
    expect(session.host).toBeDefined();
    expect(session.players.size).toBe(1);
  });
});

it("a trial has two places, and a seat opened again takes no third", () => {
  const { open, walkIn, anna, ben, session } = setup("trial");
  walkIn("Lead");
  open(anna);
  expect(open(ben).types()).toEqual(["full"]);
  const again = open(anna);
  expect(again.slot).toBe(1);
  expect(heroCount(session.world)).toBe(2);
});
