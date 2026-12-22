import { describe, expect, it } from "vitest";
import { MemoryNetwork } from "../src/transport";

function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

describe("MemoryNetwork", () => {
  it("announces connect and disconnect with the role", () => {
    const net = new MemoryNetwork();
    const events: string[] = [];
    net.server.onPeerConnected((id, role) => events.push(`+${id}:${role}`));
    net.server.onPeerDisconnected((id) => events.push(`-${id}`));
    const c = net.connect("client");
    net.connect("admin");
    net.advance(0);
    c.close();
    net.advance(0);
    expect(events).toEqual(["+1:client", "+2:admin", "-1"]);
    expect(c.connected).toBe(false);
  });

  it("delivers reliable messages in both directions", () => {
    const net = new MemoryNetwork();
    const c = net.connect("client");
    const got: string[] = [];
    net.server.onReliable((m, from) => {
      got.push(`s<${from}:${m}`);
      net.server.sendReliable("pong", from);
    });
    c.onReliable((m, from) => got.push(`c<${from}:${m}`));
    c.sendReliable("ping");
    net.advance(0);
    expect(got).toEqual(["s<1:ping", "c<0:pong"]);
  });

  it("delivers unreliable data as a copy after the latency", () => {
    const net = new MemoryNetwork();
    const c = net.connect("client", { latencyMs: 50 });
    const got: number[][] = [];
    net.server.onUnreliable((d) => got.push([...d]));
    const data = new Uint8Array([1, 2, 3]);
    c.sendUnreliable(data);
    data[0] = 9;
    net.advance(49);
    expect(got).toEqual([]);
    net.advance(1);
    expect(got).toEqual([[1, 2, 3]]);
  });

  it("drops unreliable datagrams by loss but never reliable ones", () => {
    const net = new MemoryNetwork(lcg(7));
    const c = net.connect("client", { loss: 0.5 });
    let unreliable = 0;
    let reliable = 0;
    net.server.onUnreliable(() => unreliable++);
    net.server.onReliable(() => reliable++);
    for (let i = 0; i < 1000; i++) {
      c.sendUnreliable(new Uint8Array(1));
      c.sendReliable("x");
    }
    net.advance(1000);
    expect(reliable).toBe(1000);
    expect(unreliable).toBeGreaterThan(400);
    expect(unreliable).toBeLessThan(600);
  });

  it("keeps reliable messages ordered under jitter", () => {
    const net = new MemoryNetwork(lcg(3));
    const c = net.connect("client", { latencyMs: 10, jitterMs: 100 });
    const got: string[] = [];
    net.server.onReliable((m) => got.push(m));
    for (let i = 0; i < 50; i++) c.sendReliable(String(i));
    net.advance(1000);
    expect(got).toEqual(Array.from({ length: 50 }, (_, i) => String(i)));
  });

  it("is repeatable for the same seed", () => {
    const run = (): number[] => {
      const net = new MemoryNetwork(lcg(42));
      const c = net.connect("client", { latencyMs: 20, jitterMs: 30, loss: 0.3 });
      const got: number[] = [];
      net.server.onUnreliable((d) => got.push(d[0]!));
      for (let i = 0; i < 100; i++) c.sendUnreliable(new Uint8Array([i]));
      net.advance(500);
      return got;
    };
    expect(run()).toEqual(run());
  });

  it("stops delivery to a closed peer and rejects sends from it", () => {
    const net = new MemoryNetwork();
    const c = net.connect("client");
    let n = 0;
    c.onReliable(() => n++);
    net.server.sendReliable("a", c.id);
    c.close();
    net.server.sendReliable("b", c.id);
    net.advance(0);
    expect(n).toBe(0);
    let s = 0;
    net.server.onReliable(() => s++);
    c.sendReliable("late");
    net.advance(0);
    expect(s).toBe(0);
  });

  it("requires the server to name a receiver", () => {
    const net = new MemoryNetwork();
    expect(() => net.server.sendReliable("x")).toThrow();
  });
});
