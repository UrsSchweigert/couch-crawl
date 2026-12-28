import { describe, expect, it } from "vitest";
import {
  forgetOver,
  invitedUntil,
  keepInvited,
  loadInvited,
  resend,
  sendInvitations,
} from "../src/invitations";

const PLAYERS = [
  { name: "Anna", address: "anna@example.com" },
  { name: "Ben", address: "ben@example.com" },
];

async function ask(answer: () => Response, key?: string) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fake = async (url: unknown, init: RequestInit = {}): Promise<Response> => {
    calls.push({ url: String(url), init });
    return answer();
  };
  const result = await sendInvitations({
    server: "https://game.test",
    code: "ABCDEFGH",
    key,
    from: "Urs",
    players: PLAYERS,
    fetch: fake as typeof fetch,
  });
  return { calls, result };
}

describe("sending invitations", () => {
  it("shows the key and passes on what became of each mail", async () => {
    const results = ["sent", "refused"];
    const { calls, result } = await ask(() => Response.json({ results }), "secret");
    expect(result).toEqual({ results });
    expect(calls[0]!.url).toBe("https://game.test/sessions/ABCDEFGH/invitations");
    expect(calls[0]!.init.headers).toEqual({ "X-Create-Key": "secret" });
    expect(JSON.parse(calls[0]!.init.body as string)).toEqual({ from: "Urs", players: PLAYERS });
  });

  it("shows the key of the controls for a booked session", async () => {
    let headers: unknown;
    const answer = await sendInvitations({
      server: "https://game.test",
      code: "ABCDEFGH",
      adminKey: "lead",
      from: "Urs",
      players: PLAYERS,
      fetch: (async (_: unknown, init: RequestInit) => {
        headers = init.headers;
        return new Response("{}", { status: 403 });
      }) as typeof fetch,
    });
    expect(headers).toEqual({ "X-Admin-Key": "lead" });
    // Nothing about a key: a team lead has never seen one.
    expect("problem" in answer && answer.problem).not.toMatch(/key/);
  });

  it("says why nothing was sent", async () => {
    const problem = async (answer: () => Response): Promise<string> => {
      const { result } = await ask(answer);
      return "problem" in result ? result.problem : "";
    };
    expect(await problem(() => new Response("{}", { status: 403 }))).toMatch(/key/);
    expect(await problem(() => new Response("{}", { status: 404 }))).toMatch(/no longer exists/);
    const limit = Response.json({ left: 4, per: "day" }, { status: 429 });
    expect(await problem(() => limit)).toMatch(/Only 4 more mails are possible today/);
    // Too few answers, or none: it must not look as if all went well.
    expect(await problem(() => Response.json({ results: ["sent"] }))).toMatch(/may have been sent/);
    const lost = (): Response => {
      throw new TypeError("no answer");
    };
    expect(await problem(lost)).toMatch(/may have been sent/);
  });
});

function store(): Pick<Storage, "getItem" | "setItem" | "removeItem"> {
  const values = new Map<string, string>();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => void values.set(key, value),
    removeItem: (key) => void values.delete(key),
  };
}

describe("sending the link again", () => {
  it("keeps those a mail may have reached, for this session only", () => {
    const kept = store();
    const none = loadInvited(kept, "ABCDEFGH");
    const first = keepInvited(kept, none, "Urs", PLAYERS, ["sent", "failed"]);
    expect(first.players).toEqual([PLAYERS[0]]);
    const renamed = { name: "Anna B", address: "Anna@example.com" };
    keepInvited(kept, first, "Urs", [renamed, PLAYERS[1]!], ["sent", "unsure"]);
    expect(loadInvited(kept, "ABCDEFGH").players).toEqual([renamed, PLAYERS[1]]);
    expect(loadInvited(kept, "OTHERONE").players).toEqual([]);
    expect(loadInvited(kept, "ABCDEFGH").players).toEqual([]);
  });

  const HOUR = 60 * 60 * 1000;
  const NOW = Date.parse("2027-03-10T10:00:00Z");
  const invite = (kept: ReturnType<typeof store>, endsAt?: number) => {
    const none = loadInvited(kept, "ABCDEFGH", NOW);
    const known = invitedUntil(kept, none, { endsAt, over: false }, NOW);
    return keepInvited(kept, known, "Urs", PLAYERS, ["sent", "sent"], NOW);
  };
  const left = (kept: ReturnType<typeof store>): string | null => kept.getItem("cc.lead.invited");

  it("does not bring back somebody another tab has forgotten", () => {
    const kept = store();
    const old = invite(kept, NOW + HOUR);
    kept.removeItem("cc.lead.invited");
    const [, second] = PLAYERS;
    expect(keepInvited(kept, old, "Urs", [second!], ["sent"], NOW).players).toEqual([second]);
  });

  it("deletes the list on the next page after the session", () => {
    const kept = store();
    invite(kept, NOW + HOUR);
    forgetOver(kept, NOW + HOUR - 1);
    expect(loadInvited(kept, "ABCDEFGH", NOW + HOUR - 1).players).toEqual(PLAYERS);
    forgetOver(kept, NOW + HOUR);
    expect(left(kept)).toBeNull();
  });

  it("does not wait for ever where the server has not said when the session ends", () => {
    const kept = store();
    const invited = invite(kept);
    forgetOver(kept, NOW + 4 * HOUR - 1);
    expect(left(kept)).not.toBeNull();
    // Once it is started the end is known.
    invitedUntil(kept, invited, { endsAt: NOW + 5 * HOUR, over: false }, NOW + HOUR);
    forgetOver(kept, NOW + 5 * HOUR - 1);
    expect(left(kept)).not.toBeNull();
    forgetOver(kept, NOW + 5 * HOUR);
    expect(left(kept)).toBeNull();
  });

  it("deletes the list at once when the session has ended before its time", () => {
    const kept = store();
    const invited = invite(kept, NOW + HOUR);
    expect(invitedUntil(kept, invited, { endsAt: NOW + HOUR, over: false }, NOW)).toBe(invited);
    const none = invitedUntil(kept, invited, { endsAt: NOW + HOUR, over: true }, NOW);
    expect(none.players).toEqual([]);
    expect(left(kept)).toBeNull();
  });

  it("deletes at the end what another tab has kept of this session, but no other session's", () => {
    const kept = store();
    const end = { endsAt: NOW + HOUR, over: true };
    invite(kept, NOW + HOUR);
    invitedUntil(kept, { code: "OTHER", from: "", players: [] }, end, NOW);
    expect(left(kept)).not.toBeNull();
    invitedUntil(kept, { code: "ABCDEFGH", from: "", players: [] }, end, NOW);
    expect(left(kept)).toBeNull();
  });

  it("changes only the end of what is stored, which another tab may have changed", () => {
    const kept = store();
    const news = { endsAt: NOW + 2 * HOUR, over: false };
    const old = invite(kept, NOW + HOUR);
    const [ada] = PLAYERS;
    const newer = { code: "ABCDEFGH", ends: NOW + HOUR, from: "Eva", players: [ada] };
    kept.setItem("cc.lead.invited", JSON.stringify(newer));
    expect(invitedUntil(kept, old, news, NOW).ends).toBe(NOW + 2 * HOUR);
    expect(JSON.parse(left(kept)!)).toEqual({ ...newer, ends: NOW + 2 * HOUR });

    const other = JSON.stringify({ ...newer, code: "OTHER" });
    kept.setItem("cc.lead.invited", other);
    invitedUntil(kept, old, news, NOW);
    expect(left(kept)).toBe(other);

    kept.removeItem("cc.lead.invited");
    invitedUntil(kept, old, news, NOW);
    expect(left(kept)).toBeNull();
  });

  it("deletes a list from before that does not say when its session ends, or is not readable", () => {
    for (const old of [
      JSON.stringify({ code: "ABCDEFGH", from: "Urs", players: PLAYERS }),
      "{",
      "null",
    ]) {
      const kept = store();
      kept.setItem("cc.lead.invited", old);
      forgetOver(kept, NOW);
      expect(left(kept)).toBeNull();
    }
  });

  it("sends in requests the server takes and stops at its limit", async () => {
    const many = Array.from({ length: 23 }, (_, i) => ({
      name: `P${i}`,
      address: `p${i}@example.com`,
    }));
    const sizes: number[] = [];
    const answer = await resend(
      async (_from, players) => {
        sizes.push(players.length);
        return sizes.length < 3
          ? { results: players.map(() => "sent" as const) }
          : { problem: "Nothing sent. Only 0 more mails are possible for this session." };
      },
      "Urs",
      many,
    );
    expect(sizes).toEqual([10, 10, 3]);
    expect(answer).toMatch(/^Sent again to 20\. Nothing sent/);
  });

  it("says when a mail did not go", async () => {
    const answer = await resend(async () => ({ results: ["refused"] }), "Urs", [PLAYERS[0]!]);
    expect(answer).toBe("Sent again to 0. Anna: refused by the mail service.");
  });
});
