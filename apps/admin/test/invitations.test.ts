import { describe, expect, it } from "vitest";
import { sendInvitations } from "../src/invitations";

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
