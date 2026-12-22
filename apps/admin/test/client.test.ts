import { describe, expect, it } from "vitest";
import { MemoryNetwork } from "@couch-crawl/protocol";
import { Session } from "../../../services/game/src/session";
import { AdminClient } from "../src/client";

function setup(key: string) {
  const network = new MemoryNetwork();
  const session = new Session("TEST", network.server, 1, () => "token", "key");
  const client = new AdminClient(network.connect("admin"), key);
  network.advance(1);
  network.advance(1);
  return { network, session, client };
}

describe("admin client", () => {
  it("follows the session and sends commands", () => {
    const { network, session, client } = setup("key");
    expect(client).toMatchObject({ status: "ready", phase: "lobby", locked: false });
    let changes = 0;
    client.onChange = () => changes++;
    client.send("lock");
    network.advance(1);
    network.advance(1);
    expect(session.locked).toBe(true);
    expect(client.locked).toBe(true);
    expect(changes).toBeGreaterThan(0);
  });

  it("switches the holiday decorations off and on", () => {
    const { network, client } = setup("key");
    expect(client.decorations).toBe(true);
    for (const on of [false, true]) {
      client.setDecorations(on);
      network.advance(1);
      network.advance(1);
      expect(client.decorations).toBe(on);
    }
  });

  it("says when the key is wrong", () => {
    const { network, client } = setup("other");
    network.advance(1);
    expect(client.status).toBe("denied");
  });
});
