/** Without a place to keep them, as before the bucket is made: there are no pictures anywhere. */
import { expect, it } from "vitest";
import { jpeg } from "../../../packages/protocol/test/jpeg";
import { DAY, SERVER_KEY, START, at, testService } from "./helpers";

const service = testService({ pictures: false });

it("tells the game server that there are none, and the pages nothing", async () => {
  await service.open();
  const token = await service.signIn("lead@example.test");
  const { body } = await service.confirmed(token, { kind: "trial", start: at(2 * DAY) });
  expect(body.pictures).toBe(undefined);
  service.time = START + 2 * DAY + 60_000;
  const path = `/session/${new URL(body.link).searchParams.get("code")}`;
  const key = { "X-Server-Key": SERVER_KEY };
  expect((await service.ask("GET", path, undefined, undefined, key)).body.pictures).toBe("none");
  const data = Buffer.from(jpeg()).toString("base64");
  const picture = { id: "0".repeat(32), score: 50, jpeg: data };
  const refused = { status: 409, body: { error: "no-pictures" } };
  const sent = await service.ask("POST", `${path}/pictures`, picture, undefined, key);
  expect(sent).toEqual(refused);
  const flipped = await service.ask("PUT", `/pictures/${body.id}`, { on: false }, token);
  expect(flipped).toEqual(refused);
  await service.sweep();
  expect((await service.ask("DELETE", "/account", undefined, token)).status).toBe(204);
});
