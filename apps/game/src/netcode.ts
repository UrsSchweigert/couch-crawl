/**
 * Client netcode: the own hero is predicted from the own input, everything else is drawn a
 * little in the past and interpolated between snapshots. Knows only the `Transport`
 * interface, so it is tested over the in-memory network.
 */
import { Calls } from "./signals";
import type { DeadLink } from "./trouble";
import {
  EntityKind,
  HOST_SLOT,
  HeroClass,
  MAX_LOAD_SECONDS,
  decodeServerMessage,
  decodeSnapshot,
  encodeInput,
  encodeMessage,
  fromRuns,
  isHeroClass,
  joinMessage,
  type ChatRefusal,
  type SecretProgress,
  type ShrineState,
  type Signal,
  type HeroClassValue,
  type Phase,
  type Pictures,
  type Refusal,
  type PartyRow,
  type HallState,
  type NumberRow,
  type OfferState,
  type RunSummary,
  type RosterEntry,
  type SelfState,
  type ShopAct,
  type InputPacket,
  type Snapshot,
  type SnapshotEntity,
  type Transport,
  type FailureMessage,
  type FloorState,
} from "@couch-crawl/protocol";
import {
  ARENA,
  DODGE_COST,
  generateFloor,
  openSecret,
  setDoor,
  CLASSES,
  TICK_RATE,
  moveGhost,
  moveHero,
  noDodge,
  turned,
  type AilmentValue,
  type HeroInput,
  heroSpeed,
  type Movable,
  type Room,
} from "@couch-crawl/sim";

/** Others are shown this far behind the newest server time: two snapshot intervals. */
export const INTERPOLATION_TICKS = 6;
/** Inputs kept for replay. Two seconds; a server silent for longer is gone anyway. */
const MAX_PENDING = TICK_RATE * 2;
const BUFFERED_SNAPSHOTS = 20;
/** Share of a correction still visible one tick later: most of it is gone after 200 ms. */
const CORRECTION_DECAY = 0.85;
/** Corrections further than this (a respawn, a long outage) are shown at once. */
const SNAP_DISTANCE = 120;
const TICK_MS = 1000 / TICK_RATE;

/** The own hero's movement state, as `moveHero` keeps it. */
export type Predicted = Omit<Movable, "health">;

/** The part of the prediction that the snapshot does not carry. */
type DodgeState = Pick<
  Predicted,
  "dodgeTicks" | "hopTicks" | "dodgeCooldown" | "dodgeHeld" | "invulnTicks" | "strikesHeld"
>;

const NO_DODGE: DodgeState = {
  ...noDodge(),
  dodgeCooldown: 0,
  dodgeHeld: false,
  invulnTicks: 0,
  strikesHeld: 0,
};

function dodgeState(own: Predicted): DodgeState {
  const { dodgeTicks, hopTicks = 0, dodgeCooldown, dodgeHeld, invulnTicks, strikesHeld } = own;
  return { dodgeTicks, hopTicks, dodgeCooldown, dodgeHeld, invulnTicks, strikesHeld };
}

/** An input on its way, and whether the hero could pay for a dodge as it was given. */
interface Sent extends InputPacket {
  pays: boolean;
}

export class ClientNet {
  /**
   * "disconnected": the connection is lost, and `Rejoin` tries to get it back. "gone": there is no
   * session to come back to.
   */
  status: "connecting" | "playing" | "disconnected" | "gone" | Refusal = "connecting";
  /** Why it is "gone". */
  dead: DeadLink = "not-found";
  /** A connection has been made, and the server has neither let the player in nor refused. */
  awaitsWelcome = true;
  phase: Phase = "lobby";
  /** The booked start, as ISO time, while it lies ahead: the run cannot start before. */
  begins: string | undefined;
  /** Whether pictures are taken in this session. */
  pictures: Pictures = "none";
  roster: RosterEntry[] = [];
  /** Set by the welcome; keep it to take the same hero up again. */
  token: string | undefined;
  onWelcome: (token: string) => void = () => {};
  /** A line in the chat, with who wrote it, by the name they had then. */
  onChat: (from: RosterEntry, text: string) => void = () => {};
  /** An own line that the server has not passed on. */
  onChatRefused: (reason: ChatRefusal, text: string) => void = () => {};
  /** The calls that are on, the own ones too. */
  readonly calls = new Calls();
  /** Somebody else has started to call. */
  onSignal: () => void = () => {};
  /** The way into the voice room, where the server has one. */
  onVoice: (url: string, token: string) => void = () => {};
  /** No longer in the session: `final` if removed or ended, else the connection is lost. */
  onOut: (final: boolean) => void = () => {};
  /** The team lead removed this player. */
  onRemoved: () => void = () => {};
  /** The server wants a picture of what is on the screen. */
  onPicture: (ticket: string) => void = () => {};
  /** Divine intervention has weakened this boss. */
  onIntervention: (boss: number) => void = () => {};
  /** What the own blows and heals have just done. */
  onNumbers: (rows: readonly NumberRow[]) => void = () => {};
  /** The game server was restarted, and the run goes on from the start of this floor. */
  onResumed: (floor: number) => void = () => {};
  /** Somebody is down, and nobody standing has done anything for a while, this player included. */
  onIdle: () => void = () => {};
  slot: number | undefined;
  /** The own hero as it will be once the server has seen every input sent so far. */
  own: Predicted | undefined;
  private seq = 0;
  /** What is left of past corrections: drawn position minus predicted position. */
  private offset = { x: 0, y: 0 };
  /** Aim the server last reported for the own hero. */
  serverAim: number | undefined;
  /** Aim sent with the last input; zero when the simulation aims. */
  private aim = { x: 0, y: 0 };
  private pending: Sent[] = [];
  /** Dodge state after each sent input, by `seq`; the server only confirms positions. */
  private dodges = new Map<number, DodgeState>();
  /** From the newest snapshot. */
  room: Room;
  /** What has changed on the floor, as the server last told it. */
  floor: FloorState | undefined;
  /** Squares of the floor that anybody of the party has seen. */
  explored = new Set<number>();
  /** The host of a kick-off, a ghost without a hero. */
  get isHost(): boolean {
    return this.slot === HOST_SLOT;
  }

  health = 100;
  action = 0;
  heroClass: HeroClassValue = HeroClass.Warrior;
  /** In Stealth, as the server last said. */
  hidden = false;
  /** What an elite or boss has left on the own hero, whether a friend is helping, and the slow. */
  ailment = 0;
  helped = false;
  slowed = false;
  /** How the own weapon and armour look, as the server last said. */
  looks: readonly [number, number] = [0, 0];
  /** The server counts the own hero in at the stairs. */
  ready = false;
  exitOpen = false;
  cleared = false;
  goingUp = false;
  self: SelfState | undefined;
  /** What the snapshots leave out of every hero. */
  party: PartyRow[] = [];
  /** The last boss's puzzle, in his hall. */
  hall: HallState | undefined;
  /** The vote on going on below the King, while it runs. */
  offer: OfferState | undefined;
  /** The server tick at which a bot takes over the own hero, for want of any key; 0: none does. */
  private idleUntil = 0;
  /** Of the last run that ended. */
  summary: RunSummary | undefined;
  /** The end screen may name the website: the server says so, and the lead has not switched it off. */
  website = false;
  /** Local time at which the session's time is up. */
  private endsAt: number | undefined;
  /** Local time of the last message from the server, and of the loss of the connection. */
  private heardAt: number;
  private lostAt: number | undefined;
  private snapshots: Snapshot[] = [];
  /** Local time of server tick 0, smoothed over the arrival times of the snapshots. */
  private clockOffset: number | undefined;

  constructor(
    private transport: Transport,
    private readonly now: () => number,
    /** The walls the prediction stops at, until the server names its floor. */
    room: Room = ARENA,
  ) {
    this.room = room;
    this.heardAt = now();
    this.listen(transport);
  }

  /** Takes a new connection in place of a lost one; `join` comes next. */
  reconnect(transport: Transport): void {
    this.transport.close();
    this.transport = transport;
    this.awaitsWelcome = true;
    this.listen(transport);
  }

  /** What still comes from a connection that has been replaced is not heard. */
  private listen(transport: Transport): void {
    transport.onReliable((text) => {
      if (transport !== this.transport) return;
      this.heardAt = this.now();
      const message = decodeServerMessage(text);
      if (!message || message.type === "denied" || message.type === "reward") return;
      // The team lead's page alone is told these.
      if (message.type === "progress" || message.type === "brought" || message.type === "lead")
        return;
      if (message.type === "timeLeft") this.endsAt = this.now() + message.seconds * 1000;
      else if (message.type === "floor") this.setFloor(message);
      else if (message.type === "explored") {
        if (message.seed !== this.room.seed) return;
        if (message.all) this.explored = new Set();
        for (const cell of fromRuns(message.runs)) this.explored.add(cell);
      } else if (message.type === "state") {
        this.setPhase(message.phase);
        this.begins = message.begins;
        this.pictures = message.pictures;
        this.website = message.website === true;
      } else if (message.type === "picture") this.onPicture(message.ticket);
      else if (message.type === "roster") this.roster = message.players;
      else if (message.type === "self") this.self = message;
      else if (message.type === "party") this.party = message.heroes;
      else if (message.type === "summary") this.summary = message;
      else if (message.type === "hall") this.hall = message.puzzle ? message : undefined;
      else if (message.type === "offer") this.offer = message.until > 0 ? message : undefined;
      else if (message.type === "idle") {
        if (message.until > 0 && this.idleUntil === 0) this.onIdle();
        this.idleUntil = message.until;
      } else if (message.type === "intervention") this.onIntervention(message.boss);
      else if (message.type === "numbers") this.onNumbers(message.rows);
      else if (message.type === "resumed") this.onResumed(message.floor);
      else if (message.type === "chat") {
        const from = this.roster.find((p) => p.slot === message.slot);
        if (from && message.text) this.onChat(from, message.text);
      } else if (message.type === "chatRefused") this.onChatRefused(message.reason, message.text);
      else if (message.type === "signal") {
        const fresh = this.calls.set(message.slot, message.signal, message.on);
        if (fresh && message.slot !== this.slot) this.onSignal();
      } else if (message.type === "voice") this.onVoice(message.url, message.token);
      else if (message.type === "welcome") {
        this.resync();
        this.slot = message.slot;
        this.status = "playing";
        this.awaitsWelcome = false;
        this.lostAt = undefined;
        this.token = message.token;
        this.onWelcome(message.token);
      } else {
        this.status = message.type;
        this.awaitsWelcome = false;
        // Nothing is left to vote on; the server sends no last word about it.
        this.offer = undefined;
        this.onOut(true);
        if (message.type === "removed") this.onRemoved();
      }
    });
    transport.onUnreliable((data) => {
      if (transport !== this.transport) return;
      this.heardAt = this.now();
      this.receive(data);
    });
    transport.onPeerDisconnected(() => {
      if (transport === this.transport) this.lose();
    });
  }

  private lose(): void {
    this.awaitsWelcome = false;
    // A refusal explains the disconnect better than the disconnect does.
    if (this.status === "connecting" || this.status === "playing") {
      this.status = "disconnected";
      this.lostAt = this.now();
    }
    if (this.status === "disconnected") this.onOut(false);
  }

  /** Gives a connection up that is as good as lost, without waiting for the browser to say so. */
  cut(): void {
    this.transport.close();
    this.lose();
  }

  /** There is no session to come back to. */
  gone(why: DeadLink): void {
    this.dead = why;
    this.status = "gone";
    this.onOut(true);
  }

  /** Milliseconds since the server was last heard. */
  silentFor(): number {
    return this.now() - this.heardAt;
  }

  /** Seconds since the connection was lost, while it is. */
  lostFor(): number | undefined {
    return this.lostAt === undefined ? undefined : (this.now() - this.lostAt) / 1000;
  }

  /** The server tells everything anew, on a clock that may be another one. */
  private resync(): void {
    this.calls.clear();
    this.idleUntil = 0;
    this.offer = undefined;
    this.toldLoad = 0;
    this.snapshots = [];
    this.clockOffset = undefined;
    this.pausedAt = -1;
    this.pending = [];
    this.dodges.clear();
    this.offset = { x: 0, y: 0 };
  }

  get shrines(): ShrineState | undefined {
    return this.floor?.shrines;
  }

  /** The own boon and how long it still runs, in ticks. */
  get boon(): { type: number; ticks: number } {
    const type = this.self?.shrine ?? 0;
    const at = this.timerTick();
    return { type, ticks: type ? Math.max(this.self!.shrineUntil - at, 0) : 0 };
  }

  /** Whose aura a hero shows, 0 for none, and which of its last steps it is in (`ebbOf`). */
  auraOf(slot: number): { type: number; ebb: number } {
    const row = this.party.find(([s]) => s === slot);
    return { type: row?.[2] ?? 0, ebb: row?.[3] ?? 0 };
  }

  /** What the abilities of the party are doing for a hero: `Aid` in packages/sim. */
  aidOf(slot: number): number {
    return this.party.find(([s]) => s === slot)?.[4] ?? 0;
  }

  get secrets(): SecretProgress | undefined {
    return this.floor?.secret;
  }

  get stairsHinted(): boolean {
    return this.floor?.stairs ?? false;
  }

  get floorMapped(): boolean {
    return this.floor?.floorMap ?? false;
  }

  get questsHinted(): boolean {
    return this.floor?.questMarks ?? false;
  }

  /** The hollow wall of this floor, if it has one, has fallen in. */
  private wallFallen = false;
  /** The end of the wait for the last hall, or of a longer camp there, that has been answered. */
  private toldLoad = 0;

  /** The last hall is loaded here: the server may be waiting to hear that. */
  tellLoaded(): void {
    const load = this.floor?.load || this.floor?.camp || 0;
    if (this.status !== "playing" || load === 0 || load === this.toldLoad) return;
    this.toldLoad = load;
    this.transport.sendReliable(encodeMessage({ type: "loaded" }));
  }

  private healthTold = false;
  /** How this computer does, once for a page: the operator sees counts for all players together. */
  tellHealth(loadSeconds: number, slow: boolean): void {
    if (this.status !== "playing" || this.healthTold) return;
    this.healthTold = true;
    const load = Math.min(Math.round(loadSeconds), MAX_LOAD_SECONDS);
    this.transport.sendReliable(encodeMessage({ type: "health", load, slow }));
  }

  /** The game has failed here. While the connection is lost it is not said: it is kept for later. */
  tellFailure(failure: FailureMessage): void {
    if (this.status === "playing") this.transport.sendReliable(encodeMessage(failure));
  }

  private setFloor(floor: FloorState): void {
    const { seed, level, open } = floor;
    // A hollow wall that has fallen in, now or on an earlier visit.
    const found = level > 0 && (floor.secret.found & (1 << (level - 1))) !== 0;
    const fallen = floor.secret.step > 0 || found;
    const same = this.room.seed === seed && this.room.level === level;
    // The run was taken back to before that: the wall stands again.
    const whole = same && !fallen && this.wallFallen;
    if (floor.intro > 0 && !this.floor?.intro) this.endDodge();
    this.floor = floor;
    // Before the puzzle of the last hall there is a camp, also when it begins again.
    if (floor.camp > 0) this.hall = undefined;
    if (whole) this.room = generateFloor(seed, level);
    if (!same) {
      this.room = generateFloor(seed, level);
      this.explored = new Set();
      this.hall = undefined;
      // Heroes come along; the fiends of the floor before would be drawn here for a moment, and
      // have its pictures loaded again.
      this.snapshots = this.snapshots.map((snapshot) => ({
        ...snapshot,
        entities: snapshot.entities.filter(
          ({ kind }) => kind === EntityKind.Hero || kind === EntityKind.Ghost,
        ),
      }));
    }
    const state = this.room.doors.map(() => false);
    this.room.doors.forEach((_, i) => setDoor(this.room, state, i, open.includes(i)));
    if (fallen) this.room = openSecret(this.room);
    this.wallFallen = fallen && this.room.secret?.kind === "wall";
  }

  /** The server's tick at the pause, for timers that must stand still with it. */
  private pausedAt = 0;

  private setPhase(phase: Phase): void {
    if (phase === "paused" && this.phase !== "paused") {
      // A newcomer hears of the pause before the first snapshot: that one sets the tick.
      this.pausedAt = this.clockOffset === undefined ? -1 : this.serverTick();
      this.endDodge();
    }
    this.phase = phase;
  }

  /** As on the server when everything stops: a dodge in progress ends there. */
  private endDodge(): void {
    for (const dodge of [...this.dodges.values(), ...(this.own ? [this.own] : [])]) {
      Object.assign(dodge, noDodge());
    }
  }

  /** Seconds until the session ends, once it has started. */
  secondsLeft(): number | undefined {
    if (this.endsAt === undefined) return undefined;
    return Math.max(Math.ceil((this.endsAt - this.now()) / 1000), 0);
  }

  /** The tick cooldowns are counted against. */
  timerTick(): number {
    return this.phase === "paused" ? this.pausedAt : this.serverTick();
  }

  /** Asks for a hero. Call once, right after connecting. */
  join(...wish: Parameters<typeof joinMessage>): void {
    this.transport.sendReliable(encodeMessage(joinMessage(...wish)));
  }

  /** Asks for another class; the next snapshot shows whether it was granted. */
  chooseClass(heroClass: HeroClassValue): void {
    if (this.status !== "playing") return;
    this.transport.sendReliable(encodeMessage({ type: "class", heroClass }));
  }

  /** The server says in the roster whether it is granted. */
  changeProfile(wish: { name?: string; color?: number }): void {
    if (this.status !== "playing") return;
    this.transport.sendReliable(encodeMessage({ type: "profile", ...wish }));
  }

  /** The team lead lets this player only read the chat. */
  get muted(): boolean {
    return this.roster.find((p) => p.slot === this.slot)?.muted ?? false;
  }

  /** A bot plays the own hero, until this player is back. */
  get bot(): boolean {
    return this.roster.find((p) => p.slot === this.slot)?.bot ?? false;
  }

  /**
   * Whether the server counts this hero where it counts the party: at the stairs and for the steps
   * of the quests. Not those who are away, played by a bot or still settling in.
   */
  counts(slot: number): boolean {
    return !this.roster.some((p) => p.slot === slot && (p.away || p.bot || p.settling));
  }

  /** Seconds until a bot takes over the own hero, while the server warns of that. */
  idleFor(): number | undefined {
    if (this.status !== "playing" || this.idleUntil === 0) return undefined;
    return Math.max(Math.ceil((this.idleUntil - this.timerTick()) / TICK_RATE), 0);
  }

  /** At the controls again. It counts here at once; the server says so in the next roster. */
  back(): void {
    if (this.status !== "playing" || (!this.bot && this.idleUntil === 0)) return;
    this.transport.sendReliable(encodeMessage({ type: "back" }));
    this.idleUntil = 0;
    this.roster = this.roster.map((p) => (p.slot === this.slot ? { ...p, bot: false } : p));
  }

  /** Seconds until the vote below the King is over at the latest. It stands still in a pause. */
  offerFor(): number {
    if (!this.offer) return 0;
    return Math.max(Math.ceil((this.offer.until - this.timerTick()) / TICK_RATE), 0);
  }

  /** Wants to go on below the King, or not today. */
  deeper(yes: boolean): void {
    if (this.status !== "playing") return;
    this.transport.sendReliable(encodeMessage({ type: "deeper", yes }));
  }

  /** Writes a line in the chat; it comes back from the server like everybody's. */
  say(text: string): void {
    if (this.status !== "playing") return;
    this.transport.sendReliable(encodeMessage({ type: "chat", text }));
  }

  signal(signal: Signal, on: boolean): void {
    if (this.status !== "playing") return;
    this.transport.sendReliable(encodeMessage({ type: "signal", signal, on }));
  }

  /** Asks for a fresh voice token. */
  askVoice(): void {
    if (this.status !== "playing") return;
    this.transport.sendReliable(encodeMessage({ type: "voice" }));
  }

  /** Takes a boon in the camp. */
  chooseBoon(index: number): void {
    if (this.status !== "playing") return;
    this.transport.sendReliable(encodeMessage({ type: "boon", index }));
  }

  /** Proposes, agrees or is done at the merchant's in the camp. */
  shop(act: ShopAct, ware: number, target: number): void {
    if (this.status !== "playing") return;
    this.transport.sendReliable(encodeMessage({ type: "shop", act, ware, target }));
  }

  /**
   * Neither in a pause, nor in a camp, nor while a boss is introduced or the last hall is loading
   * does the server move anybody.
   */
  private get still(): boolean {
    return (
      this.phase === "paused" ||
      (this.floor?.camp || this.floor?.intro || this.floor?.load || 0) > 0
    );
  }

  /** The most health a hero can have; undefined until the server has said. */
  mostHealth(slot: number): number | undefined {
    return this.party.find(([s]) => s === slot)?.[1];
  }

  /** Call once per simulation tick with the current controls. */
  sendInput(input: HeroInput): void {
    if (this.status !== "playing") return;
    // While paused the server moves nothing, so neither does the prediction; nor is a bot steered.
    const applied = this.still || this.bot ? { stickX: 0, stickY: 0, buttons: 0 } : input;
    const packet: InputPacket = { ...applied, seq: ++this.seq };
    this.transport.sendUnreliable(new Uint8Array(encodeInput(packet)));
    const sent = { ...packet, pays: (this.self?.resource ?? DODGE_COST) >= DODGE_COST };
    this.pending.push(sent);
    if (this.pending.length > MAX_PENDING) {
      this.dodges.delete(this.pending.shift()!.seq);
    }
    this.aim = { x: packet.aimX ?? 0, y: packet.aimY ?? 0 };
    this.offset.x *= CORRECTION_DECAY;
    this.offset.y *= CORRECTION_DECAY;
    if (this.own) {
      this.predict(this.own, sent);
      this.dodges.set(packet.seq, dodgeState(this.own));
    }
  }

  private predict(own: Predicted, packet: Sent): void {
    // While paused nothing moves, a started dodge included.
    if (this.still) return;
    if (this.isHost) moveGhost(own, packet, this.room);
    else {
      // Decided once: played again, a dodge that the server has been paid for by now stays one.
      const resource = packet.pays ? DODGE_COST : 0;
      moveHero(Object.assign(own, { health: this.health, resource }), packet, this.room);
      if (own.ailmentTicks) own.ailmentTicks--;
    }
  }

  /** The own hero as it should be drawn: the prediction, with corrections eased in. */
  view(): { x: number; y: number; aimX: number; aimY: number } | undefined {
    if (!this.own) return undefined;
    // What the bot does is not known beforehand: shown like everybody else.
    const steered = this.bot && this.shown().find((e) => this.isOwn(e));
    if (steered) {
      const { x, y, aim } = steered;
      return { x, y, aimX: Math.cos(aim), aimY: Math.sin(aim) };
    }
    const length = Math.hypot(this.aim.x, this.aim.y);
    const angle = this.serverAim;
    const assisted =
      angle === undefined
        ? { x: this.own.facingX, y: this.own.facingY }
        : { x: Math.cos(angle), y: Math.sin(angle) };
    const aim = length > 0 ? { x: this.aim.x / length, y: this.aim.y / length } : assisted;
    return {
      x: this.own.x + this.offset.x,
      y: this.own.y + this.offset.y,
      aimX: aim.x,
      aimY: aim.y,
    };
  }

  private receive(data: Uint8Array): void {
    const snapshot = decodeSnapshot(data);
    const newest = this.snapshots.at(-1);
    if (!snapshot || (newest && snapshot.tick <= newest.tick)) return;
    this.snapshots.push(snapshot);
    if (this.pausedAt < 0) this.pausedAt = snapshot.tick;
    this.exitOpen = snapshot.exitOpen ?? false;
    this.cleared = snapshot.cleared ?? false;
    this.goingUp = snapshot.goingUp ?? false;
    if (this.snapshots.length > BUFFERED_SNAPSHOTS) this.snapshots.shift();

    const offset = this.now() - snapshot.tick * TICK_MS;
    this.clockOffset =
      this.clockOffset === undefined ? offset : this.clockOffset * 0.95 + offset * 0.05;

    this.reconcile(snapshot);
  }

  /** Takes the server's position and replays the inputs it has not applied yet. */
  private reconcile(snapshot: Snapshot): void {
    const server = snapshot.entities.find((e) => this.isOwn(e));
    if (!server) return;
    if (!this.isHost) {
      this.serverAim = server.aim;
      this.health = server.health;
    }
    this.action = server.action;
    this.ready = server.ready ?? false;
    if (isHeroClass(server.variant)) this.heroClass = server.variant;
    this.hidden = server.hidden ?? false;
    this.ailment = server.ailment ?? 0;
    this.helped = server.helped ?? false;
    this.slowed = server.slowed ?? false;
    this.looks = server.looks ?? [0, 0];
    const drawn = this.view();
    const ack = snapshot.ackSeq;
    const dodge = (ack === undefined ? undefined : this.dodges.get(ack)) ?? NO_DODGE;
    if (ack !== undefined) {
      this.pending = this.pending.filter((p) => p.seq > ack);
      for (const seq of this.dodges.keys()) if (seq < ack) this.dodges.delete(seq);
    }
    this.own = {
      x: server.x,
      y: server.y,
      facingX: Math.cos(server.facing),
      facingY: Math.sin(server.facing),
      ...dodge,
      speed: this.isHost ? 100 : (this.self?.speed ?? heroSpeed(this)),
      stealthTicks: this.hidden ? this.stealthLeft(snapshot.tick) : 0,
      ailment: this.ailment as AilmentValue,
      ailmentTicks: this.ailment ? this.ticksTo(this.self?.ailmentUntil, snapshot.tick) : 0,
    };
    for (const packet of this.pending) this.predict(this.own, packet);
    if (!drawn) return;
    const x = drawn.x - this.own.x;
    const y = drawn.y - this.own.y;
    this.offset = Math.hypot(x, y) > SNAP_DISTANCE ? { x: 0, y: 0 } : { x, y };
  }

  /** The message with the end of a Stealth may come after the first snapshot that shows it. */
  private stealthLeft(tick: number): number {
    const whole = CLASSES[this.heroClass].stealth?.ticks ?? 0;
    return this.ticksTo(this.self?.stealthUntil, tick) || whole;
  }

  private ticksTo(until: number | undefined, tick: number): number {
    // In a pause the snapshots count on, but no timer runs.
    const at = this.phase === "paused" ? Math.round(this.pausedAt) : tick;
    return Math.max((until ?? 0) - at, 0);
  }

  /** Whether the next input walks the own hero the opposite way. */
  get turned(): boolean {
    return !this.isHost && !!this.own && turned(this.own);
  }

  /** The server's tick now, as estimated from the snapshots. */
  serverTick(): number {
    return this.clockOffset === undefined ? 0 : (this.now() - this.clockOffset) / TICK_MS;
  }

  /** Everything but the own hero, as it was `INTERPOLATION_TICKS` ago. */
  others(): SnapshotEntity[] {
    return this.shown().filter((e) => !this.isOwn(e));
  }

  private isOwn({ kind, id }: SnapshotEntity): boolean {
    return (kind === EntityKind.Hero || kind === EntityKind.Ghost) && id === this.slot;
  }

  private shown(): SnapshotEntity[] {
    if (this.clockOffset === undefined) return [];
    const tick = (this.now() - this.clockOffset) / TICK_MS - INTERPOLATION_TICKS;
    let after = this.snapshots.findIndex((s) => s.tick >= tick);
    if (after === -1) after = this.snapshots.length - 1;
    const to = this.snapshots[after];
    if (!to) return [];
    const from = this.snapshots[after - 1] ?? to;
    const span = to.tick - from.tick;
    const t = span > 0 ? Math.min(Math.max((tick - from.tick) / span, 0), 1) : 1;

    const before = new Map(from.entities.map((e) => [`${e.kind}:${e.id}`, e]));
    return to.entities.map((e) => {
      const a = before.get(`${e.kind}:${e.id}`) ?? e;
      return { ...e, x: a.x + (e.x - a.x) * t, y: a.y + (e.y - a.y) * t };
    });
  }
}
