/**
 * One game session: a world, its players, and the rules for their input. Knows only the
 * `Transport` interface, so it runs over WebSockets and over the in-memory network.
 */
import {
  ALL_QUESTS,
  Button,
  EntityKind,
  HOST_SLOT,
  PROTOCOL_VERSION,
  DEFAULT_REWARD,
  decodeAdminMessage,
  PLAYER_COLORS,
  decodeBoonMessage,
  HeroClass,
  SIGNAL_AGAIN_MS,
  decodeChatMessage,
  decodeSignalMessage,
  type Signal,
  decodeProfileMessage,
  decodeShopMessage,
  decodeVoiceRequest,
  isBackMessage,
  isLoadedMessage,
  voiceIdentity,
  type ProfileMessage,
  decodeClassMessage,
  decodeDeeperMessage,
  decodeFailure,
  decodeHealthMessage,
  decodeInput,
  decodeJoinMessage,
  encodeMessage,
  encodeSnapshot,
  holidayOn,
  isNewerSeq,
  neededClass,
  toRuns,
  type AdminCommand,
  CASTING_HALL,
  type Browser,
  type HeroClassValue,
  type Holiday,
  type InputPacket,
  type JoinMessage,
  type LeadState,
  type PartyRow,
  type Phase,
  type Pictures,
  type Refusal,
  type RosterEntry,
  slotAsFacing,
  type SelfState,
  type ShopMessage,
  type SnapshotEntity,
  type Transport,
} from "@couch-crawl/protocol";
import {
  feltBy,
  RUN_STEP,
  Action,
  Ailment,
  counter,
  needsFriend,
  bringToParty,
  intervene,
  interventionTarget,
  TICK_RATE,
  addGhost,
  addHero,
  heroCount,
  moveGhost,
  removeGhost,
  catchUp,
  chooseClass,
  looksOf,
  weaponLook,
  heroSpeed,
  maxHealth,
  noDodge,
  ebbOf,
  pickBoon,
  createWorld,
  doneShopping,
  propose,
  aidOf,
  keepHero,
  runningOf,
  resumeRun,
  saveRun,
  LAST_FLOOR,
  FINAL_FLOOR,
  goDeeper,
  kingBeaten,
  type KeptHero,
  shopState,
  skipIntro,
  questState,
  stairsHinted,
  hasFloorMap,
  questsHinted,
  secretProgress,
  vote,
  HeroWays,
  generateFloor,
  hallNews,
  isBoss,
  loneBoss,
  paceOf,
  SHOT_RADIUS,
  shotKind,
  REVIVE_TICKS,
  RunResult,
  windLeft,
  summarise,
  REVIVE_RANGE,
  lineOfSight,
  type Room,
  removeHero,
  setClass,
  standIn,
  step,
  takeFelt,
  type Hero,
  type HeroInput,
  type World,
} from "@couch-crawl/sim";
import { DIGEST_MARK, Decisions, digest } from "./decisions";
import { leadState, roundDelay } from "./leadState";
import {
  CHAT_BURST,
  CHAT_REFILL_MS,
  OFFER_SECONDS,
  PLANS,
  VOTE_SECONDS,
  WARNING_SECONDS,
  type Plan,
} from "./limits";
import { decided, neededOf } from "./offer";
import type { Photographer } from "./photographer";
import type { Checkpoint, SavedMember, SavedSession } from "./runs";
import { isSeatToken, seatToken } from "./seats";
import { failureLine } from "./stays";
import type { SavedTally, Tally } from "./tally";
import type { VoiceRoom } from "./voice";

/** A page says at most four failures each time it is let in; the rest of what it says is ignored. */
const FAILURES_HEARD = 20;
/** Reports by `POST` that are read for one session. */
const STRANGERS_A_MINUTE = 30;
/** Inputs held back to even out network jitter. More than this and the oldest are dropped. */
export const MAX_QUEUED_INPUTS = 6;
/** A longer queue than this is drained at double speed, so a stall leaves no lasting delay. */
export const TARGET_QUEUED_INPUTS = 2;
/** Without a new input for this many ticks the hero stands still (frozen or hidden tab). */
export const STALE_INPUT_TICKS = 12;
/** 20 snapshots per second. */
export const TICKS_PER_SNAPSHOT = 3;
/** Once a second: what the lead's controls show of the party. */
export const TICKS_PER_LEAD = TICK_RATE;
/** Between two looks for a scene worth a picture. */
const TICKS_PER_LOOK = 15;
/** Enemies further than this from a player's hero are not sent to that player. */
export const VIEW_RADIUS = 640;

/** A player gets at most one voice token in this time. */
export const VOICE_TOKEN_MS = 1000;

/** Arrows and light sent to one player, the nearest: enemies need the room in the snapshot. */
const MAX_BOLTS_SENT = 16;

/** How long a dropped player's hero follows the party before it leaves. */
export const AUTOPILOT_TICKS = 30 * TICK_RATE;
/** A connection that has not asked to join by then is closed. */
export const JOIN_TIMEOUT_TICKS = 10 * TICK_RATE;
/**
 * So long the party need not wait for somebody who has joined further down: neither at the stairs
 * nor at a boss.
 */
export const SETTLING_TICKS = 60 * TICK_RATE;
/**
 * When everybody else at the controls is down, the last ones standing hold up the run. So long
 * without a sign of them until they are warned, and until a bot plays their hero.
 */
export const IDLE_WARNING_TICKS = 40 * TICK_RATE;
export const IDLE_TICKS = 60 * TICK_RATE;
/** So long bots alone may take to get somebody up again; then their heroes fall as well. */
export const BOTS_ALONE_TICKS = 120 * TICK_RATE;
/** So long the players vote on going on below the King, at most. */
export const VOTE_TICKS = VOTE_SECONDS * TICK_RATE;
/** The autopilot stops this close to the hero it follows. */
const FOLLOW_DISTANCE = 60;
/** How far the autopilot goes out of its way for a fallen teammate. */
const HELP_DISTANCE = 300;
/** Players who have left and can still come back as before. */
const MAX_REMEMBERED = 40;

/** Who a hero belongs to; outlives the connection and the hero. */
interface Member {
  /** After a restart of the server, until they are back: `DIGEST_MARK` and the digest of it. */
  token: string;
  /** Empty: shown as "Player <number>". */
  name: string;
  slot: number;
  heroClass: HeroClassValue;
  /** Which of `PLAYER_COLORS`: nobody else in the session has it. */
  color: number;
  /** By the team lead, in the chat and in the voice room; holds when they come back. */
  muted: boolean;
  /**
   * A bot plays the hero until they are back: by the team lead, or because everybody else was down
   * and they did nothing. Holds through a reload.
   */
  bot: boolean;
  /** Lines they may still write in the chat, as of a time; a reload does not fill it up. */
  chat: { left: number; at: number };
  /** The calls they have on. */
  calling: Set<Signal>;
  /** Something was wrong when they called for "help": it ends when nothing is (`endCalls`). */
  forTrouble?: boolean;
  /** Their "help" goes to everybody and not to the healers alone (`wantsCompany`). */
  toAll?: boolean;
  /** When each kind of call last went on. */
  called: Partial<Record<Signal, number>>;
  /** Ticks left in which nobody waits for them; a reload does not end it. */
  settlingTicks: number;
  /** The hero as it left, to be restored: all of it on the floor it left, else what it keeps. */
  left: Hero | KeptHero | undefined;
  /** The floor it stood on: its place means nothing on another one. */
  leftFloor?: number | undefined;
  /** Their computer has said how it does; it counts once. */
  healthTold?: boolean;
  /** Who they are in the voice room; made with their first token. */
  voiceKey?: string;
  /** Was playing when the server was restarted and has not been back: a camp waits for them. */
  awaited?: boolean;
}

/** A personal link that has been opened. */
interface Seat {
  /** The page that opened the link last: an older one does not take the seat back by itself. */
  page?: string | undefined;
}

export interface Player {
  peer: number;
  slot: number;
  member: Member;
  queue: InputPacket[];
  /** The input being applied; repeated when nothing newer has arrived. */
  current: InputPacket | undefined;
  lastReceivedSeq: number | undefined;
  ticksWithoutInput: number;
  appliedSeq: number | undefined;
  /** When a bot takes over, as last told; 0: it does not. */
  toldIdle: number;
  /** The last `self` message sent, to send only changes. */
  toldSelf: string;
  toldFloor: string;
  toldParty: string;
  toldHall: string;
  /** The vote as last told; empty: nothing, or that it is over. */
  toldOffer: string;
  /**
   * What they have said to going on below the King. It goes with the connection: whoever comes back
   * votes anew.
   */
  deeper?: boolean | undefined;
  /** The squares of the floor already sent: how many of which set. */
  toldExplored: { of: Set<number> | undefined; count: number };
  /** Has said that this floor is loaded, since the party came there. */
  loaded: boolean;
  /** When the last voice token was made for them. */
  voiceAt?: number;
  /** Failures that their page has told over this connection. */
  failures?: number;
}

/** What is told of a run once the session has ended. */
interface Farewell {
  /** "over": won or lost; "ended": stopped on the way. */
  phase: "over" | "ended";
  /** To players: the end screen, as messages; before them comes the state as it is by then. */
  messages: string[];
  /** To the team lead: the figures of the run. */
  lead: LeadState;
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
  world: World;
  phase: Phase = "lobby";
  /** Set by the server when the session is created. */
  plan: Plan = "team";
  /**
   * Milliseconds, for the time limit. The server gives its clock: time passes for a session
   * that is not ticked, too. Without one, the session's own ticks are counted.
   */
  now: () => number = () => (this.ticksRun * 1000) / TICK_RATE;
  /** The date, like "2027-02-06", for holiday surprises. Without one there are none. */
  today: () => string = () => "";
  /** Whether floors have them; the lead can switch them off. */
  private decorations = true;
  /** Whether the end screen names the website; the lead can switch that off. */
  private website = true;
  /** Whose surprise each floor has, by its seed: midnight changes none that has been seen. */
  private surprises = new Map<number, Holiday | "">();
  private ticksRun = 0;
  /** From the first start; restarts, pauses and an empty session do not move it. */
  private endsAt: number | undefined;
  /** The end of a booked time, in `now`'s milliseconds, whether the run has started or not. */
  private deadline: number | undefined;
  /** The booked start while it lies ahead: until then people gather, and the run cannot start. */
  private begins: { at: number; time: string } | undefined;
  private warned = false;
  /** The last progress told to the admin controls, without the time. */
  private toldProgress = "";
  /**
   * Ticks in which somebody was down and none of the players standing did anything: one count for
   * all of them, begun anew with every sign and whenever others stand (`idleGroup`).
   */
  private idleTicks = 0;
  /** Which players the count is of, by connection. */
  private idleGroup = "";
  /** Ticks in which everybody at the controls was down and only others stood. */
  private botsAloneTicks = 0;
  /** Who the last roster said is settling in. */
  private toldSettling = "";
  /** Seconds of the session that had passed when this run began. */
  private runSince = 0;
  /**
   * Where the lead can restart from, once a boss has been beaten: the run as it was when the last one
   * fell, or when the party left floor 9 after that. It lasts as long as the session.
   */
  private checkpoint: Checkpoint | undefined;
  /**
   * Where the run goes on after a restart of the server: the run as the party came to this floor, or
   * the checkpoint once the boss of the floor has fallen. Undefined on the surface it starts from.
   */
  private floorStart: Checkpoint | undefined;
  /** Set by the server for a booked session: called whenever `saved` is another one. */
  onChange: (() => void) | undefined;
  /** Set by the server for a booked session: called whenever it ends, also once more after `reopen`. */
  onEnded: (() => void) | undefined;
  /** The counts as `keepCounts` last had them kept. */
  private keptCounts: string | undefined;
  /** Ticks left of the vote on going on below the King, while there is one. */
  private voteTicks: number | undefined;
  /** After a restart of the server nothing goes on before the first player is back. */
  private held = false;
  /** The floor the run went on from after a restart, while the party is on it. */
  private resumed: number | undefined;
  /** Whether enemies come once the run has started; the server turns this on. */
  spawnPacks = false;
  /** Which bosses are introduced with a film, one bit for each; the server sets this too. */
  intros = 0;
  /** Set by the server where a media server is configured; without one there is no voice chat. */
  voice: VoiceRoom | undefined;
  /** Set by the server where pictures can be kept; without one none are taken. */
  photographer: Photographer | undefined;
  /** Set by the server for a booked session: counts how it is played, for all together. */
  tally: Tally | undefined;
  /** Set by the server: milliseconds to a connection and back, once known. */
  delayOf: (peer: number) => number | undefined = () => undefined;
  /** Set by the server: the browser family of a connection. */
  browserOf: (peer: number) => Browser = () => "other";
  /** Which puzzle the last boss sets; 0: as the run's seed says. */
  puzzle = 0;
  /**
   * Which quests the next run has: all, but for those the team lead unticks. Those of the running one
   * are the world's.
   */
  quests = ALL_QUESTS;
  /** What the team lead promises for a won run; empty: the default. Only admins are told. */
  private reward = "";
  private strangersSince = -Infinity;
  private strangersHeard = 0;
  /** No new players; those who were in can come back. */
  locked = false;
  /**
   * Mutes, removals and the switch of the shared link. The server sets those from before a restart.
   */
  decisions = new Decisions();
  /** Personal links that have been opened, by token. */
  private readonly seats = new Map<string, Seat>();
  /** Connected players by peer. */
  readonly players = new Map<number, Player>();
  /** Whoever shows this comes as the host; without one nobody can. Set by the server. */
  hostKey: string | undefined;
  /**
   * The host of a kick-off, while connected. Not among the players: nothing that counts, waits for
   * or looks after players may see them.
   */
  host: Player | undefined;
  /** The host as last seen, to come back as they were, and where the ghost stood. */
  private hostBefore:
    { member: Member; seed: number | undefined; x: number; y: number } | undefined;
  /** Dropped players whose hero is still here, by token. */
  private readonly away = new Map<string, { member: Member; ticksLeft: number }>();
  /** Players whose hero has left, by token. */
  private readonly gone = new Map<string, Member>();
  /** The end screen that everybody is shown at the end; undefined before there is one. */
  private farewell: Farewell | undefined;
  /** That of the last run that was won. */
  private won: Farewell | undefined;
  /** By admin controls: what they were last told of the party. */
  private readonly toldLead = new Map<number, string>();
  /** Connected admin controls that have shown the key. */
  private readonly admins = new Set<number>();
  /** Connections that have not said who they are yet: ticks left to do so. */
  private readonly pending = new Map<number, { admin: boolean; ticksLeft: number }>();

  private readonly ways = new HeroWays();

  /** Where every run starts: the surface, unless a test hands in a dungeon floor. */
  private readonly firstLevel: number;
  /** The seed of the latest run begun, without its floor: a new run is one `RUN_STEP` on. */
  private lastRun: number;

  constructor(
    readonly code: string,
    private readonly transport: Transport,
    seed: number,
    /** Secret and unguessable; the server passes a cryptographic generator. */
    private readonly makeToken: () => string,
    /** Whoever shows this controls the session. */
    private readonly adminKey: string,
    room: Room = generateFloor(seed, 0),
  ) {
    this.firstLevel = room.level ?? 1;
    this.lastRun = ((room.seed ?? seed) - this.firstLevel) >>> 0;
    this.world = createWorld(seed, room);
    transport.onPeerConnected((peer, role) => {
      if (role === "server") return;
      this.pending.set(peer, { admin: role === "admin", ticksLeft: JOIN_TIMEOUT_TICKS });
    });
    transport.onPeerDisconnected((peer) => this.drop(peer));
    transport.onReliable((text, from) => this.receive(from, text));
    transport.onUnreliable((data, from) => this.receiveInput(from, data));
  }

  /** The link without a seat lets new players in. Who was in can come back until the end. */
  get shared(): boolean {
    return this.decisions.shared;
  }

  /** The token of the personal link for an address, always the same; nothing is kept of it. */
  seatFor(address: string): string {
    return seatToken(this.adminKey, this.code, address);
  }

  /** For a booked session: it is over at this time at the latest. */
  closeBy(time: number): void {
    this.deadline = time;
  }

  /** For a session that is open before its booked start: `time` is that start, for the pages. */
  holdUntil(at: number, time: string): void {
    this.begins = { at, time };
  }

  /** The booked start lies ahead. */
  get early(): boolean {
    return this.begins !== undefined && this.now() < this.begins.at;
  }

  /** The booking is gone: over at once and for good, and everybody is told. */
  cancel(): void {
    this.endsAt = this.now();
    if (this.phase !== "ended") {
      this.end();
      this.sendState();
    }
    // No time left, so the lead cannot open it again either.
    this.sendTimeLeft();
  }

  /** Whether there is anything to simulate or to time out. */
  get active(): boolean {
    const { players, away, pending, host, held } = this;
    return players.size > 0 || (away.size > 0 && !held) || pending.size > 0 || host !== undefined;
  }

  /** Everybody who is told what goes on: the players and the host. */
  private get here(): Player[] {
    return this.host ? [...this.players.values(), this.host] : [...this.players.values()];
  }

  private receive(peer: number, text: string): void {
    const waiting = this.pending.get(peer);
    if (waiting && !waiting.admin) {
      const message = decodeJoinMessage(text);
      if (!message) return;
      this.pending.delete(peer);
      this.join(peer, message);
      return;
    }
    const player = this.players.get(peer);
    if (player) {
      if (isBackMessage(text)) this.setBot(player.member, false);
      const wish = decodeClassMessage(text);
      const profile = decodeProfileMessage(text);
      const boon = decodeBoonMessage(text);
      const wanted = decodeShopMessage(text);
      const call = decodeSignalMessage(text);
      const line = decodeChatMessage(text);
      const deeper = decodeDeeperMessage(text);
      if (isBackMessage(text) || wish || profile || boon || wanted || call || line) {
        if (this.world.heroes[player.slot]!.health > 0) this.idleTicks = 0;
      }
      // Whoever does any of this is at the controls again. A line in the chat may be a goodbye.
      if (wish || profile || boon || wanted || call || deeper) this.setBot(player.member, false);
      if (wish) this.changeClass(player.member, wish.heroClass);
      if (profile) this.changeProfile(player.member, profile);
      if (boon && this.phase !== "paused") pickBoon(this.world, player.slot, boon.index);
      if (wanted && this.phase !== "paused") this.shop(player.slot, wanted);
      if (deeper && this.voteTicks !== undefined && this.phase === "over")
        player.deeper = deeper.yes;
      if (line) this.chat(peer, player.member, line.text);
      if (call) this.signal(peer, player, call.signal, call.on);
      if (decodeVoiceRequest(text)) this.offerVoice(player);
      if (isLoadedMessage(text)) player.loaded = true;
      this.hearFailure(player, text);
      const health = decodeHealthMessage(text);
      if (health && !player.member.healthTold) {
        player.member.healthTold = true;
        this.tally?.health(health);
      }
      return;
    }
    if (this.host?.peer === peer) {
      this.hear(this.host, text);
      return;
    }
    const message = decodeAdminMessage(text);
    if (waiting && message?.type === "auth") {
      this.pending.delete(peer);
      if (message.key !== this.adminKey) {
        this.transport.sendReliable(encodeMessage({ type: "denied" }), peer);
        this.transport.disconnectPeer(peer);
        return;
      }
      this.checkTime();
      this.admins.add(peer);
      this.sendState(peer);
      this.sendTimeLeft(peer);
      this.sendProgress(peer);
      this.sendReward();
      this.sendRoster();
      this.sendLead();
      this.sendResumed(peer);
    } else if (this.admins.has(peer) && message?.type === "reward") {
      // What has been won stays as it was promised, also on the way further down. None is kept
      // over a restart of the server, so an empty one can still be filled.
      if (!kingBeaten(this.world) || this.reward === "") this.reward = message.text;
      this.sendReward();
    } else if (this.admins.has(peer) && message?.type === "decorations") {
      this.decorations = message.on;
      this.onChange?.();
      // Seen at once, in a pause too.
      for (const player of this.here) player.toldFloor = "";
      this.sendState();
    } else if (this.admins.has(peer) && message?.type === "website") {
      this.website = message.on;
      this.onChange?.();
      this.sendState();
    } else if (this.admins.has(peer) && message?.type === "pictures") {
      void this.photographer?.switch(message.on);
      this.sendState();
    } else if (this.admins.has(peer) && message?.type === "quests") {
      this.quests = message.mask;
      this.onChange?.();
      this.sendState();
    } else if (this.admins.has(peer) && message?.type === "admin") {
      this.command(message.command, message.slot);
    }
  }

  /** The game failed for them, says their page: once it is back if it could not before. */
  private hearFailure(player: Player, text: string): void {
    const { peer, member, failures = 0 } = player;
    if (!this.tally || failures >= FAILURES_HEARD) return;
    const failure = decodeFailure(text);
    if (!failure) return;
    player.failures = failures + 1;
    const browser = this.browserOf(peer);
    if (this.tally.stays.failed(digest(member.token), failure, browser)) {
      console.error(failureLine(failure, browser, this.names));
    }
  }

  /** Whether to read one more report of somebody who did not get in: anybody can send them. */
  hearsStrangers(now: number): boolean {
    if (!this.tally?.stays.takesStrangers) return false;
    if (now - this.strangersSince >= 60_000) {
      this.strangersSince = now;
      this.strangersHeard = 0;
    }
    return ++this.strangersHeard <= STRANGERS_A_MINUTE;
  }

  /** The same from a page that has not come so far as to join. */
  strangerFailed(text: string, browser: Browser): void {
    const failure = this.tally && decodeFailure(text);
    if (failure && this.tally!.stays.strangerFailed(failure, browser)) {
      console.error(failureLine(failure, browser, this.names));
    }
  }

  /** The program stood still. False: nobody was here, or it is not counted. */
  stalled(): boolean {
    if (!this.tally || this.here.length === 0) return false;
    this.tally.stays.stalled(this.digests);
    return true;
  }

  private get digests(): string[] {
    return this.here.map(({ member }) => digest(member.token));
  }

  /** Of everybody who is known here, for keeping them out of the log. */
  private get names(): string[] {
    const { here, away, gone, hostBefore } = this;
    const members = [...[...here, ...away.values()].map((p) => p.member), ...gone.values()];
    return [...members, ...(hostBefore ? [hostBefore.member] : [])].map(({ name }) => name);
  }

  /** The counts for the server's disk, with who is connected right now. */
  get savedTally(): SavedTally | undefined {
    const { tally } = this;
    if (tally) tally.stays.here = this.digests;
    return tally?.saved;
  }

  /** The host talks and calls like a player, and has no say in the game. */
  private hear(host: Player, text: string): void {
    const { peer, member } = host;
    this.hearFailure(host, text);
    const name = decodeProfileMessage(text)?.name;
    if (name !== undefined && name !== member.name) {
      member.name = name;
      this.sendRoster();
    }
    const line = decodeChatMessage(text);
    if (line) this.chat(peer, member, line.text);
    const call = decodeSignalMessage(text);
    // A ghost needs no healer.
    if (call?.signal === "here") this.signal(peer, host, call.signal, call.on);
    if (decodeVoiceRequest(text)) this.offerVoice(host);
  }

  private shop(slot: number, { act, ware, target }: ShopMessage): void {
    if (act === "done") doneShopping(this.world, slot);
    else if (act === "propose") propose(this.world, slot, ware, target);
    else vote(this.world, slot, ware, target, act === "yes");
  }

  /** Passed on to every player and kept nowhere. */
  private chat(peer: number, { slot, muted, chat }: Member, text: string): void {
    const now = this.now();
    chat.left = Math.min(chat.left + (now - chat.at) / CHAT_REFILL_MS, CHAT_BURST);
    chat.at = now;
    if (muted || chat.left < 1) {
      const reason = muted ? "muted" : "fast";
      this.transport.sendReliable(encodeMessage({ type: "chatRefused", reason, text }), peer);
      return;
    }
    chat.left--;
    const message = encodeMessage({ type: "chat", slot, text });
    for (const to of this.here) this.transport.sendReliable(message, to.peer);
  }

  /** On or off. "on" is ignored for a while after the last one: the sender's button stays off. */
  private signal(peer: number, { slot, member }: Player, signal: Signal, on: boolean): void {
    if (member.calling.has(signal) === on) return;
    if (on) {
      const now = this.now();
      const last = member.called[signal];
      if (last !== undefined && now - last < SIGNAL_AGAIN_MS) return;
      member.called[signal] = now;
      member.calling.add(signal);
      if (signal === "help") member.forTrouble = this.inTrouble(slot);
    } else member.calling.delete(signal);
    const message = encodeMessage({ type: "signal", slot, signal, on });
    // Off to everybody: who heard it may no longer be who would hear it now.
    const to = on
      ? this.hearers(peer, signal)
      : this.here.map((p) => p.peer).filter((p) => p !== peer);
    for (const each of [peer, ...to]) this.transport.sendReliable(message, each);
  }

  /**
   * "here" goes to every other player, "help" to those with a healer, or to everyone if there is
   * none among the others or if anybody can help: with burrs, a dark lamp or under the bell.
   */
  private hearers(from: number, signal: Signal): number[] {
    const others = this.here.filter(({ peer }) => peer !== from);
    // Where a bot stands in nobody hears it.
    const healers = others.filter(
      ({ slot, member }) => !member.bot && this.world.heroes[slot]?.heroClass === HeroClass.Cleric,
    );
    const caller = this.here.find(({ peer }) => peer === from);
    const forHealers = signal === "help" && !(caller && this.wantsCompany(caller.slot));
    const chosen = forHealers && healers.length > 0 ? healers : others;
    return chosen.map(({ peer }) => peer);
  }

  /** A call made in trouble ends once nothing is wrong any more, for everybody who sees it. */
  private endCalls(): void {
    for (const player of this.players.values()) {
      const { slot, member, peer } = player;
      if (!member.calling.has("help") || !member.forTrouble || this.inTrouble(slot)) continue;
      this.signal(peer, player, "help", false);
      // Their key works again at once: the next trouble need not wait.
      delete member.called.help;
    }
  }

  /** Burrs or the bell have come over somebody whose call only the healers have heard so far. */
  private widenCalls(): void {
    let more = false;
    for (const { slot, member } of this.here) {
      const wants = member.calling.has("help") && this.wantsCompany(slot);
      if (wants && !member.toAll) more = true;
      member.toAll = wants;
    }
    if (more) this.retell();
  }

  /**
   * Down, under the bell or with an ailment. Not wounds, which have no clear end, and not the slow:
   * a trap wounds and slows, and a call for healing would end with the slow.
   */
  private inTrouble(slot: number): boolean {
    const hero = this.world.heroes[slot];
    const ails = !!hero && (hero.health <= 0 || hero.ailment !== Ailment.None);
    return ails || this.underTheBell(slot);
  }

  private underTheBell(slot: number): boolean {
    return this.world.shots.some((shot) => shot.bell && shot.targetSlot === slot);
  }

  /** Any friend will do, by standing there. */
  private wantsCompany(slot: number): boolean {
    const hero = this.world.heroes[slot];
    return this.underTheBell(slot) || (!!hero && needsFriend(hero));
  }

  /** Who is away no longer calls. */
  private hush(member: Member): void {
    for (const signal of member.calling) {
      const message = encodeMessage({ type: "signal", slot: member.slot, signal, on: false });
      for (const to of this.here) this.transport.sendReliable(message, to.peer);
    }
    member.calling.clear();
  }

  /**
   * Who hears a call changes with who is there and who heals: those on are told again to whoever
   * should hear them now. Hearing one twice changes nothing.
   */
  private retell(): void {
    for (const { peer: from, slot, member } of this.here) {
      for (const signal of member.calling) {
        const message = encodeMessage({ type: "signal", slot, signal, on: true });
        for (const to of this.hearers(from, signal)) this.transport.sendReliable(message, to);
      }
    }
  }

  /** A token for the voice room, where there is one. */
  private offerVoice(player: Player): void {
    const voice = this.voice;
    const now = this.now();
    if (!voice || (player.voiceAt !== undefined && now - player.voiceAt < VOICE_TOKEN_MS)) return;
    player.voiceAt = now;
    const { member, peer } = player;
    const key = (member.voiceKey ??= voice.newKey());
    voice.token(voiceIdentity(member.slot, key), member.muted).then(
      (token) => {
        // Gone, or removed, while it was being made.
        if (this.players.get(peer) !== player && this.host !== player) return;
        const message = { type: "voice", url: voice.url, token } as const;
        this.transport.sendReliable(encodeMessage(message), peer);
      },
      // The game goes on without.
      () => console.error("voice: no token"),
    );
  }

  private sendReward(): void {
    const message = encodeMessage({ type: "reward", text: this.reward });
    for (const peer of this.admins) this.transport.sendReliable(message, peer);
  }

  private changeClass(member: Member, heroClass: HeroClassValue): void {
    if (!chooseClass(this.world, member.slot, heroClass)) return;
    member.heroClass = heroClass;
    this.onChange?.();
    this.retell();
  }

  /** Only on the surface: further down people know each other by name and colour. */
  private changeProfile(member: Member, { name, color }: ProfileMessage): void {
    if (this.world.room.level !== 0) return;
    const { name: oldName, color: oldColor } = member;
    if (name !== undefined) member.name = name;
    if (color !== undefined && this.freeColor(color, member) === color) member.color = color;
    if (member.name !== oldName || member.color !== oldColor) this.sendRoster();
    if (member.color !== oldColor) this.onChange?.();
  }

  /** The wished colour, or the next one that nobody else in the session has. */
  private freeColor(wish: number, member?: Member): number {
    const taken = new Set(
      [...this.players.values(), ...this.away.values()]
        .filter((p) => p.member !== member)
        .map((p) => p.member.color),
    );
    for (let i = 0; i < PLAYER_COLORS.length; i++) {
      const color = (wish + i) % PLAYER_COLORS.length;
      if (!taken.has(color)) return color;
    }
    return wish;
  }

  private command(command: AdminCommand, slot?: number): void {
    const { phase } = this;
    if (phase === "ended") {
      if (command === "restart") this.reopen();
      return;
    }
    if (command === "lock") this.locked = true;
    else if (command === "unlock") this.locked = false;
    else if (command === "share") this.decisions.share();
    else if (command === "unshare") this.decisions.unshare(this.sharedTokens());
    // Until the booked start this only tells the page again how things stand.
    else if (command === "start" && phase === "lobby") {
      this.checkStart();
      if (!this.begins) this.startRun();
    } else if (command === "restart" && phase !== "lobby") this.startRun();
    else if (command === "retry" && phase !== "lobby" && this.checkpoint) {
      this.retryRun(this.checkpoint);
    } else if (
      command === "pause" &&
      (phase === "running" || (phase === "over" && this.voteTicks !== undefined))
    ) {
      this.phase = "paused";
      // A dodge is over once the game stops; the clients drop theirs too.
      for (const hero of this.world.heroes) if (hero) Object.assign(hero, noDodge());
    } else if (command === "resume" && phase === "paused") {
      // The vote below the King is after the end of the run.
      this.phase = this.world.result === RunResult.None ? "running" : "over";
      // What ends at a tick ends later now: told first, so that nothing seems to be over.
      this.sendFloor();
      this.sendOffer();
    } else if (command === "end") {
      this.tally?.ended(true);
      this.end();
    } else if (command === "remove" && slot !== undefined) this.remove(slot);
    else if ((command === "mute" || command === "unmute") && slot !== undefined) {
      const member = this.memberAt(slot);
      if (!member) return;
      member.muted = command === "mute";
      if (slot === HOST_SLOT) this.decisions.muteHost(member.muted);
      else this.decisions.mute(member.token, member.muted);
      if (member.voiceKey) this.voice?.setMuted(member.voiceKey, member.muted);
      this.sendRoster();
      return;
    } else if ((command === "bot" || command === "unbot") && slot !== undefined) {
      const member = slot === HOST_SLOT ? undefined : this.memberAt(slot);
      if (member) this.setBot(member, command === "bot");
      return;
    } else if (command === "bring" && slot !== undefined) {
      this.bring(slot);
      return;
    } else if (command === "intervene") {
      this.intervention();
      return;
    } else if (command === "skip") {
      if (!skipIntro(this.world)) return;
      // Seen at once, in a pause too.
      for (const player of this.here) player.toldFloor = "";
      this.sendProgress();
      return;
    } else return;
    this.onChange?.();
    this.sendState();
    this.sendProgress();
    this.sendLead();
  }

  /** Hands the hero to a bot, or back to its player at once. The hero stays as it is. */
  private setBot(member: Member, on: boolean): void {
    if (member.bot === on) return;
    member.bot = on;
    const hero = this.world.heroes[member.slot];
    // What the one pressed last does not swallow the first press of the other.
    if (hero) hero.prevButtons = hero.strikesHeld = 0;
    for (const player of this.players.values()) {
      if (player.member !== member) continue;
      this.forgetInput(player);
      player.deeper = undefined;
    }
    if (on) this.hush(member);
    this.onChange?.();
    this.sendRoster();
    // Who hears a call for help may have changed.
    this.retell();
  }

  private bring(slot: number): void {
    const member = this.memberAt(slot);
    if (!member || slot === HOST_SLOT) return;
    const ok = bringToParty(this.world, slot);
    // Whoever is with the others is waited for like them.
    if (ok) member.settlingTicks = 0;
    this.tell(this.admins, encodeMessage({ type: "brought", slot, ok }));
  }

  /** Only in a run: the start would bring a new world, with the boss as strong as ever. */
  private intervention(): void {
    if (this.phase !== "running" && this.phase !== "paused") return;
    const done = intervene(this.world);
    if (!done) return;
    const { type: boss, left } = done;
    const message = encodeMessage({ type: "intervention", boss, left });
    this.tell([...this.here.map((p) => p.peer), ...this.admins], message);
    this.sendProgress();
  }

  private tell(peers: Iterable<number>, message: string): void {
    for (const peer of peers) this.transport.sendReliable(message, peer);
  }

  /** To one that has just connected, or to all when something but the time has changed. */
  private sendProgress(only?: number): void {
    if (only === undefined && this.admins.size === 0) return;
    const { world } = this;
    const limit = PLANS[this.plan].seconds;
    const to = interventionTarget(world);
    const state = {
      floor: world.deepest,
      bosses: world.bossesBeaten,
      result: world.result,
      limit,
      since: this.runSince,
      target: to?.type ?? 0,
      left: to?.left ?? 0,
      retry: this.checkpoint?.run.floor ?? 0,
      intro: world.introTicks > 0 ? (loneBoss(world.room.arena) ?? 0) : 0,
    };
    // The start is news too: from then on the page counts the time.
    const key = JSON.stringify([state, this.endsAt !== undefined]);
    if (only === undefined && key === this.toldProgress) return;
    if (only === undefined) this.toldProgress = key;
    // From the start on at least a second: 0 says that the run has not been started.
    const least = this.endsAt === undefined ? 0 : 1;
    const used = Math.max(Math.floor(this.secondsUsed()), least);
    const message = encodeMessage({ type: "progress", ...state, used });
    this.tell(only === undefined ? this.admins : [only], message);
  }

  /** To the team lead and nobody else: how the party does, to each where that has changed. */
  private sendLead(): void {
    if (this.admins.size === 0) return;
    const ended = this.phase === "ended" ? this.farewell?.lead : undefined;
    const state = ended ?? this.leadState();
    for (const peer of this.admins) {
      const message = encodeMessage({
        type: "lead",
        ...state,
        delay: roundDelay(this.delayOf(peer)),
      });
      if (this.toldLead.get(peer) === message) continue;
      this.toldLead.set(peer, message);
      this.transport.sendReliable(message, peer);
    }
  }

  private leadState(): LeadState {
    const peers = new Map([...this.players.values()].map(({ slot, peer }) => [slot, peer]));
    const state = leadState(this.world, (slot) => {
      const peer = peers.get(slot);
      return peer === undefined ? undefined : this.delayOf(peer);
    });
    if (this.voteTicks === undefined) return state;
    const { length: voters } = this.voters;
    const yes = this.voters.filter(({ deeper }) => deeper).length;
    const seconds = Math.ceil(this.voteTicks / TICK_RATE);
    return { ...state, vote: { yes, needed: neededOf(voters), voters, seconds } };
  }

  /** A new run is a new floor. */
  private freshWorld(run: number): World {
    const { tick, seed, room, difficulty } = this.world;
    // A hand-built room, of tests, has no runs to count.
    const next = (room.seed === undefined ? seed + 1 : run + this.firstLevel) >>> 0;
    const first = room.seed === undefined ? room : generateFloor(next, this.firstLevel);
    // The tick goes on: clients discard snapshots older than the newest they have.
    return Object.assign(createWorld(next, first, difficulty), { tick });
  }

  /**
   * The lead takes the end back, while there is time: an empty lobby, which everybody joins anew.
   * The time that has passed stays used.
   */
  private reopen(): void {
    const end = this.endsAt ?? this.deadline;
    if (end !== undefined && end <= this.now()) return;
    this.world = this.freshWorld((this.lastRun + RUN_STEP) >>> 0);
    this.voteTicks = undefined;
    this.phase = "lobby";
    this.tally?.ended(false);
    // Nobody is known any more, so a lock would keep everybody out.
    this.locked = false;
    this.onChange?.();
    this.sendState();
    this.sendTimeLeft();
    this.sendProgress();
    this.sendLead();
  }

  private runWorld(run: number): World {
    const { spawnPacks, intros, puzzle, quests } = this;
    return Object.assign(this.freshWorld(run), { spawnPacks, intros, puzzle, quests });
  }

  /** A fresh world with the same players in the same colours. */
  private startRun(): void {
    // Counted here, not in `freshWorld`: a lobby that is opened again plays nothing.
    this.lastRun = (this.lastRun + RUN_STEP) >>> 0;
    this.farewell = this.lastWords();
    this.world = this.runWorld(this.lastRun);
    this.voteTicks = undefined;
    this.floorStart = undefined;
    this.resumed = undefined;
    for (const { member } of [...this.players.values(), ...this.away.values()]) {
      member.settlingTicks = 0;
      addHero(this.world, member.slot, member.heroClass);
      catchUp(this.world, this.world.heroes[member.slot]!);
    }
    for (const member of this.gone.values()) member.left = undefined;
    if (this.host) addGhost(this.world);
    this.forgetHall();
    this.phase = "running";
    this.tally?.runBegan();
    if (this.endsAt === undefined) {
      const full = this.now() + PLANS[this.plan].seconds * 1000;
      this.endsAt = Math.min(full, this.deadline ?? full);
      this.sendTimeLeft();
    }
    this.runSince = Math.floor(this.secondsUsed());
  }

  /**
   * After a boss has fallen, unless it was the last one: below that the party goes only if it wants to.
   * And when it goes down to a hall, or to any floor below the last boss.
   */
  private saveCheckpoint(): void {
    if (this.world.result === RunResult.Won) {
      this.checkpoint = this.floorStart = undefined;
      return;
    }
    this.checkpoint = this.floorStart = this.pointAt(1);
  }

  /** The run as it is now, to go on from on the next floor that way. */
  private pointAt(travel: World["travel"]): Checkpoint {
    const run = saveRun(this.world, travel);
    const heroes = new Map<string, KeptHero>();
    for (const { token, left } of this.gone.values()) {
      if (left) heroes.set(digest(token), keepHero(left));
    }
    for (const { member } of [...this.players.values(), ...this.away.values()]) {
      const hero = run.heroes[member.slot];
      if (hero) heroes.set(digest(member.token), hero);
    }
    return { run, heroes, taken: this.secondsUsed() - this.runSince };
  }

  /**
   * What has to be known to go on after a restart of the server, without names; undefined before the
   * first start of a run.
   */
  get saved(): SavedSession | undefined {
    if (this.endsAt === undefined) return undefined;
    const { phase, world, locked, decorations, website, quests, runSince: since } = this;
    const row = ({ token, slot, heroClass, color, bot }: Member, here: boolean): SavedMember => {
      return { id: digest(token), slot, heroClass, color, bot, here };
    };
    const over = phase === "ended" || world.result === RunResult.Won;
    return {
      ...{ since, decorations, website, quests, questsNow: world.quests, run: this.lastRun },
      // Nobody of an ended session is known any more, so a lock would keep everybody out.
      locked: phase !== "ended" && locked,
      endsIn: this.endsAt - this.now(),
      // A party that has just fallen gets the floor once more: the end screen is not kept.
      phase: over ? "lobby" : phase === "over" ? "running" : phase,
      introsSeen: world.introsSeen,
      members: [
        ...[...this.players.values(), ...this.away.values()].map((p) => row(p.member, true)),
        ...[...this.gone.values()].map((member) => row(member, false)),
      ],
      floor: over ? undefined : this.floorStart,
      boss: this.checkpoint,
      tally: this.savedTally,
    };
  }

  /** Has the counts kept if there is news of them: most of it comes without any other change. */
  keepCounts(): void {
    const text = JSON.stringify(this.savedTally);
    if (text === this.keptCounts) return;
    this.keptCounts = text;
    this.onChange?.();
  }

  /**
   * Goes on after a restart of the server: the party at the start of the floor it was on, as members
   * who are away. Nothing moves before the first of them is back. Throws, and has changed nothing,
   * if it does not fit.
   */
  restore(saved: SavedSession): void {
    const { floor, boss, phase, since, members } = saved;
    const playing = phase !== "lobby";
    const party = members.map((kept) => {
      const token = DIGEST_MARK + kept.id;
      const own = floor?.heroes.get(kept.id);
      const heroClass = own?.heroClass ?? kept.heroClass;
      const member: Member = {
        ...this.member(kept.slot, "", heroClass, kept.color),
        ...{ token, bot: kept.bot, muted: this.decisions.isMuted(token), settlingTicks: 0 },
      };
      const here = playing && kept.here;
      if (here) member.awaited = true;
      else if (own) member.left = keepHero(own);
      return { member, here, own };
    });
    const here = party.filter((p) => p.here);
    let world = this.world;
    // A file of an earlier program names no run: on the surface it then gets the next one.
    const run = saved.run ?? (this.lastRun + RUN_STEP) >>> 0;
    if (playing && floor) {
      world = resumeRun(
        floor.run,
        { ...this.world, introsSeen: saved.introsSeen },
        here.map(({ member: { slot, heroClass }, own }) => ({ slot, heroClass, kept: own })),
      );
    } else if (playing) {
      world = Object.assign(this.runWorld(run), { quests: saved.questsNow });
      for (const { member } of here) addHero(world, member.slot, member.heroClass);
    }
    // Two in the same place, or a number that is none.
    if (playing && heroCount(world) !== here.length) throw new Error("no place for all");

    this.world = world;
    const { locked, decorations, website = true, quests } = saved;
    Object.assign(this, { phase, locked, decorations, website, quests });
    this.checkpoint = boss;
    this.floorStart = floor;
    const { seed, level } = world.room;
    if (saved.run !== undefined) this.lastRun = saved.run;
    else if (playing && seed !== undefined)
      this.lastRun = (seed - (level ?? this.firstLevel)) >>> 0;
    this.endsAt = Math.min(this.now() + saved.endsIn, this.deadline ?? Infinity);
    // As if the time on the floor had not been played; the session's clock went on.
    this.runSince = floor ? Math.max(Math.floor(this.secondsUsed() - floor.taken), 0) : since;
    this.held = playing;
    this.resumed = playing ? (floor?.run.floor ?? 0) : undefined;
    for (const { member, here } of party) {
      if (here) this.away.set(member.token, { member, ticksLeft: AUTOPILOT_TICKS });
      else this.gone.set(member.token, member);
    }
  }

  /** Somebody from before a restart of the server is back: known by the token itself from now on. */
  private recognise(token: string): boolean {
    const known = DIGEST_MARK + digest(token);
    const waiting = this.away.get(known);
    const member = waiting?.member ?? this.gone.get(known);
    if (!member) return false;
    member.token = token;
    member.awaited = false;
    if (waiting) this.away.set(token, waiting);
    else this.gone.set(token, member);
    this.away.delete(known);
    this.gone.delete(known);
    return true;
  }

  private sendResumed(peer: number): void {
    if (this.resumed === undefined) return;
    this.transport.sendReliable(encodeMessage({ type: "resumed", floor: this.resumed }), peer);
  }

  /** The same players on the floor below the last boss beaten, with what they had at the checkpoint. */
  private retryRun(checkpoint: Checkpoint): void {
    const { run, heroes, taken } = checkpoint;
    this.farewell = this.lastWords();
    this.floorStart = checkpoint;
    this.resumed = undefined;
    const members = [...this.players.values(), ...this.away.values()].map(({ member }) => member);
    for (const member of members) {
      member.settlingTicks = 0;
      member.heroClass = heroes.get(digest(member.token))?.heroClass ?? member.heroClass;
    }
    this.world = resumeRun(
      run,
      this.world,
      members.map(({ slot, heroClass, token }) => ({
        slot,
        heroClass,
        kept: heroes.get(digest(token)),
      })),
    );
    if (this.host) addGhost(this.world);
    for (const member of this.gone.values()) {
      const kept = heroes.get(digest(member.token));
      member.left = kept && keepHero(kept);
      member.leftFloor = undefined;
      if (kept) member.heroClass = kept.heroClass;
    }
    this.forgetHall();
    this.awaitLoading();
    this.phase = "running";
    // As if the time since the checkpoint had not been played; the session's clock goes on.
    this.runSince = Math.max(Math.floor(this.secondsUsed() - taken), 0);
    // Who heals may have changed.
    this.retell();
  }

  /** The puzzle of the next run may begin with the very state that was told last. */
  private forgetHall(): void {
    for (const player of this.here) player.toldHall = "";
  }

  /** Everybody has to say anew that the floor is loaded: they come from another one. */
  private awaitLoading(): void {
    for (const player of this.players.values()) player.loaded = false;
  }

  private secondsUsed(): number {
    const limit = PLANS[this.plan].seconds;
    if (this.endsAt === undefined) return 0;
    return Math.min(Math.max(limit - (this.endsAt - this.now()) / 1000, 0), limit);
  }

  private sendTimeLeft(only?: number): void {
    const end = this.endsAt ?? this.deadline;
    if (end === undefined) return;
    const seconds = Math.max(Math.ceil((end - this.now()) / 1000), 0);
    const message = encodeMessage({ type: "timeLeft", seconds });
    const peers = only === undefined ? [...this.here.map((p) => p.peer), ...this.admins] : [only];
    for (const peer of peers) this.transport.sendReliable(message, peer);
  }

  /** The booked start has come: whoever is there is told that the run can start. */
  private checkStart(): void {
    if (!this.begins || this.now() < this.begins.at) return;
    this.begins = undefined;
    this.sendState();
  }

  /** Warns before the session's time is up, and ends it then. */
  checkTime(): void {
    this.checkStart();
    const end = this.endsAt ?? this.deadline;
    if (end === undefined || this.phase === "ended") return;
    const left = end - this.now();
    if (left <= 0) {
      this.end();
      this.sendState();
    } else if (!this.warned && left <= WARNING_SECONDS * 1000) {
      this.warned = true;
      this.sendTimeLeft();
    }
  }

  private get full(): boolean {
    const present = this.world.heroes.filter((hero) => hero !== undefined).length;
    return present >= PLANS[this.plan].players;
  }

  /**
   * Whether somebody can come in. In a full session whoever is there goes before a hero that only a
   * bot plays: the first of the disconnected ones leaves, as after the 30 seconds without a bot.
   */
  private makeRoom(): boolean {
    if (!this.full) return true;
    const kept = [...this.away.values()].find(({ member }) => member.bot);
    if (kept) this.leave(kept.member);
    return !this.full;
  }

  private end(): void {
    this.farewell = this.lastWords();
    this.voteTicks = undefined;
    this.phase = "ended";
    for (const peer of [...this.players.keys()]) {
      this.players.delete(peer);
      this.dismiss(peer);
    }
    if (this.host) {
      const { peer } = this.host;
      this.host = undefined;
      this.dismiss(peer);
    }
    this.hostBefore = undefined;
    this.away.clear();
    this.gone.clear();
    this.decisions.forgetInside();
    // Nobody is known any more who could be given back what they had.
    this.checkpoint = this.floorStart = undefined;
    this.held = false;
    this.resumed = undefined;
    void this.voice?.close();
    this.world = createWorld(this.world.seed, this.world.room, this.world.difficulty);
    this.onChange?.();
    this.onEnded?.();
    this.sendRoster();
    this.sendLead();
  }

  /** Says that the session has ended, after how its last run went. */
  private dismiss(peer: number): void {
    const { farewell } = this;
    // Not kept with the rest: the lead may have switched something since the run was won.
    const messages = farewell ? [this.stateMessage(farewell.phase), ...farewell.messages] : [];
    for (const message of messages) this.transport.sendReliable(message, peer);
    this.refuse(peer, "ended");
  }

  /** The end screen: of a run that was won, else of the last one that left the surface. */
  private lastWords(): Farewell | undefined {
    const { phase, world, won, farewell } = this;
    if (won) return won;
    const played = phase === "over" || (phase !== "lobby" && world.deepest > 0);
    return played ? this.goodbye() : farewell;
  }

  /** Whether the players are asked about the Old Foundry: the King has just fallen. */
  private get mayGoDeeper(): boolean {
    const { endsAt, world } = this;
    if (world.room.level !== FINAL_FLOOR || endsAt === undefined) return false;
    return endsAt - this.now() >= OFFER_SECONDS * 1000;
  }

  /** Who has a vote: the players at the controls. */
  private get voters(): Player[] {
    return [...this.players.values()].filter(({ member }) => !member.bot);
  }

  /** One tick of the vote; whoever comes, leaves or is played by a bot counts from here on. */
  private stepVote(): void {
    if (this.voteTicks === undefined) return;
    this.voteTicks--;
    const deeper = decided(
      this.voters.map((player) => player.deeper),
      this.voteTicks <= 0,
    );
    if (deeper === undefined) return;
    this.voteTicks = undefined;
    if (deeper && goDeeper(this.world)) {
      // From here the lead can restart, as the party stood when the King fell.
      this.saveCheckpoint();
      this.phase = "running";
      this.onChange?.();
      this.sendState();
      this.sendProgress();
    }
    this.sendOffer();
    this.sendLead();
  }

  /** To each with what they have said themselves; who has said no is told to nobody else. */
  private sendOffer(): void {
    const { voteTicks, voters } = this;
    const none = { until: 0, yes: [], needed: 0, voters: 0 };
    const state =
      voteTicks === undefined
        ? none
        : {
            until: this.world.tick + voteTicks,
            yes: voters.filter(({ deeper }) => deeper).map(({ slot }) => slot),
            needed: neededOf(voters.length),
            voters: voters.length,
          };
    for (const player of this.here) {
      const { toldOffer: told, deeper } = player;
      // In a pause only the end of it moves; newcomers need telling all the same.
      if (this.phase === "paused" && told !== "") continue;
      if (voteTicks === undefined && told === "") continue;
      const own = voteTicks === undefined || deeper === undefined ? -1 : deeper ? 1 : 0;
      const message = encodeMessage({ type: "offer", ...state, own });
      if (message === told) continue;
      player.toldOffer = voteTicks === undefined ? "" : message;
      this.transport.sendReliable(message, player.peer);
    }
  }

  private goodbye(): Farewell {
    // The roster is empty by the time the lead reads it.
    const names = this.people()
      .filter(({ slot }) => slot !== HOST_SLOT)
      .map(({ slot, name, color }): [number, string, number] => [slot, name, color]);
    return {
      // After the King it is a win, also in the middle of what comes after him.
      phase: this.phase === "over" || kingBeaten(this.world) ? "over" : "ended",
      // For somebody who may know nothing of the session: who they were, too.
      messages: [this.rosterMessage(), this.summaryMessage()],
      lead: { ...this.leadState(), names },
    };
  }

  private get pictures(): Pictures {
    return this.photographer?.state ?? "none";
  }

  /** Asks a player for a picture if there is a scene worth one. */
  private lookForScene(): void {
    const { photographer, players } = this;
    if (!photographer || this.phase !== "running") return;
    const asked = photographer.look(
      this.world,
      [...players.values()].map(({ slot }) => slot),
    );
    const player = asked && [...players.values()].find(({ slot }) => slot === asked.slot);
    if (!player) return;
    const message = encodeMessage({ type: "picture", ticket: asked.ticket });
    this.transport.sendReliable(message, player.peer);
  }

  /** Whoever has this number now, connected or away. */
  private memberAt(slot: number): Member | undefined {
    return [...this.here, ...this.away.values()].find((p) => p.member.slot === slot)?.member;
  }

  private remove(slot: number): void {
    const player = this.here.find((p) => p.slot === slot);
    const member = this.memberAt(slot);
    if (!member) return;
    this.decisions.remove(member.token);
    if (member.voiceKey) this.voice?.kick(member.voiceKey);
    if (slot === HOST_SLOT) {
      this.host = undefined;
      // The link would bring them straight back.
      this.decisions.removeHost();
      removeGhost(this.world);
    } else removeHero(this.world, slot);
    this.away.delete(member.token);
    this.onChange?.();
    if (player) {
      this.players.delete(player.peer);
      this.refuse(player.peer, "removed");
    }
    this.hush(member);
    this.sendRoster();
    this.retell();
  }

  private summaryMessage(): string {
    const { world, reward } = this;
    const summary = summarise(world);
    // Stopped further down, nobody has fallen there: what is told is the win before it.
    const stopped = summary.won && world.result === RunResult.None;
    return encodeMessage({
      type: "summary",
      ...summary,
      ...(stopped ? { floor: FINAL_FLOOR } : {}),
      ...(summary.won ? { reward: reward || DEFAULT_REWARD } : {}),
    });
  }

  private sendSummary(only?: number): void {
    const message = this.summaryMessage();
    for (const peer of only === undefined ? this.here.map((p) => p.peer) : [only]) {
      this.transport.sendReliable(message, peer);
    }
  }

  private stateMessage(phase: Phase): string {
    const { locked, shared, decorations, quests, pictures, website } = this;
    const settings = { locked, shared, decorations, quests, pictures, website };
    const begins = this.begins ? { begins: this.begins.time } : {};
    return encodeMessage({ type: "state", phase, ...settings, ...begins });
  }

  /** To everybody, or to one that has just connected. */
  sendState(only?: number): void {
    const message = this.stateMessage(this.phase);
    const peers = only === undefined ? [...this.here.map((p) => p.peer), ...this.admins] : [only];
    for (const peer of peers) this.transport.sendReliable(message, peer);
  }

  private join(peer: number, { token, ...wish }: JoinMessage): void {
    // What stands in a file in place of a token lets nobody in.
    const real = token !== undefined && !token.startsWith(DIGEST_MARK);
    const message: JoinMessage = real ? { ...wish, token } : wish;
    if (message.version !== PROTOCOL_VERSION) {
      this.refuse(peer, "outdated");
      return;
    }
    this.checkTime();
    if (this.phase === "ended") {
      this.dismiss(peer);
      return;
    }
    if (message.token !== undefined && this.decisions.isRemoved(message.token)) {
      this.refuse(peer, "removed");
      return;
    }
    if (message.host !== undefined) {
      this.joinHost(peer, message);
      return;
    }
    const seat = this.seatOf(message.token);
    if (message.back && seat?.page !== undefined && seat.page !== message.page) {
      this.refuse(peer, "moved");
      return;
    }
    const awaited = message.token !== undefined && this.recognise(message.token);
    const member = message.token === undefined ? undefined : this.reclaim(message, !!seat);
    if (!member && !seat && !this.shared && !this.mayReturn(message.token)) {
      this.refuse(peer, "personal");
      return;
    }
    if (!member && this.locked) {
      this.refuse(peer, "locked");
      return;
    }
    const joined = member ?? this.newMember(message, seat);
    if (!joined) {
      this.refuse(peer, "full");
      return;
    }
    if (seat) {
      seat.page = message.page;
      this.seats.set(joined.token, seat);
    }
    if (message.name) joined.name = message.name;
    if (member && message.heroClass !== undefined) this.changeClass(member, message.heroClass);
    this.hush(joined);
    // After a restart in the lobby nobody is known, and they are let in with a token of their own.
    const same = token !== undefined && token !== joined.token && this.isFree(token);
    this.tally?.stays.came(digest(joined.token), same ? digest(token) : undefined);
    const player = this.connected(peer, joined);
    this.players.set(peer, player);
    if (member) this.tally?.cameBack();
    else this.tally?.joined(this.browserOf(peer));
    this.tally?.here(this.players.size);
    this.held = false;
    this.onChange?.();
    this.greet(player);
    if (awaited) this.sendResumed(peer);
  }

  /** What is known of the seat if the token is of a personal link, else undefined. */
  private seatOf(token: string | undefined): Seat | undefined {
    if (token === undefined || !isSeatToken(this.adminKey, this.code, token)) return undefined;
    return this.seats.get(token) ?? {};
  }

  /** Who has come by the shared link and could come back. */
  private sharedTokens(): string[] {
    const members = [...this.players.values(), ...this.away.values()].map(({ member }) => member);
    return [...members, ...this.gone.values()]
      .map(({ token }) => token)
      .filter((token) => !isSeatToken(this.adminKey, this.code, token));
  }

  /**
   * Whether no player has this token: after a restart of the server, or once the end was taken back.
   * While somebody plays with it, it is shown by another tab of their browser, which is a player of
   * its own.
   */
  private isFree(token: string): boolean {
    if (this.away.has(token)) return false;
    return ![...this.players.values()].some(({ member }) => member.token === token);
  }

  /** Came by the shared link before it was switched off, and has not been back since a restart. */
  private mayReturn(token: string | undefined): boolean {
    return token !== undefined && this.decisions.wasInside(token) && this.isFree(token);
  }

  /** Only with the key of the host's link, one at a time, and also into a locked session. */
  private joinHost(peer: number, { host, token, takeover, name }: JoinMessage): void {
    if (this.hostKey === undefined || host !== this.hostKey || this.decisions.hostRemoved) {
      this.refuse(peer, "noHost");
      return;
    }
    const there = this.host;
    if (there) {
      if (there.member.token !== token || !takeover) {
        this.refuse(peer, "hosted");
        return;
      }
      this.leaveHost();
      this.transport.disconnectPeer(there.peer);
    }
    const { world, hostBefore: before } = this;
    const member = before?.member ?? this.member(HOST_SLOT, name, HeroClass.Warrior, 0);
    member.muted = this.decisions.hostMuted;
    if (name) member.name = name;
    addGhost(world);
    if (before && before.seed === world.room.seed) {
      Object.assign(world.ghost!, { x: before.x, y: before.y });
    }
    this.tally?.stays.came(digest(member.token), token === undefined ? undefined : digest(token));
    this.host = this.connected(peer, member);
    this.greet(this.host);
    this.sendResumed(peer);
  }

  /** Whenever they like: nobody waits for them, and nothing stops. */
  private leaveHost(): void {
    const { host, world } = this;
    if (!host) return;
    const { x = 0, y = 0 } = world.ghost ?? {};
    this.hostBefore = { member: host.member, seed: world.room.seed, x, y };
    this.host = undefined;
    removeGhost(world);
    this.hush(host.member);
    if (host.member.voiceKey) this.voice?.kick(host.member.voiceKey);
  }

  private connected(peer: number, member: Member): Player {
    return {
      peer,
      slot: member.slot,
      member,
      queue: [],
      current: undefined,
      lastReceivedSeq: undefined,
      ticksWithoutInput: 0,
      appliedSeq: undefined,
      toldIdle: 0,
      toldSelf: "",
      toldFloor: "",
      toldParty: "",
      toldHall: "",
      toldOffer: "",
      toldExplored: { of: undefined, count: 0 },
      loaded: false,
    };
  }

  private greet(player: Player): void {
    const { peer, slot } = player;
    const { token } = player.member;
    this.transport.sendReliable(
      encodeMessage({ type: "welcome", code: this.code, slot, token }),
      peer,
    );
    this.sendState(peer);
    this.sendTimeLeft(peer);
    this.sendRoster();
    this.retell();
    // The vote is on the end screen, also in a pause.
    if (this.phase === "over" || this.voteTicks !== undefined) this.sendSummary(peer);
    this.offerVoice(player);
  }

  private refuse(peer: number, type: Refusal): void {
    this.transport.sendReliable(encodeMessage({ type }), peer);
    this.transport.disconnectPeer(peer);
  }

  private newMember(
    { token, name, heroClass, color }: JoinMessage,
    seat: Seat | undefined,
  ): Member | undefined {
    const slot = this.makeRoom() ? addHero(this.world) : -1;
    if (slot === -1) return undefined;
    // Drop in beside the party, not in the middle of the floor.
    const friend = this.players.values().next().value;
    if (friend) {
      const at = this.world.heroes[friend.slot]!;
      const own = this.world.heroes[slot]!;
      own.x = at.x;
      own.y = at.y;
    }
    const others = this.world.heroes.filter((h): h is Hero => !!h && h.slot !== slot);
    const given =
      heroClass ??
      neededClass(
        others.map((h) => h.heroClass),
        this.world.seed,
      );
    setClass(this.world.heroes[slot]!, given);
    catchUp(this.world, this.world.heroes[slot]!);
    this.fallIfOver(slot);
    const member = this.member(slot, name, given, this.freeColor(color ?? slot));
    if (token === undefined) return member;
    const muted = this.decisions.isMuted(token);
    // What is decided about a token holds for whoever shows it, so they go on with it.
    const decided = (muted || this.decisions.wasInside(token)) && this.isFree(token);
    // A personal link is its own token: whoever opens it is this member.
    return seat || decided ? { ...member, token, muted } : member;
  }

  private member(slot: number, name: string, heroClass: HeroClassValue, color: number): Member {
    return {
      token: this.makeToken(),
      name,
      slot,
      heroClass,
      color,
      muted: false,
      bot: false,
      chat: { left: CHAT_BURST, at: this.now() },
      calling: new Set(),
      called: {},
      settlingTicks: slot === HOST_SLOT ? 0 : this.settling(),
      left: undefined,
    };
  }

  /** Who is settling in, to tell when that changes. */
  private settlers(): string {
    const slots = [...this.players.values()].filter(({ member }) => member.settlingTicks > 0);
    return slots.map(({ slot }) => slot).join();
  }

  /** For somebody who joins now: nobody has to find their way about on the surface. */
  private settling(): number {
    const below = (this.world.room.level ?? 0) > 0;
    return this.phase !== "lobby" && below ? SETTLING_TICKS : 0;
  }

  /** Whoever arrives in a run that is over lies down with the others until the restart. */
  private fallIfOver(slot: number): void {
    if (this.world.result !== RunResult.Wiped) return;
    Object.assign(this.world.heroes[slot]!, { health: 0, secondWindUsed: true });
  }

  /** The member a token stands for, with a hero in the world again. */
  private reclaim({ token, takeover }: JoinMessage, personal: boolean): Member | undefined {
    // Reconnecting before the old socket was noticed to be dead.
    const live = [...this.players.values()].find((p) => p.member.token === token);
    if (live) {
      // Another tab of the same browser is a player of its own, but not with a personal link.
      if (!takeover && !personal) return undefined;
      this.players.delete(live.peer);
      // Should somebody still be looking at it.
      this.refuse(live.peer, "moved");
      return live.member;
    }
    const waiting = this.away.get(token!);
    if (waiting) {
      this.away.delete(token!);
      return waiting.member;
    }
    const member = this.gone.get(token!);
    if (!member || !this.makeRoom()) return undefined;
    // The old number if still free, otherwise the next one.
    let slot = addHero(this.world, member.slot, member.heroClass);
    if (slot === -1) slot = addHero(this.world, undefined, member.heroClass);
    if (slot === -1) return undefined;
    this.gone.delete(token!);
    member.slot = slot;
    member.color = this.freeColor(member.color, member);
    const hero = this.world.heroes[slot]!;
    if (member.left) {
      // On another floor the others have been whole again since, and stand somewhere else.
      if (member.leftFloor === this.world.room.seed) Object.assign(hero, member.left, { slot });
      else {
        Object.assign(hero, keepHero(member.left));
        hero.speed = heroSpeed(hero);
        hero.health = maxHealth(hero);
      }
    }
    catchUp(this.world, hero);
    this.fallIfOver(slot);
    member.settlingTicks = this.settling();
    return member;
  }

  private drop(peer: number): void {
    this.pending.delete(peer);
    this.admins.delete(peer);
    this.toldLead.delete(peer);
    if (this.host?.peer === peer) {
      this.leaveHost();
      this.sendRoster();
      return;
    }
    const player = this.players.get(peer);
    if (!player) return;
    this.players.delete(peer);
    this.hush(player.member);
    // Whoever is out of the game is out of the voice room.
    if (player.member.voiceKey) this.voice?.kick(player.member.voiceKey);
    this.away.set(player.member.token, { member: player.member, ticksLeft: AUTOPILOT_TICKS });
    this.sendRoster();
    this.retell();
  }

  private leave(member: Member): void {
    const hero = this.world.heroes[member.slot];
    if (hero) {
      removeHero(this.world, member.slot);
      // After it: a chest nobody else could have was opened for them on the way out.
      member.left = { ...hero };
      member.leftFloor = this.world.room.seed;
    }
    member.awaited = false;
    this.away.delete(member.token);
    this.gone.set(member.token, member);
    if (this.gone.size > MAX_REMEMBERED) this.gone.delete(this.gone.keys().next().value!);
    this.onChange?.();
    this.sendRoster();
  }

  private rosterMessage(): string {
    return encodeMessage({ type: "roster", players: this.people() });
  }

  private people(): RosterEntry[] {
    return [
      ...this.here.map((p) => ({ member: p.member, away: false })),
      ...[...this.away.values()].map((a) => ({ member: a.member, away: true })),
    ]
      .map(({ member, away }) => ({
        slot: member.slot,
        name: member.name || (member.slot === HOST_SLOT ? "Host" : `Player ${member.slot + 1}`),
        away,
        color: member.color,
        muted: member.muted,
        bot: member.bot,
        ...(member.settlingTicks > 0 ? { settling: true as const } : {}),
      }))
      .sort((a, b) => a.slot - b.slot);
  }

  private sendRoster(): void {
    this.toldSettling = this.settlers();
    const message = this.rosterMessage();
    for (const peer of [...this.here.map((p) => p.peer), ...this.admins]) {
      this.transport.sendReliable(message, peer);
    }
  }

  /** Stick towards the nearest connected player's hero; still when close or alone. */
  private autopilot(slot: number): HeroInput {
    const own = this.world.heroes[slot]!;
    // A fallen teammate nearby comes first; else the nearest one still standing.
    let best = { dx: 0, dy: 0, distance: Infinity, rank: Infinity, stop: FOLLOW_DISTANCE };
    for (const hero of this.world.heroes) {
      if (!hero || hero === own) continue;
      const dx = hero.x - own.x;
      const dy = hero.y - own.y;
      const distance = Math.hypot(dx, dy);
      const fallen = hero.health === 0;
      if (fallen && distance > HELP_DISTANCE) continue;
      const rank = fallen ? distance : distance + HELP_DISTANCE;
      // Close enough to a fallen one to stand in their ring.
      const stop = fallen ? REVIVE_RANGE / 2 : FOLLOW_DISTANCE;
      if (rank < best.rank) best = { dx, dy, distance, rank, stop };
    }
    // Round the walls, not into them; doors open for the hero on the way.
    const { room } = this.world;
    const to = { x: own.x + best.dx, y: own.y + best.dy };
    if (best.distance < Infinity && room.columns > 0 && !lineOfSight(room, own, to)) {
      const step = this.ways.next(room, own, to);
      if (step) {
        const length = Math.hypot(step.x - own.x, step.y - own.y) || 1;
        best.dx = ((step.x - own.x) / length) * best.distance;
        best.dy = ((step.y - own.y) / length) * best.distance;
      }
    }
    const follow = best.distance > best.stop && best.distance < Infinity;
    return counter(own, {
      stickX: follow ? best.dx / best.distance : 0,
      stickY: follow ? best.dy / best.distance : 0,
      buttons: 0,
    });
  }

  private botInput(slot: number): HeroInput {
    return standIn(this.world, this.world.heroes[slot]!, this.ways);
  }

  private receiveInput(peer: number, data: Uint8Array): void {
    const player = this.host?.peer === peer ? this.host : this.players.get(peer);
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
    for (const [peer, waiting] of this.pending) {
      if (--waiting.ticksLeft > 0) continue;
      this.pending.delete(peer);
      this.transport.disconnectPeer(peer);
    }
    this.ticksRun++;
    this.checkTime();
    if (this.phase === "paused") this.stand();
    else this.advance();
    if (this.phase === "running" && this.players.size > 0) this.tally?.tick(this.world);
    if (this.world.result !== RunResult.None && this.phase === "running") {
      this.phase = "over";
      if (this.world.result === RunResult.Won) {
        this.won = this.goodbye();
        // Once for a run: all four at once are counted by themselves.
        if (this.world.room.level !== CASTING_HALL) this.tally?.won();
        if (this.mayGoDeeper) {
          this.voteTicks = VOTE_TICKS;
          for (const player of this.players.values()) player.deeper = undefined;
        }
      } else this.tally?.fell(this.world.room.level ?? 0);
      this.onChange?.();
      this.sendState();
      this.sendSummary();
      this.sendLead();
    } else if (this.phase === "over") this.stepVote();
    if (this.world.tick % TICKS_PER_LEAD === 0) this.sendLead();
    if (this.world.tick % TICKS_PER_SNAPSHOT === 0) {
      this.sendProgress();
      this.sendFloor();
      this.sendParty();
      this.sendHall();
      this.sendOffer();
      this.sendExplored();
      this.sendSelf();
      this.sendIdle();
      this.sendNumbers();
      this.sendSnapshots();
    }
    // Right after a snapshot: what the player draws is what was looked at.
    if (this.world.tick % TICKS_PER_LOOK === 0) this.lookForScene();
  }

  private holiday(): Holiday | "" {
    const { seed = 0, level } = this.world.room;
    const known = this.surprises.get(seed) ?? holidayOn(this.today(), level ?? 1) ?? "";
    this.surprises.set(seed, known);
    return this.decorations ? known : "";
  }

  private floorMessage(): string | undefined {
    const { room, doorsOpen } = this.world;
    if (room.seed === undefined) return undefined;
    const { broken, traps, drops, gold, campTicks, introTicks, tick } = this.world;
    const { departTicks, loadTicks } = this.world;
    const set = (flags: boolean[]): number[] => flags.flatMap((flag, i) => (flag ? [i] : []));
    return encodeMessage({
      type: "floor",
      stairs: stairsHinted(this.world),
      questMarks: questsHinted(this.world),
      floorMap: hasFloorMap(this.world),
      secret: secretProgress(this.world),
      shrines: {
        count: this.world.shrineCount,
        used: this.world.shrineUsed[room.level ?? 0] ?? 0,
      },
      seed: room.seed,
      level: room.level ?? 1,
      open: set(doorsOpen),
      broken: set(broken),
      traps: traps.flatMap((t, i): [number, number][] => (t.phase ? [[i, t.phase]] : [])),
      drops: drops.map((d) => [
        Math.round(d.x),
        Math.round(d.y),
        d.kind,
        d.owner ?? -1,
        d.slot ?? -1,
        d.rarity ?? -1,
      ]),
      chests: this.world.chests.map((c) => [
        Math.round(c.x),
        Math.round(c.y),
        c.owner,
        c.opened ? 1 : 0,
      ]),
      gold,
      camp: campTicks > 0 ? tick + campTicks : 0,
      intro: introTicks > 0 ? tick + introTicks : 0,
      depart: departTicks > 0 ? tick + departTicks : 0,
      load: loadTicks > 0 ? tick + loadTicks : 0,
      shop: shopState(this.world),
      quest: questState(this.world),
      holiday: this.holiday(),
    });
  }

  /** Before the snapshots, so a client has the walls its hero is predicted against. */
  private sendFloor(): void {
    const message = this.floorMessage();
    if (message === undefined) return;
    for (const player of this.here) {
      // In a pause only the end of a camp moves; newcomers need telling all the same.
      if (this.phase === "paused" && player.toldFloor !== "") continue;
      if (message === player.toldFloor) continue;
      player.toldFloor = message;
      this.transport.sendReliable(message, player.peer);
    }
  }

  private sendParty(): void {
    const heroes = this.world.heroes.flatMap((h): PartyRow[] => {
      if (!h) return [];
      const aura = h.health > 0 && h.shrine !== 0;
      const ebb = aura ? ebbOf(h.shrineTicks) : 0;
      return [[h.slot, maxHealth(h), aura ? h.shrine : 0, ebb, aidOf(h)]];
    });
    const message = encodeMessage({ type: "party", heroes });
    for (const player of this.here) {
      if (message === player.toldParty) continue;
      player.toldParty = message;
      this.transport.sendReliable(message, player.peer);
    }
  }

  private sendHall(): void {
    const state = hallNews(this.world);
    if (!state) return;
    const message = encodeMessage({ type: "hall", ...state });
    for (const player of this.here) {
      // In a pause only the end of the window moves.
      if (message === player.toldHall || (this.phase === "paused" && player.toldHall)) continue;
      player.toldHall = message;
      this.transport.sendReliable(message, player.peer);
    }
  }

  /** After the floor they belong to: what the party has seen since the last time. */
  private sendExplored(): void {
    const { explored, room } = this.world;
    if (room.seed === undefined) return;
    // Mostly everybody lacks the same squares.
    const messages = new Map<number, string>();
    for (const player of this.here) {
      const { toldExplored: told } = player;
      const known = told.of === explored ? told.count : 0;
      // Nothing seen yet of a floor begun again is news too.
      if (known === explored.size && (told.of === explored || told.count === 0)) continue;
      let message = messages.get(known);
      if (message === undefined) {
        const runs = toRuns([...explored].slice(known));
        message = encodeMessage({ type: "explored", seed: room.seed, all: known === 0, runs });
        messages.set(known, message);
      }
      player.toldExplored = { of: explored, count: explored.size };
      this.transport.sendReliable(message, player.peer);
    }
  }

  private sendSelf(): void {
    const { tick, campTicks, introTicks, loadTicks } = this.world;
    // After the camp a hall may still wait for somebody's computer.
    const wait = campTicks + introTicks || loadTicks;
    for (const player of this.players.values()) {
      // While paused the ready ticks move with every tick; only newcomers need telling.
      if (this.phase === "paused" && player.toldSelf !== "") continue;
      const hero = this.world.heroes[player.slot]!;
      const at = (ticks: number): number => (ticks > 0 ? tick + ticks : 0);
      const state = {
        type: "self" as const,
        resource: hero.resource,
        ready: [
          ...hero.skillCooldown.map(at),
          at(hero.potionCooldown),
          at(hero.dodgeCooldown),
        ] as SelfState["ready"],
        potions: hero.potions,
        running: runningOf(hero).map(at) as SelfState["running"],
        stealthUntil: at(hero.stealthTicks),
        windUntil: at(windLeft(this.world, hero)),
        boons: hero.boons,
        offer: hero.offer,
        picked: hero.picked,
        gear: hero.gear,
        speed: paceOf(hero),
        shrine: hero.shrine,
        // It stands still in a camp and while a boss is introduced: counted from the end of that,
        // the same all through it.
        shrineUntil: hero.shrineTicks > 0 ? tick + wait + hero.shrineTicks : 0,
        ailmentUntil: hero.ailmentTicks > 0 ? tick + wait + hero.ailmentTicks : 0,
      };
      // Timers stand still then, so the ticks at which they end move all the time.
      const still = {
        ready: hero.skillCooldown,
        running: runningOf(hero),
        stealthUntil: hero.stealthTicks,
        windUntil: 0,
      };
      const key = JSON.stringify(wait > 0 ? { ...state, ...still } : state);
      if (key === player.toldSelf) continue;
      player.toldSelf = key;
      this.transport.sendReliable(encodeMessage(state), player.peer);
    }
  }

  /** A paused tick: nothing moves and no timer runs; inputs are acknowledged and dropped. */
  private stand(): void {
    for (const player of this.here) this.forgetInput(player);
    this.world.tick++;
  }

  /** Acknowledged, so that the client does not wait for it, and dropped. */
  private forgetInput(player: Player): void {
    player.queue = [];
    player.current = undefined;
    player.appliedSeq = player.lastReceivedSeq;
  }

  /** What this player does in this tick, if anything is known of it. */
  private inputOf(player: Player): InputPacket | undefined {
    const next = takeInput(player.queue);
    player.ticksWithoutInput = next ? 0 : player.ticksWithoutInput + 1;
    if (player.ticksWithoutInput >= STALE_INPUT_TICKS) player.current = undefined;
    else player.current = next ?? player.current;
    if (next) player.appliedSeq = next.seq;
    return player.current;
  }

  private advance(): void {
    // A camp stands still for the host's page too.
    if (this.held && (!this.host || this.world.campTicks > 0)) return this.stand();
    const hostInput = this.host && this.inputOf(this.host);
    // The host waits alone: only the ghost moves, and a run stands as it does with nobody there.
    if (this.host && (this.held || heroCount(this.world) === 0)) {
      moveGhost(this.world.ghost!, hostInput ?? { stickX: 0, stickY: 0 }, this.world.room);
      this.world.tick++;
      return;
    }
    const inputs = new Map<number, HeroInput>();
    if (hostInput) inputs.set(HOST_SLOT, hostInput);
    for (const waiting of this.away.values()) {
      const { member } = waiting;
      // With a bot the hero stays, as long as there is anybody to play with.
      const stays = member.bot && this.players.size > 0;
      if (stays && member.awaited && --waiting.ticksLeft <= 0) {
        // Not back after a restart: the camps wait for them no longer.
        member.awaited = false;
        waiting.ticksLeft = AUTOPILOT_TICKS;
      }
      if (!stays && --waiting.ticksLeft <= 0) this.leave(member);
      else if (member.bot) inputs.set(member.slot, this.botInput(member.slot));
      else inputs.set(member.slot, this.autopilot(member.slot));
    }
    for (const player of this.players.values()) {
      if (player.member.bot) {
        this.forgetInput(player);
        inputs.set(player.slot, this.botInput(player.slot));
        continue;
      }
      const input = this.inputOf(player);
      if (input) inputs.set(player.slot, input);
    }
    for (const hero of this.world.heroes) if (hero) hero.away = hero.bot = hero.expected = false;
    for (const { member } of this.away.values()) {
      const hero = this.world.heroes[member.slot];
      // Whoever was cut off by a restart is on the way back, and has a boon to pick.
      if (hero) Object.assign(hero, { away: true, expected: member.awaited ?? false });
    }
    this.settle();
    if (this.settlers() !== this.toldSettling) this.sendRoster();
    for (const { member } of [...this.players.values(), ...this.away.values()]) {
      const hero = this.world.heroes[member.slot];
      if (hero && member.bot) hero.away = hero.bot = true;
    }
    for (const { slot, member, loaded } of this.players.values()) {
      const hero = this.world.heroes[slot]!;
      hero.expected = member.bot;
      hero.loading = !loaded;
    }
    const { bossesBeaten, room, clearedTicks, travel } = this.world;
    if (clearedTicks === 1 && room.seed !== undefined) {
      // Nobody comes back from a hall: what was found after the boss fell is kept too. And from the
      // last one on there is no boss on the way, so every stairs down count.
      if (travel === 1 && (room.level ?? 0) >= LAST_FLOOR) this.saveCheckpoint();
      else this.floorStart = this.pointAt(travel);
    }
    this.world.felt ??= [];
    step(this.world, inputs);
    this.watchIdle();
    this.endCalls();
    this.widenCalls();
    const arrived = this.world.room.seed !== room.seed;
    if (arrived) {
      this.awaitLoading();
      this.resumed = undefined;
      // Of the floor they have left.
      takeFelt(this.world);
    }
    const beaten = this.world.bossesBeaten > bossesBeaten;
    if (beaten) this.saveCheckpoint();
    if (arrived || beaten) {
      this.tally?.reached(this.world);
      this.onChange?.();
    }
  }

  /** The players at their controls whose hero stands. */
  private standing(): Player[] {
    return [...this.players.values()].filter(
      ({ slot, member }) => !member.bot && this.world.heroes[slot]!.health > 0,
    );
  }

  /**
   * Nobody else can help the fallen while the last ones standing do nothing: after a warning a bot
   * plays for them. If bots cannot get anybody up either, the run ends.
   */
  private watchIdle(): void {
    const { campTicks, introTicks, clearedTicks, loadTicks, result, heroes } = this.world;
    const steered = [...this.players.values()].filter(({ member }) => !member.bot).length;
    const standing = this.standing();
    const still = campTicks + introTicks + clearedTicks + loadTicks > 0;
    const waiting = !still && result === RunResult.None && standing.length < steered;
    const acts = standing.some(
      ({ current }) => !!current && (current.buttons || current.stickX || current.stickY),
    );
    const group = standing.map(({ peer }) => peer).join();
    const goesOn = waiting && !acts && group !== "" && group === this.idleGroup;
    this.idleTicks = goesOn ? this.idleTicks + 1 : 0;
    this.idleGroup = group;
    if (!waiting || standing.length > 0) this.botsAloneTicks = 0;
    // Whoever is being helped up is let up.
    else if (!heroes.some((hero) => hero && hero.reviveTicks > 0)) this.botsAloneTicks++;
    if (this.idleTicks >= IDLE_TICKS) {
      this.idleTicks = 0;
      for (const { member } of standing) this.setBot(member, true);
    }
    if (this.botsAloneTicks < BOTS_ALONE_TICKS) return;
    this.botsAloneTicks = 0;
    for (const hero of heroes) {
      if (hero && hero.health > 0) Object.assign(hero, { health: 0, secondWindUsed: true });
    }
  }

  /** What each player's own blows and heals have done since the last time: to them and nobody else. */
  private sendNumbers(): void {
    const felt = takeFelt(this.world);
    if (felt.length === 0) return;
    for (const player of this.players.values()) {
      if (player.member.bot) continue;
      const rows = feltBy(felt, player.slot);
      if (rows.length === 0) continue;
      this.transport.sendReliable(encodeMessage({ type: "numbers", rows }), player.peer);
    }
  }

  /** Warns whoever a bot is about to play for, and says when that is off. */
  private sendIdle(): void {
    const warned = this.phase === "running" && this.idleTicks >= IDLE_WARNING_TICKS;
    const standing = warned ? this.standing() : [];
    for (const player of this.players.values()) {
      const until = standing.includes(player) ? this.world.tick + IDLE_TICKS - this.idleTicks : 0;
      if (until === player.toldIdle) continue;
      player.toldIdle = until;
      this.transport.sendReliable(encodeMessage({ type: "idle", until }), player.peer);
    }
  }

  /** Late joiners get their bearings: to the simulation they are away, to the others they play. */
  private settle(): void {
    const players = [...this.players.values()];
    // In a camp their choice is waited for. With only bots besides there is nobody to go ahead.
    const over =
      this.world.campTicks + this.world.loadTicks > 0 ||
      players.every(({ member }) => member.bot || member.settlingTicks > 0);
    for (const { member, current } of players) {
      if (member.settlingTicks === 0) continue;
      const uses = ((current?.buttons ?? 0) & Button.Use) !== 0;
      member.settlingTicks = over || uses ? 0 : member.settlingTicks - 1;
      const hero = this.world.heroes[member.slot];
      if (hero && member.settlingTicks > 0) hero.away = true;
    }
  }

  private sendSnapshots(): void {
    // Every hero goes to everyone: the minimap shows the whole party.
    const heroes: SnapshotEntity[] = [];
    for (const hero of this.world.heroes) {
      if (!hero) continue;
      heroes.push({
        kind: EntityKind.Hero,
        id: hero.slot,
        x: hero.x,
        y: hero.y,
        facing: Math.atan2(hero.facingY, hero.facingX),
        // A downed hero aims nowhere: the angle carries how far the revive is.
        aim:
          hero.health === 0
            ? (hero.reviveTicks / REVIVE_TICKS) * Math.PI * 2
            : Math.atan2(hero.aimY, hero.aimX),
        health: hero.health,
        action: hero.dodgeTicks > 0 ? Action.Dodge : hero.action,
        ready: hero.ready,
        variant: hero.heroClass,
        hidden: hero.stealthTicks > 0,
        looks: looksOf(hero),
        ailment: hero.ailment,
        helped: hero.helped,
        slowed: hero.slowTicks > 0,
      });
    }
    const { ghost } = this.world;
    if (ghost) {
      heroes.push({
        kind: EntityKind.Ghost,
        id: HOST_SLOT,
        x: ghost.x,
        y: ghost.y,
        facing: Math.atan2(ghost.facingY, ghost.facingX),
        aim: 0,
        health: 0,
        action: 0,
      });
    }
    const shots = this.world.shots.map((shot): SnapshotEntity => ({
      kind: EntityKind.Projectile,
      id: shot.id,
      x: shot.x,
      y: shot.y,
      facing: shot.bell ? slotAsFacing(shot.targetSlot) : 0,
      aim: 0,
      health: shot.fuse,
      action: shotKind(shot),
      radius: shot.radius ?? SHOT_RADIUS,
    }));
    const zones = this.world.zones.map((zone): SnapshotEntity => ({
      kind: EntityKind.Projectile,
      id: zone.id,
      x: zone.x,
      y: zone.y,
      facing: 0,
      aim: 0,
      health: Math.ceil((255 * zone.ticks) / zone.total),
      radius: zone.radius,
      action: zone.kind,
    }));
    for (const player of this.here) {
      const own = player === this.host ? ghost! : this.world.heroes[player.slot]!;
      const bolts = this.world.bolts
        .map((bolt) => ({ bolt, distance: Math.hypot(bolt.x - own.x, bolt.y - own.y) }))
        .filter(({ distance }) => distance <= VIEW_RADIUS)
        .sort((a, b) => a.distance - b.distance)
        .slice(0, MAX_BOLTS_SENT)
        .map(({ bolt }): SnapshotEntity => ({
          kind: EntityKind.Projectile,
          id: bolt.id,
          x: bolt.x,
          y: bolt.y,
          facing: Math.atan2(bolt.dy, bolt.dx),
          aim: 0,
          // It costs nothing: a bolt has no health, and everybody sees whose weapon it is from.
          health: weaponLook(this.world, bolt),
          action: bolt.kind,
        }));
      const near = this.world.enemies
        .map((enemy) => ({
          enemy,
          // Always the boss, before anything else.
          distance: isBoss(enemy.type) ? 0 : Math.hypot(enemy.x - own.x, enemy.y - own.y),
        }))
        .filter(({ distance }) => distance <= VIEW_RADIUS)
        // Nearest first: if the snapshot is full, the furthest are left out.
        .sort((a, b) => a.distance - b.distance)
        .map(({ enemy }): SnapshotEntity => ({
          kind: EntityKind.Enemy,
          id: enemy.id,
          x: enemy.x,
          y: enemy.y,
          facing: Math.atan2(enemy.facingY, enemy.facingX),
          aim: 0,
          health: Math.ceil((255 * enemy.health) / enemy.maxHealth),
          action: enemy.state,
          variant: enemy.type,
          burning: enemy.burnTicks > 0,
          marked: enemy.markTicks > 0,
          elite: enemy.elite,
          nth: enemy.nth,
        }));
      const snapshot = encodeSnapshot({
        tick: this.world.tick,
        ackSeq: player.appliedSeq,
        exitOpen: this.world.exitOpen,
        cleared: this.world.clearedTicks > 0,
        goingUp: this.world.clearedTicks > 0 && this.world.travel === -1,
        entities: [...heroes, ...shots, ...zones, ...bolts, ...near],
      });
      this.transport.sendUnreliable(snapshot, player.peer);
    }
  }
}
