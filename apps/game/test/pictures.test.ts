import type Phaser from "phaser";
import { MemoryNetwork, encodeMessage, type ServerMessage } from "@couch-crawl/protocol";
import { describe, expect, it } from "vitest";
import { ClientNet } from "../src/netcode";
import { PICTURES_TEXT, withoutWords } from "../src/pictures";

const thing = (type: string, depth: number, visible = true) =>
  ({ type, depth, visible }) as unknown as Phaser.GameObjects.GameObject & { visible: boolean };

describe("a picture of the game", () => {
  it("shows no name and nothing that lies over the scene, for that one frame", () => {
    const hero = thing("Image", 500);
    const name = thing("Text", 500.5);
    const map = thing("Graphics", 100_000);
    const waves = thing("Graphics", 99_998);
    const unseen = thing("Text", 3, false);
    const all = [hero, name, map, waves, unseen];
    const show = withoutWords(all, 99_998);
    expect(all.map(({ visible }) => visible)).toEqual([true, false, false, false, false]);
    show();
    expect(all.map(({ visible }) => visible)).toEqual([true, true, true, true, false]);
  });

  it("is asked for by the server, which also says whether some are taken", () => {
    const network = new MemoryNetwork();
    const client = network.connect("client");
    const net = new ClientNet(client, () => 0);
    const tickets: string[] = [];
    net.onPicture = (ticket) => tickets.push(ticket);
    network.advance(1);
    const ticket = "0123456789abcdef".repeat(2);
    const state = {
      phase: "running",
      locked: false,
      shared: true,
      decorations: true,
      quests: 0,
    } as const;
    const tell = (message: ServerMessage): void =>
      network.server.sendReliable(encodeMessage(message), client.id);
    tell({ type: "state", ...state, pictures: "on" });
    tell({ type: "picture", ticket });
    network.advance(1);
    expect([net.pictures, net.status]).toEqual(["on", "connecting"]);
    expect(tickets).toEqual([ticket]);
  });

  it("is spoken of before anybody joins: who sees it, how long, and how to stop it", () => {
    expect(PICTURES_TEXT).toMatch(/no names, chat or voice/);
    expect(PICTURES_TEXT).toMatch(/Only your team lead and the organiser/);
    expect(PICTURES_TEXT).toMatch(/30 days.*switch this off/);
  });
});
