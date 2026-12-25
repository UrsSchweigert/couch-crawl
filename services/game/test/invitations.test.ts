import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Invitations } from "@couch-crawl/protocol";
import type { InvitationSender, SendResult } from "../src/invitations";
import { MAILS_PER_SESSION, MAX_INVITATION_BYTES } from "../src/limits";
import { startGameServer, type GameServer, type GameServerOptions } from "../src/server";

let server: GameServer | undefined;
let logged: string[] = [];
beforeEach(() => {
  logged = [];
  for (const kind of ["log", "error"] as const) {
    vi.spyOn(console, kind).mockImplementation((...args) => void logged.push(args.join(" ")));
  }
});
afterEach(async () => {
  await server?.close();
  server = undefined;
  vi.restoreAllMocks();
  expect(logged.join("\n")).not.toMatch(/anna|urs|@/i);
});

const players = (count: number) =>
  Array.from({ length: count }, (_, i) => ({ name: "Anna", address: `p${i}@example.com` }));
const invitation = (count = 1): string => JSON.stringify({ from: "Urs", players: players(count) });

/** Keeps what it is given and sends nothing. */
function fakeSender(answer?: () => SendResult | Promise<SendResult>) {
  const asked: { code: string; invitations: Invitations }[] = [];
  const seats: string[][] = [];
  const sender: InvitationSender = {
    send: async (code, invitations, tokens) => {
      seats.push(tokens);
      asked.push({ code, invitations });
      return answer ? answer() : { results: invitations.players.map(() => "sent") };
    },
  };
  return { asked, seats, sender };
}

async function start(options: GameServerOptions) {
  server = await startGameServer({ port: 0, ...options });
  const url = `http://127.0.0.1:${server.port}/sessions`;
  const headers: Record<string, string> = options.createKey
    ? { "X-Create-Key": options.createKey }
    : {};
  const created = await fetch(url, { method: "POST", headers });
  const { code } = (await created.json()) as { code: string };
  const invite = (body: string, key = options.createKey, to = code): Promise<Response> =>
    fetch(`${url}/${to}/invitations`, {
      method: "POST",
      headers: key === undefined ? {} : { "X-Create-Key": key },
      body,
    });
  return { code, invite };
}

describe("invitations", () => {
  it("hands them to the sender and answers with what became of each", async () => {
    const { asked, sender } = fakeSender(() => ({ results: ["sent", "refused"] }));
    const { code, invite } = await start({ createKey: "secret", invitations: sender });
    const response = await invite(invitation(2));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ results: ["sent", "refused"] });
    expect(asked).toEqual([{ code, invitations: { from: "Urs", players: players(2) } }]);
  });

  it("gives each address a seat of its own, the same when sent again", async () => {
    const { seats, sender } = fakeSender();
    const { code, invite } = await start({ createKey: "secret", invitations: sender });
    await invite(invitation(3));
    const again = { name: "Annie", address: "P1@Example.com" };
    const answer = await invite(JSON.stringify({ from: "Urs", players: [again] }));
    expect(new Set(seats[0]).size).toBe(3);
    expect(seats[1]).toEqual([seats[0]![1]]);
    // Nobody but the mail program is told: the lead's page needs no tokens.
    expect(await answer.json()).toEqual({ results: ["sent"] });
    expect(server!.sessions.get(code)!.seatFor("p1@example.com")).toBe(seats[1]![0]);
  });

  it("says before anybody types a name that the shared link is switched off", async () => {
    const { code } = await start({});
    const ask = async () =>
      (await fetch(`http://127.0.0.1:${server!.port}/sessions/${code}`)).json();
    expect(await ask()).toEqual({});
    server!.sessions.get(code)!.decisions.unshare([]);
    expect(await ask()).toEqual({ personal: true });
  });

  it("asks for the create key and a session that exists", async () => {
    const { asked, sender } = fakeSender();
    const { invite } = await start({ createKey: "secret", invitations: sender });
    expect((await invite(invitation(), "wrong")).status).toBe(403);
    expect((await invite(invitation(), "")).status).toBe(403);
    expect((await invite(invitation(), "secret", "AAAAAAAA")).status).toBe(404);
    expect((await invite(invitation(), "secret", "%0d%0a")).status).toBe(404);
    await server!.close();
    // A server without a key must not become an open relay.
    const open = await start({ invitations: sender });
    expect((await open.invite(invitation())).status).toBe(403);
    expect(asked).toEqual([]);
  });

  it("takes them from the lead of a booked session, with the key of its controls", async () => {
    const { asked, sender } = fakeSender();
    const time = { start: "", startsIn: 0, endsIn: 60_000 };
    const booking = { plan: "trial", pictures: "none", ...time } as const;
    const { code } = await start({
      createKey: "secret",
      invitations: sender,
      bookings: async (link) =>
        link === "BBBBBBBB" ? { ...booking, adminKey: "the lead's" } : undefined,
    });
    const url = `http://127.0.0.1:${server!.port}/sessions`;
    const invite = async (to: string, key: string): Promise<number> => {
      const headers = { "X-Admin-Key": key };
      const init = { method: "POST", headers, body: invitation() };
      return (await fetch(`${url}/${to}/invitations`, init)).status;
    };
    await fetch(`${url}/BBBBBBBB`);
    expect(await invite("BBBBBBBB", "the lead's")).toBe(200);
    expect(await invite("BBBBBBBB", "wrong")).toBe(403);
    // The controls of a session that was not booked send nothing by themselves.
    const made = await fetch(url, { method: "POST", headers: { "X-Create-Key": "secret" } });
    const { code: own, adminKey } = (await made.json()) as Record<string, string>;
    expect(await invite(own!, adminKey!)).toBe(403);
    expect(await invite(code, "the lead's")).toBe(403);
    expect(asked.map((a) => a.code)).toEqual(["BBBBBBBB"]);
    server!.sessions.get("BBBBBBBB")!.cancel();
    expect(await invite("BBBBBBBB", "the lead's")).toBe(404);
  });

  it("refuses what is not right without repeating it", async () => {
    const { asked, sender } = fakeSender();
    const { invite } = await start({ createKey: "secret", invitations: sender });
    const bad = [
      "",
      "anna@example.com",
      "null",
      invitation(0),
      invitation(11),
      JSON.stringify({ from: "Urs", players: [{ name: "<b>Anna", address: "a@example.com" }] }),
      invitation() + " ".repeat(MAX_INVITATION_BYTES),
    ];
    for (const body of bad) {
      const response = await invite(body);
      expect(response.status).toBe(400);
      expect(await response.text()).toBe("{}");
    }
    expect(asked).toEqual([]);
  });

  it("limits the mails of a session, also when asked for at once", async () => {
    const { asked, sender } = fakeSender();
    const { invite } = await start({ createKey: "secret", invitations: sender });
    const full = MAILS_PER_SESSION / 10;
    const answers = await Promise.all(
      Array.from({ length: full + 2 }, () => invite(invitation(10))),
    );
    expect(answers.filter((r) => r.status === 200)).toHaveLength(full);
    expect(asked).toHaveLength(full);
    const late = await invite(invitation(1));
    expect(late.status).toBe(429);
    expect(await late.json()).toEqual({ left: 0, per: "session" });
  });

  it("does not count for the session what the daily limit stopped", async () => {
    let left = true;
    const { sender } = fakeSender(() => (left ? { left: 3 } : { results: Array(10).fill("sent") }));
    const { invite } = await start({ createKey: "secret", invitations: sender });
    for (let i = 0; i < 5; i++) {
      const response = await invite(invitation(10));
      expect(response.status).toBe(429);
      expect(await response.json()).toEqual({ left: 3, per: "day" });
    }
    left = false;
    expect((await invite(invitation(10))).status).toBe(200);
  });

  it("does not count mails that were not sent, and keeps an invited session", async () => {
    const { sender } = fakeSender(() => ({ results: Array(10).fill("failed") }));
    const { code, invite } = await start({
      createKey: "secret",
      invitations: sender,
      emptySessionMs: 300,
    });
    for (let i = 0; i < 5; i++) expect((await invite(invitation(10))).status).toBe(200);
    await new Promise((r) => setTimeout(r, 400));
    expect(server!.sessions.has(code)).toBe(true);
  });

  it("says nothing about a sender that breaks", async () => {
    const { sender } = fakeSender(() => {
      throw new Error("cannot send to anna@example.com");
    });
    const { invite } = await start({ createKey: "secret", invitations: sender });
    const response = await invite(invitation());
    expect(response.status).toBe(500);
    expect(await response.text()).toBe("");
  });

  it("sends nothing locally and says so", async () => {
    const { invite } = await start({});
    const response = await invite(invitation(2));
    expect(await response.json()).toEqual({ results: ["off", "off"] });
    expect(logged).toEqual(["invitations: 2 not sent, this server sends no mail"]);
  });
});
