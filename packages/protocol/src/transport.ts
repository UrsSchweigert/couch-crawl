/**
 * Transport abstraction between game server and its peers, plus a deterministic in-memory
 * implementation for tests and local mode. No DOM, Node or Phaser imports.
 */

export type Role = "server" | "client" | "admin";

/** Reliable messages arrive in order and never get lost; unreliable ones (inputs, snapshots) can. */
export interface Transport {
  readonly id: number;
  readonly role: Role;
  readonly connected: boolean;
  /** Reliable, ordered. Client and admin send to the server; the server sends to one peer. */
  sendReliable(message: string, to?: number): void;
  /** Unreliable datagram, e.g. an input packet or a snapshot. */
  sendUnreliable(data: Uint8Array, to?: number): void;
  /** Server only: closes the connection to one peer, after what is already queued for it. */
  disconnectPeer(peerId: number): void;
  onPeerConnected(handler: (peerId: number, role: Role) => void): void;
  onPeerDisconnected(handler: (peerId: number) => void): void;
  onReliable(handler: (message: string, from: number) => void): void;
  onUnreliable(handler: (data: Uint8Array, from: number) => void): void;
  close(): void;
}

export interface LinkConditions {
  /** One-way delay in ms. */
  latencyMs: number;
  /** Extra random one-way delay in [0, jitterMs). */
  jitterMs: number;
  /** Probability in [0, 1] that an unreliable datagram is dropped. */
  loss: number;
}

export const PERFECT_LINK: Readonly<LinkConditions> = { latencyMs: 0, jitterMs: 0, loss: 0 };

interface Packet {
  at: number;
  order: number;
  deliver: () => void;
}

interface Endpoint {
  transport: MemoryTransport;
  conditions: LinkConditions;
  /** Latest delivery time of a reliable message, to keep reliable messages ordered. */
  lastReliableAt: number;
}

/**
 * A simulated network with one server. Time only moves when `advance` is called, and all
 * randomness comes from the supplied generator, so runs are repeatable.
 */
export class MemoryNetwork {
  readonly server: MemoryTransport;
  private now = 0;
  private nextId = 1;
  private order = 0;
  private queue: Packet[] = [];
  private endpoints = new Map<number, Endpoint>();

  constructor(private readonly random: () => number = () => 0) {
    this.server = new MemoryTransport(this, 0, "server");
    this.endpoints.set(0, {
      transport: this.server,
      conditions: PERFECT_LINK,
      lastReliableAt: 0,
    });
  }

  /** Connects a new peer. The server sees it connected after the link delay. */
  connect(role: "client" | "admin", conditions: Partial<LinkConditions> = {}): MemoryTransport {
    const id = this.nextId++;
    const peer = new MemoryTransport(this, id, role);
    const full = { ...PERFECT_LINK, ...conditions };
    this.endpoints.set(id, { transport: peer, conditions: full, lastReliableAt: this.now });
    this.schedule(this.endpoints.get(id)!, true, () => {
      if (peer.connected) this.server.emitConnected(id, role);
    });
    return peer;
  }

  /** Moves time forward and delivers everything that is due, in order. */
  advance(ms: number): void {
    const end = this.now + ms;
    for (;;) {
      let best = -1;
      for (let i = 0; i < this.queue.length; i++) {
        const p = this.queue[i]!;
        const b = this.queue[best];
        if (p.at <= end && (!b || p.at < b.at || (p.at === b.at && p.order < b.order))) best = i;
      }
      if (best < 0) break;
      const [p] = this.queue.splice(best, 1);
      this.now = Math.max(this.now, p!.at);
      p!.deliver();
    }
    this.now = end;
  }

  /** @internal */
  route(
    from: MemoryTransport,
    to: number | undefined,
    reliable: boolean,
    deliver: (target: MemoryTransport) => void,
  ): void {
    if (!from.connected) return;
    // Clients and admins only talk to the server; the server must name its target.
    const target = from.role === "server" ? to : 0;
    if (target === undefined) throw new Error("server must name the receiving peer");
    const ep = this.endpoints.get(target);
    if (!ep || !ep.transport.connected) return;
    // The link conditions belong to the client or admin end of the connection.
    const link = this.endpoints.get(from.role === "server" ? target : from.id)!;
    if (!reliable && this.random() < link.conditions.loss) return;
    this.schedule(link, reliable, () => {
      if (ep.transport.connected) deliver(ep.transport);
    });
  }

  /** @internal */
  drop(peerId: number): void {
    const ep = this.endpoints.get(peerId);
    if (!ep || !ep.transport.connected) return;
    this.schedule(ep, true, () => {
      if (!ep.transport.connected) return;
      ep.transport.markClosed();
      // Like a socket, the dropped end learns of it too.
      ep.transport.emitDisconnected(this.server.id);
      this.server.emitDisconnected(peerId);
    });
  }

  /** @internal */
  disconnect(t: MemoryTransport): void {
    if (t.role === "server") {
      for (const [id, ep] of this.endpoints) if (id !== 0) ep.transport.markClosed();
      return;
    }
    this.schedule(this.endpoints.get(t.id)!, true, () => this.server.emitDisconnected(t.id));
  }

  private schedule(link: Endpoint, reliable: boolean, deliver: () => void): void {
    const c = link.conditions;
    // A steady link draws nothing: what is sent over it must not change how the others fare.
    let at = this.now + c.latencyMs + (c.jitterMs > 0 ? this.random() * c.jitterMs : 0);
    if (reliable) {
      at = Math.max(at, link.lastReliableAt);
      link.lastReliableAt = at;
    }
    this.queue.push({ at, order: this.order++, deliver });
  }
}

export class MemoryTransport implements Transport {
  private open = true;
  private connectedHandlers: Array<(peerId: number, role: Role) => void> = [];
  private disconnectedHandlers: Array<(peerId: number) => void> = [];
  private reliableHandlers: Array<(message: string, from: number) => void> = [];
  private unreliableHandlers: Array<(data: Uint8Array, from: number) => void> = [];

  constructor(
    private readonly network: MemoryNetwork,
    readonly id: number,
    readonly role: Role,
  ) {}

  get connected(): boolean {
    return this.open;
  }

  sendReliable(message: string, to?: number): void {
    this.network.route(this, to, true, (t) => t.emitReliable(message, this.id));
  }

  sendUnreliable(data: Uint8Array, to?: number): void {
    const copy = data.slice();
    this.network.route(this, to, false, (t) => t.emitUnreliable(copy, this.id));
  }

  disconnectPeer(peerId: number): void {
    if (this.role === "server") this.network.drop(peerId);
  }

  onPeerConnected(handler: (peerId: number, role: Role) => void): void {
    this.connectedHandlers.push(handler);
  }
  onPeerDisconnected(handler: (peerId: number) => void): void {
    this.disconnectedHandlers.push(handler);
  }
  onReliable(handler: (message: string, from: number) => void): void {
    this.reliableHandlers.push(handler);
  }
  onUnreliable(handler: (data: Uint8Array, from: number) => void): void {
    this.unreliableHandlers.push(handler);
  }

  close(): void {
    if (!this.open) return;
    this.network.disconnect(this);
    this.open = false;
  }

  /** @internal */
  markClosed(): void {
    this.open = false;
  }
  /** @internal */
  emitConnected(peerId: number, role: Role): void {
    for (const h of this.connectedHandlers) h(peerId, role);
  }
  /** @internal */
  emitDisconnected(peerId: number): void {
    for (const h of this.disconnectedHandlers) h(peerId);
  }
  /** @internal */
  emitReliable(message: string, from: number): void {
    for (const h of this.reliableHandlers) h(message, from);
  }
  /** @internal */
  emitUnreliable(data: Uint8Array, from: number): void {
    for (const h of this.unreliableHandlers) h(data, from);
  }
}
