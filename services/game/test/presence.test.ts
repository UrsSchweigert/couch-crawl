/** A server that was stopped while people played says so after its next start. */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { Presence, RECENT_MS } from "../src/presence";
import { startGameServer } from "../src/server";

let folder: string;
beforeEach(() => void (folder = mkdtempSync(join(tmpdir(), "presence-"))));
afterEach(() => rmSync(folder, { recursive: true }));

it("knows who was playing just before, and forgets it when they had left or it is long ago", () => {
  let time = 1_000_000;
  const start = () => new Presence(folder, () => time);
  const first = start();
  expect(first.interrupted).toBe(0);
  first.keep(4);
  time += 60_000;
  const second = start();
  expect(second.interrupted).toBe(4);
  second.keep(0);
  expect(start().interrupted).toBe(0);
  second.keep(3);
  time += RECENT_MS;
  expect(start().interrupted).toBe(0);
  expect(Object.keys(JSON.parse(readFileSync(join(folder, "presence"), "utf8")))).toEqual([
    "at",
    "players",
  ]);
});

it("starts with a broken file and without a folder", () => {
  writeFileSync(join(folder, "presence"), "{");
  expect(new Presence(folder).interrupted).toBe(0);
  const none = new Presence();
  none.keep(3);
  expect(none.interrupted).toBe(0);
});

it("is told by /health", async () => {
  new Presence(folder).keep(5);
  const server = await startGameServer({ port: 0, runFolder: folder });
  try {
    const answer = await fetch(`http://127.0.0.1:${server.port}/health`);
    expect(await answer.json()).toMatchObject({ interrupted: 5, upSeconds: 0, mailsFailed: 0 });
  } finally {
    await server.close();
  }
});
