/** Reliable messages between the game server and its peers, sent as JSON text. */
import { isHeroClass, type HeroClassValue } from "./classes";
import { isColor } from "./colors";
import { isHoliday, type Holiday } from "./holidays";
import { MAX_PLAYERS } from "./index";
import { isLevel } from "./levels";
import { PROTOCOL_VERSION } from "./version";
import type { VoiceRequest } from "./voice";
import { PICTURE_STATES, isTicket, type Pictures } from "./pictures";
import { isSignal, type Signal } from "./signals";
import type { FailureMessage } from "./stays";

export const MAX_NAME_LENGTH = 16;
/** Of the special reward the team lead sets. */
export const MAX_REWARD_LENGTH = 80;
/** Of one line in the chat. */
export const MAX_CHAT_LENGTH = 200;
const MAX_PAGE_LENGTH = 32;
export const DEFAULT_REWARD = "Eternal glory, and the next round is on the team lead";
/** Where a player finds the game for a team of their own, and the words before it on the end screen. */
export const WEBSITE = "wickwardens.com";
export const WEBSITE_WORDS = "For a team of your own:";

export interface RosterEntry {
  /** Of the host, who has no hero: `HOST_SLOT`. */
  slot: number;
  name: string;
  /** Disconnected; the hero is on autopilot. */
  away: boolean;
  /** Which of `PLAYER_COLORS` is theirs; no two have the same. */
  color: number;
  /** The team lead has muted them: the server passes on nothing they write. */
  muted: boolean;
  /** A bot plays their hero until they are back: by the team lead, or as they held up the run. */
  bot: boolean;
  /**
   * There only while true: has joined late and is not waited for or counted yet, neither at the
   * stairs nor for a step of the quests that takes a part of the party.
   */
  settling?: true;
}

/** Gear has an owner, a slot and a rarity; for anything else the last three are -1. */
export type DropRow = [
  x: number,
  y: number,
  kind: number,
  owner: number,
  slot: number,
  rarity: number,
];

/** What the merchant has: polish for the hero in `target`, whose piece in `slot` becomes `rarity`. */
export type OfferRow = [ware: number, target: number, price: number, slot: number, rarity: number];
/** `yes` has one bit for every slot that agrees, of those who are asked. */
export type ProposalRow = [ware: number, by: number, target: number, yes: number];
export type PurchaseRow = [ware: number, target: number, price: number];

/**
 * The camp merchant (`Ware` in packages/sim). A target is a slot, or -1 for everybody. Offers,
 * proposals and who is done are of the camp; what was bought is told for the rest of the floor.
 */
export interface ShopState {
  offers: OfferRow[];
  proposals: ProposalRow[];
  bought: PurchaseRow[];
  /** One bit for every slot that wants nothing more. */
  shopped: number;
  /** How many have to say yes. */
  needed: number;
}

/** Quests there are (`Quest` in packages/sim): bits of what is done, all their things, the whole. */
export const QUEST_LIMITS = [
  { nodes: 18, things: 18, total: 50 },
  { nodes: 3, things: 15, total: 3 },
  // The King's Staff, by boss: its steps; the whole is the favour that comes with the last one.
  { nodes: 3, things: 3, total: 1 },
  { nodes: 3, things: 3, total: 1 },
  { nodes: 3, things: 3, total: 1 },
  { nodes: 4, things: 4, total: 1 },
] as const;
/** One bit for every quest. */
export const ALL_QUESTS = (1 << QUEST_LIMITS.length) - 1;
/** The keys to the sealed doors. */
const DOOR_KEYS = 12;

/**
 * What the party has done of the quests that are on (packages/sim, quests.ts). Where their things
 * are and which key fits follows from the seed of the floor.
 */
export interface QuestState {
  /** One bit for every quest that is on; with none the rest is empty. */
  active: number;
  /** By quest, one bit for every cage opened, every sealed door and every step done. */
  done: [number, number, number, number, number, number];
  /** On this floor: how far a cage or door is, or the swap for another key, in tenths. */
  work: [quest: number, node: number, tenths: number][];
  /** Winches held and locks turned: how much is left of the time they stay so. */
  turned: [quest: number, node: number, part: number, tenths: number][];
  cageKeys: number;
  /** By key: a slot, -1 where it lies, -2 used. Empty without that quest. */
  keyHolder: number[];
  /** Packs with a key that have not been met, by index, while keys are wanted. */
  elitesAhead: number[];
  /** Gold from those freed, in this floor's camp. */
  gift: number;
  /** One bit for every place whose door the merchant has told about. */
  rubbed: number;
}

/** With none switched on. */
export const NO_QUESTS: QuestState = {
  active: 0,
  done: [0, 0, 0, 0, 0, 0],
  work: [],
  turned: [],
  cageKeys: 0,
  keyHolder: [],
  elitesAhead: [],
  gift: 0,
  rubbed: 0,
};

/** The four bosses, and all of them at once after the last. */
const MOST_BEATEN = 5;

/** A ring of light that waits for the party: heroes inside, how many it wants, and for how long. */
export type SecretRing = [inside: number, needed: number, tenths: number];

/** The secrets of the run as far as the players see them (packages/sim, secrets.ts). */
export interface SecretProgress {
  /** One bit for every floor whose secret has been found. */
  found: number;
  /** How many bosses have fallen: their toughness no longer matters. */
  beaten: number;
  /** On this floor: stones trodden in order, and what is left of each lamp's light in tenths. */
  step: number;
  lit: number[];
  /** The map shows where to look: they have been here so long, or the ring is there. */
  hint: boolean;
  /** It is solved and wants the party together: how many stand in the ring, of how many, for how many tenths. */
  ring: SecretRing | null;
}

/** A chest from a secret or a boss (packages/sim, chests.ts): whose name is on it, and 1 once it is open. */
export type ChestRow = [x: number, y: number, slot: number, opened: number];

/** The shrines of this floor (packages/sim, shrines.ts). */
export interface ShrineState {
  /** How many of the floor's places have one, and one bit for each that has been taken. */
  count: number;
  used: number;
}

export interface FloorState {
  seed: number;
  /** 0 is the surface. */
  level: number;
  /** Indexes of open doors and of broken containers. */
  open: number[];
  broken: number[];
  /** Traps that are not armed, as [index, phase]. */
  traps: [number, number][];
  /** What lies on the floor, as [x, y, kind]. */
  drops: DropRow[];
  chests: ChestRow[];
  gold: number;
  /** The server tick at which the camp ends in which everybody picks a boon; 0: no camp. */
  camp: number;
  /** The server tick at which the boss's introduction ends; 0: none is shown. */
  intro: number;
  /** The server tick at which the whole party goes down to the last hall; 0: nobody has begun. */
  depart: number;
  /** The server tick until which the last hall waits at most for those still loading it; 0: no wait. */
  load: number;
  /** The party has been here so long that the map shows the stairs down. */
  stairs: boolean;
  /** And so long that it shows where the quests have something to do. */
  questMarks: boolean;
  /** The party has bought the floorkeeper's map: it shows everything that is left here. */
  floorMap: boolean;
  secret: SecretProgress;
  shrines: ShrineState;
  shop: ShopState;
  quest: QuestState;
  /** Whose surprise is on it; "": nobody's, or the lead has switched them off. */
  holiday: Holiday | "";
}

/** "over": the run is won or lost, see `summary`; the lead can start a new one. */
export type Phase = "lobby" | "running" | "paused" | "over" | "ended";

export const ADMIN_COMMANDS = [
  "lock",
  "unlock",
  /** Switches the shared link on, or off: then only personal links let anybody new in. */
  "share",
  "unshare",
  "start",
  "pause",
  "resume",
  /** A new run. */
  "restart",
  /** Back to the floor below the last boss beaten, with what the party had then. */
  "retry",
  "end",
  "remove",
  "mute",
  "unmute",
  /** A bot plays the hero of a slot while their player is away, and no longer. */
  "bot",
  "unbot",
  /** Moves the hero of a slot to the others. */
  "bring",
  /** Divine intervention: weakens the boss of the place. */
  "intervene",
  /** Ends the introduction of a boss for everybody. */
  "skip",
] as const;
export type AdminCommand = (typeof ADMIN_COMMANDS)[number];

/** The first message of the admin controls, then one per action. */
export type AdminMessage =
  | { type: "auth"; key: string }
  | { type: "admin"; command: AdminCommand; slot?: number }
  /** What the party gets for beating the last boss; empty: the default. */
  | { type: "reward"; text: string }
  /** Whether floors have holiday surprises. */
  | { type: "decorations"; on: boolean }
  /** Whether the end screen names the website. */
  | { type: "website"; on: boolean }
  /** Which quests the next run has, one bit for each. */
  | { type: "quests"; mask: number }
  /** Whether pictures are taken; off also deletes those of this session. */
  | { type: "pictures"; on: boolean };

/** Why a player gets no hero, or loses it. */
export const REFUSALS = [
  "full",
  "outdated",
  "locked",
  "removed",
  "ended",
  "hosted",
  "noHost",
  "personal",
  "moved",
] as const;
export type Refusal = (typeof REFUSALS)[number];

/** Why a line in the chat was not passed on: too many in a short time, or the team lead. */
export const CHAT_REFUSALS = ["fast", "muted"] as const;
export type ChatRefusal = (typeof CHAT_REFUSALS)[number];

/** What a player's HUD needs about the own hero; ticks are server ticks. */
export interface SelfState {
  /** Grit, Mana or Focus, by class. */
  resource: number;
  /** When skills 1 to 4, the ultimate, the potion and the dodge are ready. */
  ready: [number, number, number, number, number, number, number];
  /** Potions carried. */
  potions: number;
  /** When what the own fourth ability and ultimate do to the hero itself ends; 0: nothing runs. */
  running: [fourth: number, ultimate: number];
  /** When Stealth ends; 0 when not in it. */
  stealthUntil: number;
  /** When a downed hero gets up alone; 0 if they do not. */
  windUntil: number;
  /** How many of each boon the hero has, the three on offer in a camp, and the one taken or -1. */
  boons: number[];
  offer: number[];
  picked: number;
  /** Rarity of weapon, armour and charm; 0: none. */
  gear: number[];
  /** Percent of the usual speed. */
  speed: number;
  /** The shrine whose boon the hero has, and when it ends; 0: none. */
  shrine: number;
  shrineUntil: number;
  /** When what a fiend or boss has left on the hero runs out by itself; 0: there is nothing. */
  ailmentUntil: number;
}

/** What everybody has to know of a hero beyond the snapshot. */
/**
 * `shrine`: whose aura the hero shows, 0 for none or while down. `ebb`: 4 while its boon has more
 * than 15 seconds left, then 3, 2 and 1 for each last 5 (`ebbOf` in packages/sim); 0 without one.
 * `aid`: what abilities are doing for the hero, one bit for each (`Aid` in packages/sim).
 */
export type PartyRow = [slot: number, maxHealth: number, shrine: number, ebb: number, aid: number];

/** What is shown when a run is over. */
export interface RunSummary {
  won: boolean;
  /** The lowest floor reached, and how many bosses fell. */
  floor: number;
  bosses: number;
  seconds: number;
  /** Fiends beaten and heroes helped up. */
  beaten: number;
  revives: number;
  /** One for every player: slot, award (`AWARDS` in packages/sim) and the number behind it. */
  awards: [slot: number, award: number, value: number][];
  /** What was done of each quest that was on. */
  quests: [quest: number, done: number, total: number][];
  /** Only in a won run: until then players are not told that there is one. */
  reward?: string;
}

/** How far the run has got and what it has cost, for the team lead's page. */
export interface ProgressState {
  /** The lowest floor reached: 0 is the surface, 10 the last hall, 13 the one with all four bosses. */
  floor: number;
  bosses: number;
  /** `RunResult` in packages/sim: 0 going on, 1 won, 2 wiped. */
  result: number;
  /** Seconds since the first start, and how long the session lasts. */
  used: number;
  limit: number;
  /** How much of it had been used when this run began: more than 0 after a restart. */
  since: number;
  /** The boss that divine intervention would weaken, 10 to 13, 14: all that fight together, or 0: none. */
  target: number;
  /** How often it still can. */
  left: number;
  /** The floor below the last boss beaten, where "retry" leads; 0: no boss beaten yet. */
  retry: number;
  /** The boss whose introduction is being shown, 10 to 13, or 0: none. */
  intro: number;
}

/**
 * A hero as the lead's controls show them. `health`: percent, 0 is down. `delay`: milliseconds to
 * their computer and back, -1 not known. `done`: 1 once a camp need not wait for them. Then what
 * they have done in the run (`HeroStats` in packages/sim).
 */
export type LeadHero = [
  slot: number,
  heroClass: number,
  health: number,
  delay: number,
  done: number,
  kills: number,
  healing: number,
  revives: number,
  damageTaken: number,
  barrels: number,
  explored: number,
];

/**
 * The King is beaten, and the players vote on going on to all four bosses at once
 * (docs/specs/foundry.md, "The offer").
 */
export interface OfferState {
  /** The tick at which the vote is over at the latest; 0: there is none, or it has been decided. */
  until: number;
  /** Slots of those who want to go down, and how many of them it takes. */
  yes: number[];
  needed: number;
  /** The players at the controls: so many have a vote. */
  voters: number;
  /** What the player this goes to has said: 1 down, 0 not today, -1 nothing yet, or no vote. */
  own: number;
}

/** The same vote for the team lead, who sees how it stands and has no say in it. */
export interface VoteCount {
  yes: number;
  needed: number;
  voters: number;
  /** Until it is over at the latest. */
  seconds: number;
}

/** How the party does right now, for the team lead's controls and nobody else. */
export interface LeadState {
  /** The floor the party is on, which is not always the lowest it has reached. */
  level: number;
  /** Of the run so far: its seconds, and the fiends beaten. */
  seconds: number;
  beaten: number;
  gold: number;
  /** Seconds a camp still lasts at most, 0: none; and whether the merchant has anything to sell. */
  camp: number;
  shop: boolean;
  /** What was bought on this floor. */
  bought: PurchaseRow[];
  /**
   * The boss that is awake, 10 to 13, or 0, and its health in percent. 14: several together, and
   * what is left of all of them.
   */
  boss: number;
  bossHealth: number;
  /** Of the lead's own connection, as in `LeadHero`. */
  delay: number;
  heroes: LeadHero[];
  /** Only once the session has ended, when the roster is empty: who the heroes were. */
  names: [slot: number, name: string, color: number][];
  /** While the players vote on going on below the King. */
  vote?: VoteCount;
}

/** The Lantern King's puzzle as it stands. */
export interface HallState {
  /** 1 to 5; 0: it is over, he has fallen before the others. */
  puzzle: number;
  round: number;
  /** The tick at which his shield is back; 0 while it is up. */
  until: number;
  done: number;
  need: number;
  /** `PlateLook` in packages/sim; the class it asks for, or -1. */
  plates: [spot: number, look: number, wants: number][];
  embers: [id: number, x: number, y: number][];
  /** Slots of those who carry an ember. */
  hands: number[];
}

/**
 * What one's own blow or heal has done: 1 for a heal, else 0; the id of the fiend or the slot of the
 * hero; where that one was; how much. Several on the same one within a few ticks are one row.
 */
export type NumberRow = [heal: number, of: number, x: number, y: number, amount: number];

export type ServerMessage =
  /** Sent once to a player who got a hero. The token lets the same browser take it up again. */
  | { type: "welcome"; code: string; slot: number; token: string }
  /** The floor to generate and what has changed on it; sent on joining and on every change. */
  | ({ type: "floor" } & FloorState)
  /**
   * Squares of the floor that somebody of the party has seen, as pairs of first square and count:
   * those found since the last such message, or with `all` every one, in place of earlier ones.
   */
  | { type: "explored"; seed: number; all: boolean; runs: number[] }
  /** How long the session still runs; sent once it has started, and again as a warning. */
  | { type: "timeLeft"; seconds: number }
  /** Sent to everyone when somebody joins, drops or leaves. */
  | { type: "roster"; players: RosterEntry[] }
  /** Sent to one player on every change. */
  | ({ type: "self" } & SelfState)
  /** Once a run is over, and to whoever comes later. */
  | ({ type: "summary" } & RunSummary)
  /** To every player and the host while the vote runs, on every change, and once when it is over. */
  | ({ type: "offer" } & OfferState)
  /** Sent to everyone on joining and on every change. */
  | { type: "party"; heroes: PartyRow[] }
  /** In the last hall only, on every change. */
  | ({ type: "hall" } & HallState)
  /** A line in the chat, to every player, the writer included. The roster has their name. */
  | { type: "chat"; slot: number; text: string }
  /**
   * A call of the player in `slot` goes on or off: to those it is meant for, and to the sender,
   * whose buttons show what is on.
   */
  | { type: "signal"; slot: number; signal: Signal; on: boolean }
  /**
   * Only where a media server is configured: how to get into the voice room of the session. Sent
   * on joining and on request. The token is short-lived.
   */
  | { type: "voice"; url: string; token: string }
  /** To the writer only, with the line that was not passed on. */
  | { type: "chatRefused"; reason: ChatRefusal; text: string }
  /** Only to the admin controls, on joining and on every change but that of the time. */
  | ({ type: "progress" } & ProgressState)
  /**
   * Only to the admin controls: at most once a second, and only when something has changed. Pages
   * from before it ignore it, and those made for it do without where a server does not send it.
   */
  | ({ type: "lead" } & LeadState)
  /** Only to the admin controls: whether the hero of `slot` was brought to the others. */
  | { type: "brought"; slot: number; ok: boolean }
  /** To everybody: divine intervention has weakened this boss (14: all); `left`: how often it still can. */
  | { type: "intervention"; boss: number; left: number }
  /**
   * The game server was restarted, and the run goes on from the start of this floor, 0 for the
   * surface. To every player and the host when they are back, and to the admin controls while the
   * party is on that floor. Only added: pages from before it ignore it.
   */
  | { type: "resumed"; floor: number }
  /**
   * To every player standing, when somebody is down and none of those standing does anything: a bot
   * plays their hero from the tick `until` on unless one of them does. 0: no longer.
   */
  | { type: "idle"; until: number }
  /**
   * To one player, as it happens: what their own blows and heals have done. Nobody is told those of
   * anybody else.
   */
  | { type: "numbers"; rows: NumberRow[] }
  /** Only to the admin controls: the reward as it is set. */
  | { type: "reward"; text: string }
  /**
   * Sent to everyone on joining and on every change. `quests`: those the team lead has ticked for
   * the next start, which need not be those of this run. `pictures`: whether some may be taken of
   * what the players see.
   */
  | {
      type: "state";
      phase: Phase;
      locked: boolean;
      /** The shared link lets new players in; without it only personal ones do. */
      shared: boolean;
      decorations: boolean;
      quests: number;
      pictures: Pictures;
      /** The end screen names the website. Not said by a server that has no switch for it. */
      website?: boolean;
      /** The booked start, as ISO time, while it lies ahead: until then the run cannot be started. */
      begins?: string;
    }
  /** To one player: a picture of what they see now, to be sent in with this ticket. */
  | { type: "picture"; ticket: string }
  /**
   * full: all 10 hero slots are taken. outdated: reload for the current protocol version.
   * locked, removed, ended: by the team lead. hosted: the host is already there. noHost: the key in
   * the host's link is not the one of this session. personal: the shared link is switched off, and
   * this is no personal one. moved: the same player has opened their link somewhere else.
   */
  | { type: Refusal }
  /** The admin key was wrong. */
  | { type: "denied" };

export interface JoinMessage {
  type: "join";
  version: number;
  name: string;
  /** From an earlier welcome of this session, or from a personal link. */
  token?: string;
  /** No open tab owns the token, so it may replace a connection still using it. */
  takeover?: boolean;
  /** Without one the server gives the class of the slot. */
  heroClass?: HeroClassValue;
  /** Which of `PLAYER_COLORS` they would like; given if it is free. */
  color?: number;
  /** From the host's own link: they come as the ghost, not as a player. */
  host?: string;
  /** A name of this page, made anew whenever it is loaded. Says who comes back with `back`. */
  page?: string;
  /**
   * The page tries again by itself, whether it was in before or not. With a personal link it gives
   * way to another page that has got in with it; without this it takes the seat over.
   */
  back?: boolean;
}

/** A player wants another class; the server grants it on the surface. */
export interface ClassMessage {
  type: "class";
  heroClass: HeroClassValue;
}

/** A player wants another colour or name; the server grants it on the surface. */
export interface ProfileMessage {
  type: "profile";
  /** Only granted if nobody else has it. */
  color?: number;
  name?: string;
}

/** A player writes to everybody. */
export interface ChatMessage {
  type: "chat";
  text: string;
}

/** A player calls the others to them, or for help. */
export interface SignalMessage {
  type: "signal";
  signal: Signal;
  on: boolean;
}

/** A player takes one of the three boons on offer, 0 to 2. */
export interface BoonMessage {
  type: "boon";
  index: number;
}

/** A player wants to go on to all four bosses, or not today; the last word counts. */
export interface DeeperMessage {
  type: "deeper";
  yes: boolean;
}

export const SHOP_ACTS = ["propose", "yes", "no", "done"] as const;
export type ShopAct = (typeof SHOP_ACTS)[number];

/** At the merchant's: put a ware up for the vote, agree or take that back, or want nothing more. */
export interface ShopMessage {
  type: "shop";
  act: ShopAct;
  /** Both only mean something with an act other than "done", which has -1. */
  ware: number;
  target: number;
}

/**
 * Letters, digits, spaces and a little punctuation, at most 16 characters. Empty when nothing
 * is left.
 */
export function cleanName(name: string): string {
  const cleaned = name
    .normalize("NFC")
    .replace(/[^\p{L}\p{M}\p{N} ._'-]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
  return [...cleaned].slice(0, MAX_NAME_LENGTH).join("").trim();
}

/**
 * One line of plain text: control and invisible characters go. It may still hold anything else,
 * so it is only ever shown as text, never as HTML.
 */
function cleanLine(text: string, most: number, hidden = /[\p{C}\p{Zl}\p{Zp}]/gu): string {
  const cleaned = text.normalize("NFC").replace(hidden, " ").replace(/\s+/g, " ").trim();
  return [...cleaned].slice(0, most).join("").trim();
}

export const cleanReward = (text: string): string => cleanLine(text, MAX_REWARD_LENGTH);
/** Keeps the two invisible characters that join or part letters and emoji, if there are any. */
export function cleanChat(text: string): string {
  const line = cleanLine(text, MAX_CHAT_LENGTH, /(?![\u200c\u200d])[\p{C}\p{Zl}\p{Zp}]/gu);
  return /[^\s\u200c\u200d]/u.test(line) ? line : "";
}

export function encodeMessage(
  message:
    | ServerMessage
    | JoinMessage
    | ClassMessage
    | BoonMessage
    | LoadedMessage
    | HealthMessage
    | FailureMessage
    | BackMessage
    | ShopMessage
    | DeeperMessage
    | ProfileMessage
    | ChatMessage
    | SignalMessage
    | VoiceRequest
    | AdminMessage,
): string {
  return JSON.stringify(message);
}

function parseObject(text: string): Record<string, unknown> | undefined {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return undefined;
  }
  return typeof value === "object" && value !== null
    ? (value as Record<string, unknown>)
    : undefined;
}

/** Numbers as pairs of a first one and how many follow on from it, itself included. */
export function toRuns(numbers: Iterable<number>): number[] {
  const runs: number[] = [];
  for (const n of [...numbers].sort((a, b) => a - b)) {
    if (runs.length > 0 && runs.at(-2)! + runs.at(-1)! === n) runs[runs.length - 1]!++;
    else runs.push(n, 1);
  }
  return runs;
}

export function fromRuns(runs: readonly number[]): number[] {
  const numbers: number[] = [];
  for (let i = 0; i < runs.length; i += 2) {
    for (let n = 0; n < runs[i + 1]!; n++) numbers.push(runs[i]! + n);
  }
  return numbers;
}

/** Returns undefined for anything that is not a well-formed join request. */
export function decodeJoinMessage(text: string): JoinMessage | undefined {
  const m = parseObject(text);
  if (m?.type !== "join" || typeof m.version !== "number" || typeof m.name !== "string") {
    return undefined;
  }
  return {
    type: "join",
    version: m.version,
    name: cleanName(m.name),
    ...(typeof m.token === "string" ? { token: m.token } : {}),
    ...(m.takeover === true ? { takeover: true } : {}),
    ...(isHeroClass(m.heroClass) ? { heroClass: m.heroClass } : {}),
    ...(isColor(m.color) ? { color: m.color } : {}),
    ...(typeof m.host === "string" ? { host: m.host } : {}),
    ...(typeof m.page === "string" ? { page: m.page.slice(0, MAX_PAGE_LENGTH) } : {}),
    ...(m.back === true ? { back: true } : {}),
  };
}

/** Returns undefined for anything that is not a well-formed wish for a class. */
export function decodeClassMessage(text: string): ClassMessage | undefined {
  const m = parseObject(text);
  if (m?.type !== "class" || !isHeroClass(m.heroClass)) return undefined;
  return { type: "class", heroClass: m.heroClass };
}

/** Returns undefined for anything that is not a well-formed choice of a boon. */
export function decodeBoonMessage(text: string): BoonMessage | undefined {
  const m = parseObject(text);
  if (m?.type !== "boon" || !Number.isInteger(m.index)) return undefined;
  return { type: "boon", index: m.index as number };
}

/** Returns undefined for anything that is not a well-formed wish at the merchant's. */
export function decodeShopMessage(text: string): ShopMessage | undefined {
  const m = parseObject(text);
  const act = SHOP_ACTS.find((a) => a === m?.act);
  if (m?.type !== "shop" || !act) return undefined;
  if (act === "done") return { type: "shop", act, ware: -1, target: -1 };
  const { ware, target } = m;
  if (!Number.isInteger(ware) || (ware as number) < 0) return undefined;
  if (!Number.isInteger(target) || (target as number) < -1) return undefined;
  return { type: "shop", act, ware: ware as number, target: target as number };
}

/** Returns undefined for anything that is not a vote on going on below the King. */
export function decodeDeeperMessage(text: string): DeeperMessage | undefined {
  const m = parseObject(text);
  return m?.type === "deeper" && typeof m.yes === "boolean"
    ? { type: "deeper", yes: m.yes }
    : undefined;
}

/** Returns undefined for anything that is not a line with something in it. */
export function decodeChatMessage(text: string): ChatMessage | undefined {
  const m = parseObject(text);
  if (m?.type !== "chat" || typeof m.text !== "string") return undefined;
  const line = cleanChat(m.text);
  return line ? { type: "chat", text: line } : undefined;
}

/** Returns undefined for anything that is not one of the two calls. */
export function decodeSignalMessage(text: string): SignalMessage | undefined {
  const m = parseObject(text);
  return m?.type === "signal" && isSignal(m.signal) && typeof m.on === "boolean"
    ? { type: "signal", signal: m.signal, on: m.on }
    : undefined;
}

/** Returns undefined for anything that is not a request for a voice token. */
export function decodeVoiceRequest(text: string): VoiceRequest | undefined {
  return parseObject(text)?.type === "voice" ? { type: "voice" } : undefined;
}

/** A player's computer has loaded the last hall, which waits for it (`FloorState.load`). */
export interface LoadedMessage {
  type: "loaded";
}
export const isLoadedMessage = (text: string): boolean => parseObject(text)?.type === "loaded";

/**
 * How a player's computer does, once, after it has played for a while: for the counts of the
 * session (`played.ts`). A server that does not know it ignores it.
 */
export interface HealthMessage {
  type: "health";
  /** Whole seconds from opening the page until the game was loaded. */
  load: number;
  /** The frame rate is poor. */
  slow: boolean;
}
export const MAX_LOAD_SECONDS = 600;
/** Returns undefined for anything else. */
export function decodeHealthMessage(text: string): HealthMessage | undefined {
  const m = parseObject(text);
  if (m?.type !== "health" || typeof m.slow !== "boolean") return undefined;
  const { load, slow } = m;
  if (typeof load !== "number" || !(load >= 0 && load <= MAX_LOAD_SECONDS)) return undefined;
  return { type: "health", load: Math.round(load), slow };
}

/** A player for whom a bot stands in, or is about to, is at the controls again. */
export interface BackMessage {
  type: "back";
}
export const isBackMessage = (text: string): boolean => parseObject(text)?.type === "back";

/** Returns undefined for anything that is not a well-formed wish for a colour or name. */
export function decodeProfileMessage(text: string): ProfileMessage | undefined {
  const m = parseObject(text);
  if (m?.type !== "profile") return undefined;
  return {
    type: "profile",
    ...(isColor(m.color) ? { color: m.color } : {}),
    ...(typeof m.name === "string" ? { name: cleanName(m.name) } : {}),
  };
}

export function joinMessage(
  name: string,
  token?: string,
  takeover?: boolean,
  heroClass?: HeroClassValue,
  color?: number,
  host?: string,
  page?: string,
  back?: boolean,
): JoinMessage {
  return {
    type: "join",
    version: PROTOCOL_VERSION,
    name,
    ...(token === undefined ? {} : { token }),
    ...(takeover ? { takeover } : {}),
    ...(heroClass === undefined ? {} : { heroClass }),
    ...(color === undefined ? {} : { color }),
    ...(host === undefined ? {} : { host }),
    ...(page === undefined ? {} : { page }),
    ...(back ? { back } : {}),
  };
}

/** Returns undefined for anything that is not a well-formed admin message. */
export function decodeAdminMessage(text: string): AdminMessage | undefined {
  const m = parseObject(text);
  if (m?.type === "auth" && typeof m.key === "string") return { type: "auth", key: m.key };
  if (m?.type === "reward" && typeof m.text === "string") {
    return { type: "reward", text: cleanReward(m.text) };
  }
  if (m?.type === "decorations" && typeof m.on === "boolean") {
    return { type: "decorations", on: m.on };
  }
  if (m?.type === "website" && typeof m.on === "boolean") return { type: "website", on: m.on };
  if (m?.type === "pictures" && typeof m.on === "boolean") return { type: "pictures", on: m.on };
  if (m?.type === "quests" && within(m.mask, 0, ALL_QUESTS))
    return { type: "quests", mask: m.mask };
  const command = ADMIN_COMMANDS.find((c) => c === m?.command);
  if (m?.type !== "admin" || !command) return undefined;
  if (!["remove", "mute", "unmute", "bot", "unbot", "bring"].includes(command))
    return { type: "admin", command };
  return Number.isInteger(m.slot) ? { type: "admin", command, slot: m.slot as number } : undefined;
}

const within = (v: unknown, least: number, most: number): v is number =>
  Number.isInteger(v) && (v as number) >= least && (v as number) <= most;
const ints = (v: unknown, length?: number): v is number[] =>
  Array.isArray(v) && v.every(Number.isInteger) && (length === undefined || v.length === length);
const rows = (v: unknown, length: number): v is number[][] =>
  Array.isArray(v) && v.every((row) => ints(row, length));

function shopOf(value: unknown): ShopState | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const { offers, proposals, bought, shopped, needed } = value as Record<string, unknown>;
  if (!rows(offers, 5) || !rows(proposals, 4) || !rows(bought, 3)) return undefined;
  if (!ints([shopped, needed])) return undefined;
  return { offers, proposals, bought, shopped, needed } as ShopState;
}

function secretOf(value: unknown): SecretProgress | undefined {
  const m = (value ?? {}) as Record<string, unknown>;
  const { found, beaten, step, lit, hint, ring } = m;
  if (!Number.isInteger(beaten) || (beaten as number) < 0 || (beaten as number) > MOST_BEATEN) {
    return undefined;
  }
  // Floors 1 to 9, four stones and three lamps.
  if (!Number.isInteger(found) || (found as number) < 0 || (found as number) > 511)
    return undefined;
  if (!Number.isInteger(step) || (step as number) < 0 || (step as number) > 4) return undefined;
  if (!Array.isArray(lit) || lit.length !== 3) return undefined;
  if (!lit.every((n) => Number.isInteger(n) && n >= 0 && n <= 10)) return undefined;
  if (typeof hint !== "boolean") return undefined;
  if (ring !== null) {
    if (!Array.isArray(ring) || ring.length !== 3) return undefined;
    if (!ring.every((n) => Number.isInteger(n) && n >= 0 && n <= MAX_PLAYERS)) return undefined;
  }
  return {
    ring: ring as SecretRing | null,
    found: found as number,
    beaten: beaten as number,
    step: step as number,
    lit: lit as number[],
    hint,
  };
}

function shrinesOf(value: unknown): ShrineState | undefined {
  const { count, used } = (value ?? {}) as Record<string, unknown>;
  if (!within(count, 0, 5) || !within(used, 0, 31)) return undefined;
  return { count, used };
}

function questOf(value: unknown): QuestState | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const { active, done, work, turned, cageKeys, keyHolder, elitesAhead, gift, rubbed } =
    value as Record<string, unknown>;
  const node = (quest: number, n: number): boolean =>
    within(quest, 0, QUEST_LIMITS.length - 1) && within(n, 0, QUEST_LIMITS[quest]!.things - 1);
  const good =
    within(active, 0, ALL_QUESTS) &&
    ints(done, QUEST_LIMITS.length) &&
    done.every((mask, quest) => within(mask, 0, (1 << QUEST_LIMITS[quest]!.nodes) - 1)) &&
    rows(work, 3) &&
    work.every(([quest, n, tenths]) => node(quest!, n!) && within(tenths, 0, 10)) &&
    rows(turned, 4) &&
    turned.every(
      ([quest, n, part, tenths]) => node(quest!, n!) && within(part, 0, 1) && within(tenths, 0, 10),
    ) &&
    within(cageKeys, 0, QUEST_LIMITS[0].nodes) &&
    ints(keyHolder) &&
    (keyHolder.length === 0 || keyHolder.length === DOOR_KEYS) &&
    keyHolder.every((slot) => within(slot, -2, MAX_PLAYERS - 1)) &&
    ints(elitesAhead) &&
    elitesAhead.every((pack) => within(pack, 0, 255)) &&
    within(gift, 0, 0xffff) &&
    within(rubbed, 0, 7);
  if (!good) return undefined;
  return {
    active,
    done,
    work,
    turned,
    cageKeys,
    keyHolder,
    elitesAhead,
    gift,
    rubbed,
  } as QuestState;
}

function voteOf(value: unknown): VoteCount | undefined {
  const { yes, needed, voters, seconds } = (value ?? {}) as Record<string, unknown>;
  const heads = [yes, needed, voters].every((n) => within(n, 0, MAX_PLAYERS));
  if (!heads || !within(seconds, 0, Number.MAX_SAFE_INTEGER)) return undefined;
  return { yes, needed, voters, seconds } as VoteCount;
}

function leadOf(m: Record<string, unknown>): LeadState | undefined {
  const { level, seconds, beaten, gold, camp, shop, bought, boss, bossHealth, delay } = m;
  const { heroes, names } = m;
  const counts = [seconds, beaten, gold, camp, boss].every((n) =>
    within(n, 0, Number.MAX_SAFE_INTEGER),
  );
  const good =
    counts &&
    isLevel(level) &&
    within(bossHealth, 0, 100) &&
    within(delay, -1, Number.MAX_SAFE_INTEGER) &&
    typeof shop === "boolean" &&
    rows(bought, 3) &&
    rows(heroes, 11) &&
    heroes.every(
      ([slot, heroClass, health, late, done]) =>
        within(slot, 0, MAX_PLAYERS - 1) &&
        isHeroClass(heroClass) &&
        within(health, 0, 100) &&
        within(late, -1, Number.MAX_SAFE_INTEGER) &&
        within(done, 0, 1),
    ) &&
    Array.isArray(names) &&
    names.every(
      (row) =>
        Array.isArray(row) &&
        within(row[0], 0, MAX_PLAYERS - 1) &&
        typeof row[1] === "string" &&
        isColor(row[2]),
    );
  const vote = m.vote === undefined ? undefined : voteOf(m.vote);
  if (!good || (m.vote !== undefined && !vote)) return undefined;
  return {
    ...{ level, seconds, beaten, gold, camp, shop, bought, boss, bossHealth, delay },
    ...{ heroes, names },
    ...(vote ? { vote } : {}),
  } as LeadState;
}

/** As `toISOString` writes it: pages show it as a time of day. */
const isTime = (value: unknown): value is string =>
  typeof value === "string" &&
  /^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(value) &&
  !isNaN(Date.parse(value));

/** Returns undefined for anything that is not a well-formed server message. */
export function decodeServerMessage(text: string): ServerMessage | undefined {
  const m = parseObject(text);
  if (!m) return undefined;
  const refusal = REFUSALS.find((r) => r === m.type);
  if (refusal) return { type: refusal };
  if (m.type === "denied") return { type: "denied" };
  if (m.type === "timeLeft") {
    const { seconds } = m;
    if (!Number.isInteger(seconds) || (seconds as number) < 0) return undefined;
    return { type: "timeLeft", seconds: seconds as number };
  }
  if (m.type === "progress") {
    const { floor, bosses, result, used, limit, since, target, left, retry, intro } = m;
    const state = { floor, bosses, result, used, limit, since, target, left, retry, intro };
    if (!ints(Object.values(state))) return undefined;
    return { type: "progress", ...state } as { type: "progress" } & ProgressState;
  }
  if (m.type === "lead") {
    const state = leadOf(m);
    return state && { type: "lead", ...state };
  }
  if (m.type === "brought") {
    if (!Number.isInteger(m.slot) || typeof m.ok !== "boolean") return undefined;
    return { type: "brought", slot: m.slot as number, ok: m.ok };
  }
  if (m.type === "idle") {
    return within(m.until, 0, Number.MAX_SAFE_INTEGER)
      ? { type: "idle", until: m.until }
      : undefined;
  }
  if (m.type === "numbers") {
    if (!rows(m.rows, 5)) return undefined;
    const fine = m.rows.every(([heal, of, , , amount]) => {
      return within(heal, 0, 1) && of! >= 0 && amount! > 0;
    });
    return fine ? { type: "numbers", rows: m.rows as NumberRow[] } : undefined;
  }
  if (m.type === "resumed") {
    return isLevel(m.floor) ? { type: "resumed", floor: m.floor } : undefined;
  }
  if (m.type === "intervention") {
    if (!ints([m.boss, m.left])) return undefined;
    return { type: "intervention", boss: m.boss as number, left: m.left as number };
  }
  if (m.type === "floor") {
    const {
      seed,
      level,
      open,
      broken,
      traps,
      drops,
      chests,
      gold,
      camp,
      intro,
      stairs,
      questMarks,
      floorMap,
      holiday,
    } = m;
    const { depart, load } = m;
    if (!Number.isInteger(seed) || !ints(open) || !ints(broken)) return undefined;
    if (!Number.isInteger(level) || (level as number) < 0) return undefined;
    if (!rows(traps, 2) || !rows(drops, 6)) return undefined;
    if (!rows(chests, 4)) return undefined;
    if (
      !chests.every(
        ([, , slot, opened]) => within(slot, 0, MAX_PLAYERS - 1) && within(opened, 0, 1),
      )
    )
      return undefined;
    if (![gold, camp, intro, depart, load].every(Number.isInteger)) return undefined;
    if (![stairs, questMarks, floorMap].every((told) => typeof told === "boolean"))
      return undefined;
    if (holiday !== "" && !isHoliday(holiday)) return undefined;
    const shop = shopOf(m.shop);
    const quest = questOf(m.quest);
    const secret = secretOf(m.secret);
    const shrines = shrinesOf(m.shrines);
    if (!shop || !quest || !secret || !shrines) return undefined;
    return {
      type: "floor",
      seed: seed as number,
      level: level as number,
      open,
      broken,
      traps: traps as [number, number][],
      drops: drops as DropRow[],
      chests: chests as ChestRow[],
      gold: gold as number,
      camp: camp as number,
      intro: intro as number,
      depart: depart as number,
      load: load as number,
      stairs: stairs as boolean,
      questMarks: questMarks as boolean,
      floorMap: floorMap as boolean,
      secret,
      shrines,
      shop,
      quest,
      holiday,
    };
  }
  if (m.type === "explored") {
    const { seed, all, runs } = m;
    if (typeof all !== "boolean") return undefined;
    if (!Number.isInteger(seed) || !Array.isArray(runs) || runs.length % 2 !== 0) return undefined;
    // A run never reaches past the largest floor a snapshot can describe.
    if (!runs.every((n) => Number.isInteger(n) && n >= 0 && n <= 0xffff)) return undefined;
    return { type: "explored", seed: seed as number, all, runs: runs as number[] };
  }
  if (m.type === "self") {
    const { resource, ready, stealthUntil, windUntil, boons, offer, picked, gear, speed } = m;
    const { shrine, shrineUntil, ailmentUntil, potions, running } = m;
    if (!within(shrine, 0, 5) || !Number.isInteger(shrineUntil)) return undefined;
    if (!Number.isInteger(ailmentUntil)) return undefined;
    if (!ints(boons) || !ints(offer) || !ints(gear, 3) || !ints([picked, speed])) return undefined;
    if (typeof resource !== "number" || typeof stealthUntil !== "number") return undefined;
    if (typeof windUntil !== "number") return undefined;
    if (!Array.isArray(ready) || ready.length !== 7) return undefined;
    if (!ready.every((tick) => typeof tick === "number")) return undefined;
    if (!within(potions, 0, 9) || !ints(running, 2)) return undefined;
    return {
      type: "self",
      resource,
      ready: ready as SelfState["ready"],
      potions,
      running: running as SelfState["running"],
      stealthUntil,
      windUntil,
      boons,
      offer,
      picked: picked as number,
      gear,
      speed: speed as number,
      shrine,
      shrineUntil: shrineUntil as number,
      ailmentUntil: ailmentUntil as number,
    };
  }
  if (m.type === "party") {
    if (!rows(m.heroes, 5)) return undefined;
    const heroes = m.heroes as PartyRow[];
    if (!heroes.every(([, , ...rest]) => rest.every((n, i) => within(n, 0, [5, 4, 15][i]!)))) {
      return undefined;
    }
    return { type: "party", heroes };
  }
  if (m.type === "summary") {
    const { won, floor, bosses, seconds, beaten, revives, awards, quests } = m;
    const numbers = [floor, bosses, seconds, beaten, revives];
    if (typeof won !== "boolean" || !numbers.every(Number.isInteger)) return undefined;
    if (!rows(awards, 3) || !rows(quests, 3)) return undefined;
    const counted = quests.every(([quest, done, total]) => {
      const limit = QUEST_LIMITS[quest!]?.total;
      return limit !== undefined && total === limit && within(done, 0, limit);
    });
    if (!counted) return undefined;
    const reward = typeof m.reward === "string" ? { reward: cleanReward(m.reward) } : {};
    return {
      ...{ type: "summary", won, floor, bosses, seconds, beaten, revives, awards, quests },
      ...reward,
    } as { type: "summary" } & RunSummary;
  }
  if (m.type === "offer") {
    const { until, yes, needed, voters, own } = m;
    if (!within(until, 0, Number.MAX_SAFE_INTEGER) || !within(own, -1, 1)) return undefined;
    if (!within(needed, 0, MAX_PLAYERS) || !within(voters, 0, MAX_PLAYERS)) return undefined;
    if (!ints(yes) || !yes.every((slot) => within(slot, 0, MAX_PLAYERS - 1))) return undefined;
    return { type: "offer", until, yes, needed, voters, own };
  }
  if (m.type === "reward") {
    return typeof m.text === "string" ? { type: "reward", text: cleanReward(m.text) } : undefined;
  }
  if (m.type === "voice") {
    const { url, token } = m;
    if (typeof url !== "string" || typeof token !== "string") return undefined;
    return { type: "voice", url, token };
  }
  if (m.type === "chat" || m.type === "chatRefused") {
    if (typeof m.text !== "string") return undefined;
    const line = cleanChat(m.text);
    if (m.type === "chat") {
      if (!Number.isInteger(m.slot)) return undefined;
      return { type: "chat", slot: m.slot as number, text: line };
    }
    const reason = CHAT_REFUSALS.find((r) => r === m.reason);
    return reason ? { type: "chatRefused", reason, text: line } : undefined;
  }
  if (m.type === "signal") {
    const { slot, signal, on } = m;
    if (!Number.isInteger(slot) || !isSignal(signal) || typeof on !== "boolean") return undefined;
    return { type: "signal", slot: slot as number, signal, on };
  }
  if (m.type === "hall") {
    const { puzzle, round, until, done, need, plates, embers, hands } = m;
    if (!ints([puzzle, round, until, done, need]) || !ints(hands)) return undefined;
    if (!rows(plates, 3) || !rows(embers, 3)) return undefined;
    return { type: "hall", puzzle, round, until, done, need, plates, embers, hands } as {
      type: "hall";
    } & HallState;
  }
  if (m.type === "picture")
    return isTicket(m.ticket) ? { type: "picture", ticket: m.ticket } : undefined;
  const { locked, decorations, quests } = m;
  // A game server from before there was a switch does not say.
  const shared = m.shared === undefined ? true : m.shared;
  const pictures = PICTURE_STATES.find((state) => state === m.pictures);
  const website = typeof m.website === "boolean" ? { website: m.website } : {};
  const begins = isTime(m.begins) ? { begins: m.begins } : {};
  if (
    m.type === "state" &&
    typeof locked === "boolean" &&
    typeof shared === "boolean" &&
    typeof decorations === "boolean" &&
    within(quests, 0, ALL_QUESTS) &&
    pictures
  ) {
    const phase = (["lobby", "running", "paused", "over", "ended"] as const).find(
      (p) => p === m.phase,
    );
    if (!phase) return undefined;
    const settings = { locked, shared, decorations, quests, pictures, ...website };
    return { type: "state", phase, ...settings, ...begins };
  }
  if (
    m.type === "welcome" &&
    typeof m.code === "string" &&
    typeof m.token === "string" &&
    Number.isInteger(m.slot)
  ) {
    return { type: "welcome", code: m.code, slot: m.slot as number, token: m.token };
  }
  if (m.type === "roster" && Array.isArray(m.players)) {
    const players: RosterEntry[] = [];
    for (const p of m.players as Array<Record<string, unknown> | null>) {
      if (!p || !Number.isInteger(p.slot) || typeof p.name !== "string") return undefined;
      if (!isColor(p.color)) return undefined;
      const { slot, name, color } = p;
      const [away, muted, bot] = [p.away === true, p.muted === true, p.bot === true];
      const settling = p.settling === true ? { settling: true as const } : {};
      players.push({ slot: slot as number, name, away, color, muted, bot, ...settling });
    }
    return { type: "roster", players };
  }
  return undefined;
}
