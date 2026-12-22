import { describe, expect, it } from "vitest";
import { createHandler } from "./index.mjs";

function setup(state: string | undefined, key = "secret") {
  const started: string[] = [];
  const handler = createHandler({
    key,
    ec2: {
      find: async () => (state === undefined ? undefined : { id: "server", state }),
      start: async (id: string) => void started.push(id),
    },
  });
  const call = (given?: string, method = "POST") =>
    handler({
      requestContext: { http: { method } },
      headers: given === undefined ? {} : { "x-create-key": given },
    });
  return { call, started };
}

describe("start function", () => {
  it("does nothing without the right key", async () => {
    const { call, started } = setup("stopped");
    expect((await call()).statusCode).toBe(403);
    expect((await call("wrong")).statusCode).toBe(403);
    expect((await call("secret", "GET")).statusCode).toBe(405);
    expect(started).toEqual([]);
    // A function set up without a key obeys nobody.
    expect((await setup("stopped", "").call("")).statusCode).toBe(403);
  });

  it("starts a stopped server and only that", async () => {
    const stopped = setup("stopped");
    expect(JSON.parse((await stopped.call("secret")).body)).toEqual({ state: "pending" });
    expect(stopped.started).toEqual(["server"]);
    for (const state of ["pending", "running", "stopping"]) {
      const other = setup(state);
      expect(JSON.parse((await other.call("secret")).body)).toEqual({ state });
      expect(other.started).toEqual([]);
    }
    expect((await setup(undefined).call("secret")).statusCode).toBe(500);
  });
});
