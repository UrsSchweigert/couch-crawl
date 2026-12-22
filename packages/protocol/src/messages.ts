/** Reliable messages between the game server and its peers, sent as JSON text. */
import { PROTOCOL_VERSION } from "./version";

export const MAX_NAME_LENGTH = 16;

export interface RosterEntry {
  slot: number;
  name: string;
  /** Disconnected; the hero is on autopilot. */
  away: boolean;
}

export type ServerMessage =
  /** Sent once to a player who got a hero. The token lets the same browser take it up again. */
  | { type: "welcome"; code: string; slot: number; token: string }
  /** Sent to everyone when somebody joins, drops or leaves. */
  | { type: "roster"; players: RosterEntry[] }
  /** All 10 hero slots are taken. */
  | { type: "full" }
  /** The client speaks another protocol version and must reload. */
  | { type: "outdated" };

export interface JoinMessage {
  type: "join";
  version: number;
  name: string;
  /** From an earlier welcome of this session. */
  token?: string;
  /** No open tab owns the token, so it may replace a connection still using it. */
  takeover?: boolean;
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

export function encodeMessage(message: ServerMessage | JoinMessage): string {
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
  };
}

export function joinMessage(name: string, token?: string, takeover?: boolean): JoinMessage {
  return {
    type: "join",
    version: PROTOCOL_VERSION,
    name,
    ...(token === undefined ? {} : { token }),
    ...(takeover ? { takeover } : {}),
  };
}

/** Returns undefined for anything that is not a well-formed server message. */
export function decodeServerMessage(text: string): ServerMessage | undefined {
  const m = parseObject(text);
  if (!m) return undefined;
  if (m.type === "full" || m.type === "outdated") return { type: m.type };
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
      players.push({ slot: p.slot as number, name: p.name, away: p.away === true });
    }
    return { type: "roster", players };
  }
  return undefined;
}
