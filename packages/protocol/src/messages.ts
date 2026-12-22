/** Reliable messages between the game server and its peers, sent as JSON text. */
import { isHeroClass, type HeroClassValue } from "./classes";
import { isColor } from "./colors";
import { isHoliday, type Holiday } from "./holidays";
import { PROTOCOL_VERSION } from "./version";

export const MAX_NAME_LENGTH = 16;
/** Of the special reward the team lead sets. */
export const MAX_REWARD_LENGTH = 80;
/** Of one line in the chat. */
export const MAX_CHAT_LENGTH = 200;
export const DEFAULT_REWARD = "Eternal glory, and the next round is on the team lead";

export interface RosterEntry {
  slot: number;
  name: string;
  /** Disconnected; the hero is on autopilot. */
  away: boolean;
  /** Which of `PLAYER_COLORS` is theirs; no two have the same. */
  color: number;
  /** The team lead has muted them: the server passes on nothing they write. */
  muted: boolean;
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
  gold: number;
  /** The server tick at which the camp ends in which everybody picks a boon; 0: no camp. */
  camp: number;
  shop: ShopState;
  /** Whose surprise is on it; "": nobody's, or the lead has switched them off. */
  holiday: Holiday | "";
}

/** "over": the run is won or lost, see `summary`; the lead can start a new one. */
export type Phase = "lobby" | "running" | "paused" | "over" | "ended";

export const ADMIN_COMMANDS = [
  "lock",
  "unlock",
  "start",
  "pause",
  "resume",
  "restart",
  "end",
  "remove",
  "mute",
  "unmute",
] as const;
export type AdminCommand = (typeof ADMIN_COMMANDS)[number];

/** The first message of the admin controls, then one per action. */
export type AdminMessage =
  | { type: "auth"; key: string }
  | { type: "admin"; command: AdminCommand; slot?: number }
  /** What the party gets for beating the last boss; empty: the default. */
  | { type: "reward"; text: string }
  /** Whether floors have holiday surprises. */
  | { type: "decorations"; on: boolean };

/** Why a player gets no hero, or loses it. */
export const REFUSALS = ["full", "outdated", "locked", "removed", "ended"] as const;
export type Refusal = (typeof REFUSALS)[number];

/** Why a line in the chat was not passed on: too many in a short time, or the team lead. */
export const CHAT_REFUSALS = ["fast", "muted"] as const;
export type ChatRefusal = (typeof CHAT_REFUSALS)[number];

/** What a player's HUD needs about the own hero; ticks are server ticks. */
export interface SelfState {
  /** Grit, Mana or Focus, by class. */
  resource: number;
  /** When skills 1 to 3, the potion and the dodge are ready. */
  ready: [number, number, number, number, number];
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
}

/** What everybody has to know of a hero beyond the snapshot. */
export type PartyRow = [slot: number, maxHealth: number];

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
  /** Only in a won run: until then players are not told that there is one. */
  reward?: string;
}

/** The Lantern King's puzzle as it stands. */
export interface HallState {
  /** 1 to 5. */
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
  /** Sent to everyone on joining and on every change. */
  | { type: "party"; heroes: PartyRow[] }
  /** In the last hall only, on every change. */
  | ({ type: "hall" } & HallState)
  /** A line in the chat, to every player, the writer included. The roster has their name. */
  | { type: "chat"; slot: number; text: string }
  /** To the writer only, with the line that was not passed on. */
  | { type: "chatRefused"; reason: ChatRefusal; text: string }
  /** Only to the admin controls: the reward as it is set. */
  | { type: "reward"; text: string }
  /** Sent to everyone on joining and on every change. */
  | { type: "state"; phase: Phase; locked: boolean; decorations: boolean }
  /**
   * full: all 10 hero slots are taken. outdated: reload for the current protocol version.
   * locked, removed, ended: by the team lead.
   */
  | { type: Refusal }
  /** The admin key was wrong. */
  | { type: "denied" };

export interface JoinMessage {
  type: "join";
  version: number;
  name: string;
  /** From an earlier welcome of this session. */
  token?: string;
  /** No open tab owns the token, so it may replace a connection still using it. */
  takeover?: boolean;
  /** Without one the server gives the class of the slot. */
  heroClass?: HeroClassValue;
  /** Which of `PLAYER_COLORS` they would like; given if it is free. */
  color?: number;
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

/** A player takes one of the three boons on offer, 0 to 2. */
export interface BoonMessage {
  type: "boon";
  index: number;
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
    | ShopMessage
    | ProfileMessage
    | ChatMessage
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

/** Returns undefined for anything that is not a line with something in it. */
export function decodeChatMessage(text: string): ChatMessage | undefined {
  const m = parseObject(text);
  if (m?.type !== "chat" || typeof m.text !== "string") return undefined;
  const line = cleanChat(m.text);
  return line ? { type: "chat", text: line } : undefined;
}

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
): JoinMessage {
  return {
    type: "join",
    version: PROTOCOL_VERSION,
    name,
    ...(token === undefined ? {} : { token }),
    ...(takeover ? { takeover } : {}),
    ...(heroClass === undefined ? {} : { heroClass }),
    ...(color === undefined ? {} : { color }),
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
  const command = ADMIN_COMMANDS.find((c) => c === m?.command);
  if (m?.type !== "admin" || !command) return undefined;
  if (!["remove", "mute", "unmute"].includes(command)) return { type: "admin", command };
  return Number.isInteger(m.slot) ? { type: "admin", command, slot: m.slot as number } : undefined;
}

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
  if (m.type === "floor") {
    const { seed, level, open, broken, traps, drops, gold, camp, holiday } = m;
    if (!Number.isInteger(seed) || !ints(open) || !ints(broken)) return undefined;
    if (!Number.isInteger(level) || (level as number) < 0) return undefined;
    if (!rows(traps, 2) || !rows(drops, 6)) return undefined;
    if (![gold, camp].every(Number.isInteger)) return undefined;
    if (holiday !== "" && !isHoliday(holiday)) return undefined;
    const shop = shopOf(m.shop);
    if (!shop) return undefined;
    return {
      type: "floor",
      seed: seed as number,
      level: level as number,
      open,
      broken,
      traps: traps as [number, number][],
      drops: drops as DropRow[],
      gold: gold as number,
      camp: camp as number,
      shop,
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
    if (!ints(boons) || !ints(offer) || !ints(gear, 3) || !ints([picked, speed])) return undefined;
    if (typeof resource !== "number" || typeof stealthUntil !== "number") return undefined;
    if (typeof windUntil !== "number") return undefined;
    if (!Array.isArray(ready) || ready.length !== 5) return undefined;
    if (!ready.every((tick) => typeof tick === "number")) return undefined;
    return {
      type: "self",
      resource,
      ready: ready as SelfState["ready"],
      stealthUntil,
      windUntil,
      boons,
      offer,
      picked: picked as number,
      gear,
      speed: speed as number,
    };
  }
  if (m.type === "party") {
    if (!rows(m.heroes, 2)) return undefined;
    return { type: "party", heroes: m.heroes as PartyRow[] };
  }
  if (m.type === "summary") {
    const { won, floor, bosses, seconds, beaten, revives, awards } = m;
    const numbers = [floor, bosses, seconds, beaten, revives];
    if (typeof won !== "boolean" || !numbers.every(Number.isInteger)) return undefined;
    if (!rows(awards, 3)) return undefined;
    const reward = typeof m.reward === "string" ? { reward: cleanReward(m.reward) } : {};
    return { type: "summary", won, floor, bosses, seconds, beaten, revives, awards, ...reward } as {
      type: "summary";
    } & RunSummary;
  }
  if (m.type === "reward") {
    return typeof m.text === "string" ? { type: "reward", text: cleanReward(m.text) } : undefined;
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
  if (m.type === "hall") {
    const { puzzle, round, until, done, need, plates, embers, hands } = m;
    if (!ints([puzzle, round, until, done, need]) || !ints(hands)) return undefined;
    if (!rows(plates, 3) || !rows(embers, 3)) return undefined;
    return { type: "hall", puzzle, round, until, done, need, plates, embers, hands } as {
      type: "hall";
    } & HallState;
  }
  const { locked, decorations } = m;
  if (m.type === "state" && typeof locked === "boolean" && typeof decorations === "boolean") {
    const phase = (["lobby", "running", "paused", "over", "ended"] as const).find(
      (p) => p === m.phase,
    );
    return phase ? { type: "state", phase, locked, decorations } : undefined;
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
      const [away, muted] = [p.away === true, p.muted === true];
      players.push({ slot: slot as number, name, away, color, muted });
    }
    return { type: "roster", players };
  }
  return undefined;
}
