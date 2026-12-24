import { describe, expect, it } from "vitest";
import { serverAddresses, serverFor } from "../src/config";
import { CreateError, createSession } from "../src/create";

/** Answers each address with the next status in its list; `0` is no answer. */
function network(answers: Record<string, number[]>) {
  const calls: { url: string; key: string | undefined }[] = [];
  const fetch = async (url: unknown, init?: RequestInit): Promise<Response> => {
    const headers = init?.headers as Record<string, string> | undefined;
    calls.push({ url: String(url), key: headers?.["X-Create-Key"] });
    const list = answers[String(url)]!;
    const status = list.length > 1 ? list.shift()! : list[0]!;
    if (status === 0) throw new TypeError("no answer");
    return new Response(JSON.stringify({ code: "CODE", adminKey: "admin" }), { status });
  };
  return { calls, fetch: fetch as typeof globalThis.fetch };
}

const START = "https://start.test/";
const SERVER = "https://game.test";
let clock = 0;
const time = {
  now: () => clock,
  sleep: async (ms: number) => void (clock += ms),
};

describe("creating a session", () => {
  it("starts the server, waits for it and says so", async () => {
    const net = network({
      [START]: [200],
      [`${SERVER}/health`]: [0, 502, 200],
      [`${SERVER}/sessions`]: [201],
    });
    let waits = 0;
    const owned = await createSession({
      ...time,
      server: SERVER,
      startUrl: START,
      key: "secret",
      onStarting: () => waits++,
      fetch: net.fetch,
    });
    expect(owned).toEqual({ code: "CODE", adminKey: "admin" });
    expect(waits).toBe(2);
    expect(net.calls.at(-1)).toEqual({ url: `${SERVER}/sessions`, key: "secret" });
  });

  it("asks only the server when there is no start function", async () => {
    const net = network({ [`${SERVER}/sessions`]: [201] });
    await createSession({ server: SERVER, fetch: net.fetch });
    expect(net.calls).toEqual([{ url: `${SERVER}/sessions`, key: undefined }]);
  });

  it("tells a wrong key from a server that does not come", async () => {
    const wrong = network({ [START]: [403] });
    await expect(
      createSession({ ...time, server: SERVER, startUrl: START, key: "x", fetch: wrong.fetch }),
    ).rejects.toEqual(new CreateError("wrong-key"));
    const silent = network({ [START]: [200], [`${SERVER}/health`]: [0] });
    await expect(
      createSession({ ...time, server: SERVER, startUrl: START, fetch: silent.fetch }),
    ).rejects.toMatchObject({ reason: "unreachable" });
  });
});

describe("server address", () => {
  it("is port 8787 of the page's host unless configured", () => {
    expect(serverAddresses(undefined, "box")).toEqual({
      http: "http://box:8787",
      ws: "ws://box:8787",
    });
    const hosted = { http: "https://game.test", ws: "wss://game.test" };
    expect(serverAddresses("https://game.test/", "box")).toEqual(hosted);
    expect(serverAddresses("wss://game.test", "box")).toEqual(hosted);
  });

  it("has a name of its own at the new address, and only there", () => {
    expect(serverFor("https://game.old.test", "wickwardens.com")).toBe(
      "https://game.wickwardens.com",
    );
    expect(serverFor("https://game.old.test", "old.test")).toBe("https://game.old.test");
    expect(serverFor(undefined, "localhost")).toBeUndefined();
  });
});
