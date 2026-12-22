import { describe, expect, it } from "vitest";
import {
  MAX_NAME_LENGTH,
  cleanName,
  decodeJoinMessage,
  decodeServerMessage,
  joinMessage,
  encodeMessage,
  webSocketTransport,
  type SocketLike,
} from "../src/index";

class FakeSocket implements SocketLike {
  binaryType = "blob";
  readyState = 0;
  sent: Array<string | Uint8Array> = [];
  private listeners = new Map<string, (event: { data?: unknown }) => void>();
  send(data: string | Uint8Array): void {
    this.sent.push(data);
  }
  close(): void {
    this.emit("close");
  }
  addEventListener(type: string, listener: (event: { data?: unknown }) => void): void {
    this.listeners.set(type, listener);
  }
  emit(type: string, data?: unknown): void {
    if (type === "open") this.readyState = 1;
    if (type === "close") this.readyState = 3;
    this.listeners.get(type)?.({ data });
  }
}

describe("websocket transport", () => {
  it("queues reliable messages until open and routes text and binary frames", () => {
    const socket = new FakeSocket();
    const transport = webSocketTransport(socket, "client");
    const events: unknown[] = [];
    transport.onPeerConnected((id, role) => events.push([id, role]));
    transport.onReliable((text) => events.push(text));
    transport.onUnreliable((data) => events.push([...data]));
    transport.onPeerDisconnected((id) => events.push(["gone", id]));

    transport.sendReliable("early");
    transport.sendUnreliable(new Uint8Array([1]));
    expect(socket.sent).toEqual([]);
    socket.emit("open");
    expect(socket.sent).toEqual(["early"]);
    socket.emit("message", "hello");
    socket.emit("message", new Uint8Array([7, 8]).buffer);
    transport.close();
    transport.sendReliable("late");

    expect(events).toEqual([[0, "server"], "hello", [7, 8], ["gone", 0]]);
    expect(socket.sent).toEqual(["early"]);
    expect(socket.binaryType).toBe("arraybuffer");
  });
});

describe("server messages", () => {
  it("round-trips and rejects anything malformed", () => {
    const welcome = { type: "welcome", code: "ABCD", slot: 3, token: "secret" } as const;
    expect(decodeServerMessage(encodeMessage(welcome))).toEqual(welcome);
    for (const bad of [
      "{",
      "null",
      "7",
      '{"type":"nope"}',
      '{"type":"welcome","code":"A","slot":1.5}',
    ]) {
      expect(decodeServerMessage(bad)).toBeUndefined();
    }
  });
});

describe("join messages", () => {
  it("round-trips, cleans the name and rejects anything malformed", () => {
    const join = joinMessage("Zoë\u0007 <3", "abc", true);
    expect(decodeJoinMessage(encodeMessage(join))).toEqual({ ...join, name: "Zoë 3" });
    expect(cleanName("   ")).toBe("");
    expect([...cleanName("x".repeat(99))]).toHaveLength(MAX_NAME_LENGTH);
    for (const bad of ["{", "null", '{"type":"join"}', '{"type":"join","version":2,"name":7}']) {
      expect(decodeJoinMessage(bad)).toBeUndefined();
    }
  });
});
