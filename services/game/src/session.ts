/**
 * One game session: a world, its players, and the rules for their input. Knows only the
 * `Transport` interface, so it runs over WebSockets and over the in-memory network.
 */
import {
  decodeInput,
  encodeMessage,
  isNewerSeq,
  type InputPacket,
  type Transport,
} from "@couch-crawl/protocol";
import {
  addHero,
  createWorld,
  removeHero,
  step,
  type HeroInput,
  type World,
} from "@couch-crawl/sim";

/** Inputs held back to even out network jitter. More than this and the oldest are dropped. */
export const MAX_QUEUED_INPUTS = 6;
/** A longer queue than this is drained at double speed, so a stall leaves no lasting delay. */
export const TARGET_QUEUED_INPUTS = 2;
/** Without a new input for this many ticks the hero stands still (frozen or hidden tab). */
export const STALE_INPUT_TICKS = 30;

export interface Player {
  peer: number;
  slot: number;
  queue: InputPacket[];
  /** The input being applied; repeated when nothing newer has arrived. */
  current: InputPacket | undefined;
  lastReceivedSeq: number | undefined;
  ticksWithoutInput: number;
}

/** The next input to apply. A skipped one passes its buttons on, so no key press is lost. */
function takeInput(queue: InputPacket[]): InputPacket | undefined {
  const next = queue.shift();
  if (next && queue.length >= TARGET_QUEUED_INPUTS) {
    const skipped = next.buttons;
    const following = queue.shift()!;
    return { ...following, buttons: following.buttons | skipped };
  }
  return next;
}

export class Session {
  readonly world: World;
  readonly players = new Map<number, Player>();

  constructor(
    readonly code: string,
    private readonly transport: Transport,
    seed: number,
  ) {
    this.world = createWorld(seed);
    transport.onPeerConnected((peer, role) => {
      if (role === "client") this.join(peer);
    });
    transport.onPeerDisconnected((peer) => this.leave(peer));
    transport.onUnreliable((data, from) => this.receiveInput(from, data));
  }

  private join(peer: number): void {
    const slot = addHero(this.world);
    if (slot === -1) {
      this.transport.sendReliable(encodeMessage({ type: "full" }), peer);
      this.transport.disconnectPeer(peer);
      return;
    }
    this.players.set(peer, {
      peer,
      slot,
      queue: [],
      current: undefined,
      lastReceivedSeq: undefined,
      ticksWithoutInput: 0,
    });
    this.transport.sendReliable(encodeMessage({ type: "welcome", code: this.code, slot }), peer);
  }

  private leave(peer: number): void {
    const player = this.players.get(peer);
    if (!player) return;
    removeHero(this.world, player.slot);
    this.players.delete(peer);
  }

  private receiveInput(peer: number, data: Uint8Array): void {
    const player = this.players.get(peer);
    if (!player) return;
    // A copy: a Node `Buffer` is a view into a larger pool, and its slice() is too.
    const result = decodeInput(new Uint8Array(data).buffer);
    if (!result.ok) return;
    const { seq } = result.packet;
    if (player.lastReceivedSeq !== undefined && !isNewerSeq(seq, player.lastReceivedSeq)) return;
    player.lastReceivedSeq = seq;
    player.queue.push(result.packet);
    if (player.queue.length > MAX_QUEUED_INPUTS) player.queue.shift();
  }

  /** Advances the session by one simulation tick. */
  tick(): void {
    const inputs = new Map<number, HeroInput>();
    for (const player of this.players.values()) {
      const next = takeInput(player.queue);
      player.ticksWithoutInput = next ? 0 : player.ticksWithoutInput + 1;
      if (player.ticksWithoutInput >= STALE_INPUT_TICKS) player.current = undefined;
      else player.current = next ?? player.current;
      if (player.current) inputs.set(player.slot, player.current);
    }
    step(this.world, inputs);
  }
}
