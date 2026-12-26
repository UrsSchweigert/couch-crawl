/** The server end of `Transport` for one session: each WebSocket is one peer. */
import type { Browser, Role, Transport } from "@couch-crawl/protocol";
import type { RawData, WebSocket } from "ws";

/** A peer with this much unsent gets no datagrams: about three snapshots, so none go stale. */
const MAX_BUFFERED_BYTES = 4 * 1024;

export class SessionSockets implements Transport {
  readonly id = 0;
  readonly role = "server";
  private nextPeer = 1;
  private open = true;
  private readonly peers = new Map<number, WebSocket>();
  private readonly browsers = new Map<number, Browser>();
  /** How long each peer took to answer pings, in milliseconds, evened out a little. */
  private readonly delays = new Map<number, number>();
  /** When the ping was sent that a peer has not answered yet. */
  private readonly pinged = new Map<number, number>();
  /** Sockets that have not answered the last ping. */
  private readonly silent = new WeakSet<WebSocket>();
  private connectedHandlers: Array<(peerId: number, role: Role) => void> = [];
  private disconnectedHandlers: Array<(peerId: number) => void> = [];
  private reliableHandlers: Array<(message: string, from: number) => void> = [];
  private unreliableHandlers: Array<(data: Uint8Array, from: number) => void> = [];

  get connected(): boolean {
    return this.open;
  }

  get peerCount(): number {
    return this.peers.size;
  }

  attach(socket: WebSocket, role: "client" | "admin", browser: Browser = "other"): void {
    const id = this.nextPeer++;
    this.browsers.set(id, browser);
    this.peers.set(id, socket);
    socket.on("message", (data: RawData, isBinary: boolean) => {
      const bytes = data as Buffer;
      if (isBinary) for (const h of this.unreliableHandlers) h(bytes, id);
      else for (const h of this.reliableHandlers) h(bytes.toString("utf8"), id);
    });
    // A protocol error (oversized frame, bad UTF-8) is followed by "close".
    socket.on("error", () => {});
    socket.on("pong", () => {
      this.silent.delete(socket);
      const sent = this.pinged.get(id);
      if (sent === undefined) return;
      this.pinged.delete(id);
      const took = performance.now() - sent;
      this.delays.set(id, ((this.delays.get(id) ?? took) + took) / 2);
    });
    socket.on("close", () => {
      this.peers.delete(id);
      this.browsers.delete(id);
      this.delays.delete(id);
      this.pinged.delete(id);
      for (const h of this.disconnectedHandlers) h(id);
    });
    for (const h of this.connectedHandlers) h(id, role);
    // Not waiting for the next round, so that the lead sees soon how good the connection is.
    this.ping(id, socket);
  }

  private ping(id: number, socket: WebSocket): void {
    // One that is still out counts from when it was sent.
    if (!this.pinged.has(id)) this.pinged.set(id, performance.now());
    socket.ping();
  }

  /** Milliseconds to this peer and back; grows while an answer is late. */
  delayOf(peer: number): number | undefined {
    const sent = this.pinged.get(peer);
    const late = sent === undefined ? 0 : performance.now() - sent;
    const known = this.delays.get(peer);
    return known === undefined ? undefined : Math.max(known, late);
  }

  browserOf(peer: number): Browser {
    return this.browsers.get(peer) ?? "other";
  }

  /** Pings every peer and drops those that did not answer the previous ping. */
  heartbeat(): void {
    for (const [id, socket] of this.peers) {
      if (this.silent.has(socket)) socket.terminate();
      else {
        this.silent.add(socket);
        this.ping(id, socket);
      }
    }
  }

  disconnectPeer(peerId: number): void {
    this.peers.get(peerId)?.close();
  }

  sendReliable(message: string, to?: number): void {
    this.socket(to)?.send(message);
  }

  sendUnreliable(data: Uint8Array, to?: number): void {
    const socket = this.socket(to);
    if (socket && socket.bufferedAmount < MAX_BUFFERED_BYTES) socket.send(data);
  }

  private socket(to: number | undefined): WebSocket | undefined {
    if (to === undefined) throw new Error("server must name the receiving peer");
    return this.peers.get(to);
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
    this.open = false;
    for (const socket of this.peers.values()) socket.terminate();
  }
}
