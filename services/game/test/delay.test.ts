import { EventEmitter } from "node:events";
import type { WebSocket } from "ws";
import { describe, expect, it, vi } from "vitest";
import { SessionSockets } from "../src/socketServer";

/** As much of a socket as the pings need. */
class FakeSocket extends EventEmitter {
  pings = 0;
  ended = false;
  ping(): void {
    this.pings++;
  }
  terminate(): void {
    this.ended = true;
  }
}

describe("how long the way to a peer is", () => {
  it("is measured from joining on, grows while an answer is late, and goes with the peer", () => {
    let now = 1000;
    const clock = vi.spyOn(performance, "now").mockImplementation(() => now);
    const sockets = new SessionSockets();
    const socket = new FakeSocket();
    sockets.attach(socket as never as WebSocket, "client");
    expect(socket.pings).toBe(1);
    expect(sockets.delayOf(1)).toBeUndefined();
    now += 40;
    socket.emit("pong");
    expect(sockets.delayOf(1)).toBe(40);
    // One slow answer counts for half.
    now += 5000;
    sockets.heartbeat();
    now += 80;
    socket.emit("pong");
    expect(sockets.delayOf(1)).toBe(60);
    now += 5000;
    sockets.heartbeat();
    now += 900;
    expect(sockets.delayOf(1)).toBe(900);
    // Without an answer until the next round it is dropped, as before.
    sockets.heartbeat();
    expect(socket.ended).toBe(true);
    socket.emit("close");
    expect(sockets.delayOf(1)).toBeUndefined();
    clock.mockRestore();
  });
});
