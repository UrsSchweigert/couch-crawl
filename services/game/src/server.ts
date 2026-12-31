/**
 * The game server: creates sessions by code, accepts peers over WebSocket and runs every
 * session at the simulation's tick rate.
 *
 *   POST /sessions            -> 201 {"code": "...", "adminKey": "..."}
 *                                on a public server only with the header X-Create-Key (403)
 *   POST /sessions/<code>/invitations   {"from", "players": [{"name", "address"}]}
 *                                header X-Create-Key, or for a booked session X-Admin-Key with
 *                                the key of its controls; needed wherever mail is really sent
 *                                -> 200 {"results": ["sent", ...]}, 429 {"left": 0}
 *   GET  /sessions/<code>     -> 200 {"pictures": true, "personal": true} if it can be joined, with
 *                                whether pictures are taken in it and whether only personal links
 *                                let anybody new in, 200 {"ended": true} if joining only
 *                                shows how it ended, 200 {"start": "...", "opens": "..."} if it is
 *                                booked for later (`opens`: from when on it can be joined), 404 if
 *                                there is none, 503 if that cannot be found out
 *   POST /sessions/<code>/pictures   a JPEG, header X-Ticket: the server has asked this player for it
 *                                -> 204, 403 for a ticket that is not (or no longer) good, 400 if
 *                                it is no picture of the game
 *   POST /sessions/<code>/failures   the game could not start on this page (`stays.ts`), at most 2 KB
 *                                -> 204, also if it is not counted; 404 if the session is not open,
 *                                429 (nothing is read) if it has been told enough
 *   GET  /voice               -> 200 {"voice": true} where there is a media server
 *   GET  /health              -> 200 {"idleSeconds": 0, "players": 0, "upSeconds": 0,
 *                                "interrupted": 0, "mailsFailed": 0, "checks": true,
 *                                "empty": true, "release": "...", "protocol": 50}; how many
 *                                were playing when the server before this one went down, how many
 *                                invitations could not be sent since the start, whether there
 *                                is the connection test, whether a restart would disturb nobody
 *                                (no session is open and no test runs), and which program this is.
 *                                With a ticket for it (header X-Check, `checkTicket.ts`) also
 *                                "sessions": [{"code", "phase", "players", "host"}]: who is
 *                                connected to each, for the operator's overview
 *   WS   /s/<code>?role=client
 *   WS   /s/<code>?role=admin    then the admin key as the first message
 *   WS   /check                  the connection test (`checks.ts`), its ticket as the first message
 */
import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { createServer, type IncomingMessage } from "node:http";
import {
  CHECK_PATH,
  MAX_FAILURE_BYTES,
  MAX_PICTURE_BYTES,
  PROTOCOL_VERSION,
  TICKET_MS,
  browserOf,
  decodeInvitations,
  type Phase,
  type Pictures,
} from "@couch-crawl/protocol";
import {
  ALL_INTROS,
  FILMED,
  isFloor,
  PUZZLES,
  TICK_RATE,
  firstSeed,
  generateFloor,
} from "@couch-crawl/sim";
import { WebSocketServer } from "ws";
import type { Booked, BookingLookup } from "./bookings";
import { Checks } from "./checks";
import { isTicket, type TicketKind } from "./checkTicket";
import { DecisionStore } from "./decisions";
import { noMail, type InvitationSender } from "./invitations";
import {
  CODE_ALPHABET,
  CODE_LENGTH,
  INVITED_SESSION_MS,
  LOBBY_AWAKE_MS,
  MAILS_PER_SESSION,
  MAX_INVITATION_BYTES,
  type Plan,
} from "./limits";
import { Photographer, type PictureStore } from "./photographer";
import { readBody, readBytes } from "./readBody";
import { Presence } from "./presence";
import { RunStore } from "./runs";
import { Session } from "./session";
import { SessionSockets } from "./socketServer";
import { STALL_MS, VERSION } from "./stays";
import { Tally, TallyReport, type PlayedStore } from "./tally";
import { VOICE_SWEEP_MS, VoiceRoom, type MediaServer } from "./voice";

const invitationPath = new RegExp(`^/sessions/([${CODE_ALPHABET}]{${CODE_LENGTH}})/invitations$`);
const picturePath = new RegExp(`^/sessions/([${CODE_ALPHABET}]{${CODE_LENGTH}})/pictures$`);
const failurePath = new RegExp(`^/sessions/([${CODE_ALPHABET}]{${CODE_LENGTH}})/failures$`);
/** Anybody may send them: so many at a time, and no longer than this. */
const FAILURES_AT_ONCE = 20;
const FAILURE_MS = 3000;
const sessionPath = new RegExp(`^/sessions/([${CODE_ALPHABET}]{${CODE_LENGTH}})$`);
const MAX_SESSIONS = 100;
/** Ten players, the host, two sets of admin controls and two spares for reconnects. */
const MAX_PEERS = 15;
const MAX_MESSAGE_BYTES = 4096;
/** After a stall, at most this many ticks are caught up at once. */
const MAX_CATCH_UP_TICKS = 6;
/** systemd kills the server 30 s after it was told to stop (crawl-game.service). */
const LAST_WORDS_MS = 15_000;
/**
 * A server that was started for a connection test and for nothing else counts as idle for so much
 * longer: it is up for less than the half hour that the owner has allowed for a test (#124).
 */
export const CHECK_REST_MS = 10 * 60_000;
/** The machine is switched off from 1800 on (infra/aws/server/crawl-idle), but not under a test. */
export const CHECK_IDLE_MAX_S = 1799;
/**
 * Nor for want of players near a booked session: so long after each word of the account service, which
 * comes every 5 minutes, it says no more than this. Less than what that service takes for a server
 * gone to sleep (`IDLE_S` in its watch.ts).
 */
export const STAY_MS = 11 * 60_000;
export const STAY_IDLE_MAX_S = 1700;

export interface GameServerOptions {
  port?: number;
  host?: string;
  /** How long a session with nobody in it is kept. */
  emptySessionMs?: number;
  /** Time between pings; a peer that misses one is dropped. */
  heartbeatMs?: number;
  /** The plan of the sessions created here; a trial until there are credits to check. */
  plan?: Plan;
  /**
   * With a create key, `plan` is ignored: a `POST /sessions` carrying the key gets a team session,
   * and one without it nothing. Everybody else plays by a booked link, trials included (D19).
   */
  createKey?: string;
  /** Whether `POST /sessions?floor=N&puzzle=N&day=2027-02-06` may choose where and when it starts. */
  devFloors?: boolean;
  /** Sends the invitation mails; without it none are sent. */
  invitations?: InvitationSender;
  /** What booked links open (the account service); without it none do. */
  bookings?: BookingLookup;
  /** Takes how booked sessions are played, in counts; without it nothing is counted. */
  played?: PlayedStore;
  /** Where the pictures of booked sessions are kept; without it none are taken. */
  pictures?: (code: string) => PictureStore;
  /** Where mutes, removals and the switch of the shared link outlive a restart; else they do not. */
  decisionFile?: string | undefined;
  /**
   * The folder where the runs of booked sessions outlive a restart; without it they do not, and
   * nobody hears that the server went down while people played.
   */
  runFolder?: string | undefined;
  /** How often a booked session is checked for still being booked. */
  bookingCheckMs?: number;
  /** How long closing waits for what still has to be said elsewhere. */
  lastWordsMs?: number;
  /** For voice chat; without it there is none. */
  media?: MediaServer;
  /** Shared with the account service, which signs the tickets of connection tests; else there are none. */
  checkKey?: string | undefined;
  /** A tick later than this counts as a stall. */
  stallMs?: number;
  /** Milliseconds, for the idle time in `/health`. */
  now?: () => number;
}

/** One open session, as `/health` tells the account service. */
export interface SessionNow {
  code: string;
  phase: Phase;
  /** Connected right now, without the host. */
  players: number;
  host: boolean;
}

export interface GameServer {
  port: number;
  sessions: ReadonlyMap<string, Session>;
  close(): Promise<void>;
}

/** One that lets nobody in early opens at its start. */
const opensIn = (booking: Booked): number => booking.opensIn ?? booking.startsIn;

export async function startGameServer(options: GameServerOptions = {}): Promise<GameServer> {
  const emptySessionMs = options.emptySessionMs ?? 10 * 60 * 1000;
  const sessions = new Map<string, Session>();
  const sockets = new Map<string, SessionSockets>();
  const emptySince = new Map<string, number>();
  /** Booked sessions, with the end of their time in `performance.now` milliseconds. */
  const bookedUntil = new Map<string, number>();
  /** Ended after their start because the booking was gone. It can come back at another time. */
  const withdrawn = new Set<string>();
  /** Booked sessions that tell the account service how they are played. */
  const tallies = new Map<string, TallyReport>();
  /** Of sessions that are over: an "off" which the account service has not taken yet. */
  const unsettled = new Set<Photographer>();
  /** What the leads of booked sessions have decided. */
  const decisions = new DecisionStore(options.decisionFile);
  const runs = new RunStore(options.runFolder);
  const presence = new Presence(options.runFolder);
  /** Hashes of the admin keys of booked sessions: whoever was confirmed may send invitations. */
  const leadKeys = new Map<string, Buffer>();

  const now = options.now ?? (() => performance.now());
  /** Who has been in each session, and when somebody new last came (or it was made), by `now`. */
  const visitors = new Map<string, { tokens: Set<string>; latest: number }>();
  /** When a player was last connected, a team session was created, or the server started. */
  let lastBusy = now();
  const began = now();
  const unused = lastBusy;
  /** The account service has said that this server is up for a connection test only. */
  let onlyChecks = false;
  /** Until then it must not be switched off: a booked session is near or on. */
  let stayUntil = -Infinity;
  const { checkKey } = options;
  const isCheckTicket = (kind: TicketKind, given: unknown): boolean =>
    checkKey !== undefined && isTicket(checkKey, kind, given, Date.now());
  const connectionTests = new Checks({
    isTicket: (given) => isCheckTicket("check", given),
    media: options.media,
  });
  let mailsFailed = 0;
  /**
   * Players who keep the server awake. Everybody counts for a limited time only: a started session
   * and a booked one have an end, at which their players go; a lobby counts for `LOBBY_AWAKE_MS`.
   */
  const countPlayers = (): number => {
    let count = 0;
    for (const [code, { players, host, phase }] of sessions) {
      const seen = visitors.get(code)!;
      for (const { member } of host ? [...players.values(), host] : players.values()) {
        // Not who comes back: a forgotten tab does that by itself.
        if (!seen.tokens.has(member.token)) seen.latest = now();
        seen.tokens.add(member.token);
      }
      const waiting = phase === "lobby" && !bookedUntil.has(code);
      if (!waiting || now() - seen.latest < LOBBY_AWAKE_MS) count += players.size + (host ? 1 : 0);
    }
    return count;
  };
  const digest = (text: string): Buffer => createHash("sha256").update(text).digest();
  const isCreateKey = (given: unknown): boolean =>
    options.createKey !== undefined &&
    timingSafeEqual(digest(String(given)), digest(options.createKey));
  const isLeadKey = (code: string, given: unknown): boolean => {
    const key = leadKeys.get(code);
    return key !== undefined && timingSafeEqual(digest(String(given)), key);
  };
  /** How many invitation mails each session has asked for. */
  const invited = new Map<string, number>();

  /** Nothing of the request may get into a log or an answer: it holds names and addresses. */
  const invite = async (
    code: string,
    request: IncomingMessage,
  ): Promise<{ status: number; body: unknown }> => {
    // Without a key anybody could send, so then it has to be the sender that sends nothing.
    const allowed =
      isLeadKey(code, request.headers["x-admin-key"]) ||
      (options.createKey === undefined
        ? options.invitations === undefined
        : isCreateKey(request.headers["x-create-key"]));
    if (!allowed) return { status: 403, body: {} };
    const open = (): Session | undefined => {
      const session = sessions.get(code);
      return session?.phase === "ended" ? undefined : session;
    };
    if (!open()) return { status: 404, body: {} };
    const text = await readBody(request, MAX_INVITATION_BYTES);
    let asked: unknown;
    try {
      asked = JSON.parse(text ?? "");
    } catch {
      return { status: 400, body: {} };
    }
    const invitations = decodeInvitations(asked);
    if (!invitations) return { status: 400, body: {} };
    // Again: it may have closed while the request came in.
    const session = open();
    if (!session) return { status: 404, body: {} };
    const count = invitations.players.length;
    const before = invited.get(code) ?? 0;
    if (before + count > MAILS_PER_SESSION) {
      return { status: 429, body: { left: MAILS_PER_SESSION - before, per: "session" } };
    }
    invited.set(code, before + count);
    // The team is on its way, as after creating a session.
    lastBusy = now();
    const seats = invitations.players.map(({ address }) => session.seatFor(address));
    const result = await (options.invitations ?? noMail).send(code, invitations, seats);
    if ("results" in result) mailsFailed += result.results.filter((o) => o === "failed").length;
    // What was not sent does not count.
    const unsent =
      "left" in result
        ? count
        : result.results.filter((outcome) => outcome === "failed" || outcome === "off").length;
    if (invited.has(code)) invited.set(code, invited.get(code)! - unsent);
    if ("results" in result) return { status: 200, body: result };
    return { status: 429, body: { left: result.left, per: "day" } };
  };

  const newCode = (): string => {
    let code: string;
    do {
      code = Array.from(
        { length: CODE_LENGTH },
        () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)],
      ).join("");
    } while (sessions.has(code));
    return code;
  };

  const createSession = (
    plan: Plan,
    floor: number,
    puzzle: number,
    day?: string,
    /** A booked session comes with the code and the key of its booking. */
    booked: { code?: string; adminKey?: string; hostKey?: string | undefined } = {},
  ): { code: string; adminKey: string; hostKey?: string } => {
    const code = booked.code ?? newCode();
    const transport = new SessionSockets();
    sockets.set(code, transport);
    const makeToken = (): string => randomBytes(16).toString("hex");
    const adminKey = booked.adminKey ?? makeToken();
    const seed = firstSeed(randomInt(2 ** 20), floor);
    const room = generateFloor(seed, floor);
    const session = new Session(code, transport, seed, makeToken, adminKey, room);
    // To try out the host without a booking.
    session.hostKey = booked.hostKey ?? (options.devFloors ? makeToken() : undefined);
    session.spawnPacks = true;
    // To try out a boss whose film is not made yet.
    session.intros = options.devFloors ? ALL_INTROS : FILMED;
    session.plan = plan;
    session.puzzle = puzzle;
    session.now = () => performance.now();
    session.delayOf = (peer) => transport.delayOf(peer);
    session.today = () => day ?? new Date().toISOString().slice(0, 10);
    // Not the code alone: a later session may get the same one.
    if (options.media) {
      session.voice = new VoiceRoom(options.media, `cc-${code}-${makeToken().slice(0, 12)}`);
    }
    sessions.set(code, session);
    visitors.set(code, { tokens: new Set(), latest: now() });
    emptySince.set(code, performance.now());
    return { code, adminKey, ...(session.hostKey ? { hostKey: session.hostKey } : {}) };
  };

  /** Whether a link can be joined; a booked session is created by the first who asks once it is open. */
  const open = async (code: string): Promise<{ status: number; body: unknown }> => {
    if (withdrawn.has(code) && (await options.bookings?.(code))) closeSession(code);
    const there = sessions.get(code);
    const joinable = (): unknown => {
      const session = sessions.get(code);
      const pictures = session?.photographer?.state === "on";
      const personal = session?.shared === false;
      return { ...(pictures ? { pictures } : {}), ...(personal ? { personal } : {}) };
    };
    if (there) return { status: 200, body: there.phase === "ended" ? { ended: true } : joinable() };
    const booking = await options.bookings?.(code);
    if (!booking) {
      // Cancelled or deleted while this server was off.
      decisions.forget(code);
      runs.forget(code);
      return { status: 404, body: {} };
    }
    if (opensIn(booking) > 0) {
      const { start, opens = start } = booking;
      return { status: 200, body: { start, opens } };
    }
    // Another may have asked in the meantime.
    if (!sessions.has(code)) {
      if (sessions.size >= MAX_SESSIONS) return { status: 503, body: {} };
      const { plan, adminKey, hostKey } = booking;
      createSession(plan, 0, 0, undefined, { code, adminKey, hostKey });
      const until = performance.now() + booking.endsIn;
      const session = sessions.get(code)!;
      session.closeBy(until);
      if (booking.startsIn > 0) {
        session.holdUntil(performance.now() + booking.startsIn, booking.start);
      }
      session.decisions = decisions.of(code, Date.now() + booking.endsIn);
      // From before a restart, or before an error closed the session.
      const counted = runs.tallyOf(code);
      const saved = runs.take(code, Date.now() + booking.endsIn);
      try {
        if (saved) session.restore(saved);
      } catch {
        runs.drop(code);
      }
      session.onChange = () => runs.keep(code, session.saved, session.savedTally);
      if (options.pictures && booking.pictures !== "none") {
        const token = (): string => randomBytes(16).toString("hex");
        const on = booking.pictures === "on";
        session.photographer = new Photographer(options.pictures(code), token, now, on);
        session.photographer.onSwitched = () => session.sendState();
      }
      if (options.played) {
        session.tally = new Tally(TICK_RATE, counted);
        session.browserOf = (peer) => sockets.get(code)?.browserOf(peer) ?? "other";
        const report = new TallyReport(code, session.tally, options.played, now);
        tallies.set(code, report);
        // The lead may look at the result right away.
        session.onEnded = () => void report.tell(true, true);
      }
      bookedUntil.set(code, until);
      leadKeys.set(code, digest(booking.adminKey));
      // The team is on its way: the server must not stop before it arrives.
      lastBusy = now();
    }
    return { status: 200, body: joinable() };
  };

  /** From a player's browser: read only with a ticket, and never more than a picture's worth. */
  const takePicture = async (code: string, request: IncomingMessage): Promise<number> => {
    const photographer = sessions.get(code)?.photographer;
    if (!photographer) return 403;
    const received = await photographer.receive(request.headers["x-ticket"], () =>
      readBytes(request, MAX_PICTURE_BYTES, TICKET_MS),
    );
    if (received === "no-ticket") return 403;
    return received === "no-picture" ? 400 : 204;
  };

  let failuresRead = 0;
  /** From any browser: a page that cannot start the game has nothing to show who it is. */
  const takeFailure = async (code: string, request: IncomingMessage): Promise<number> => {
    const session = sessions.get(code);
    if (!session?.tally) return 404;
    if (!session.hearsStrangers(performance.now())) return 429;
    if (failuresRead >= FAILURES_AT_ONCE) return 503;
    failuresRead++;
    const bytes = await readBytes(request, MAX_FAILURE_BYTES, FAILURE_MS).finally(
      () => failuresRead--,
    );
    if (!bytes) return 400;
    const browser = browserOf(request.headers["user-agent"]);
    sessions.get(code)?.strangerFailed(Buffer.from(bytes).toString("utf8"), browser);
    return 204;
  };

  const http = createServer((request, response) => {
    // The game app is served from another origin. Nothing here uses cookies.
    response.setHeader("Access-Control-Allow-Origin", "*");
    const json = (status: number, body: unknown): void => {
      response.writeHead(status, {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      });
      response.end(JSON.stringify(body));
    };
    if (request.method === "OPTIONS") {
      response
        .writeHead(204, {
          "Access-Control-Allow-Methods": "GET, POST",
          "Access-Control-Allow-Headers": "X-Create-Key, X-Admin-Key, X-Ticket, Content-Type",
          "Access-Control-Max-Age": "600",
        })
        .end();
    } else if (request.method === "GET" && request.url === "/health") {
      const players = countPlayers();
      const said = request.headers["x-check"];
      if (isCheckTicket("rest", said)) onlyChecks = true;
      // A server that a test has started may be idle for half an hour just when a session begins.
      // Not `lastBusy`: the first start with voice (setup.sh) would take it for somebody's arrival, and
      // leave voice out.
      if (isCheckTicket("stay", said)) {
        onlyChecks = false;
        stayUntil = now() + STAY_MS;
      }
      const testing = connectionTests.running > 0;
      // Not while a test runs, and never once somebody has opened a session.
      const sooner = onlyChecks && lastBusy === unused && !testing ? CHECK_REST_MS : 0;
      const idle = players > 0 ? 0 : Math.max(0, now() - lastBusy + sooner);
      const most =
        now() < stayUntil ? STAY_IDLE_MAX_S : testing ? CHECK_IDLE_MAX_S : Number.MAX_SAFE_INTEGER;
      // Codes open sessions, so nobody but the account service is told them.
      const list = (): SessionNow[] =>
        [...sessions].map(([code, { phase, players, host }]) => ({
          ...{ code, phase, players: players.size, host: host !== undefined },
        }));
      json(200, {
        ...(isCheckTicket("look", said) ? { sessions: list() } : {}),
        idleSeconds: Math.min(Math.floor(idle / 1000), most),
        players,
        upSeconds: Math.floor((now() - began) / 1000),
        interrupted: presence.interrupted,
        mailsFailed,
        checks: checkKey !== undefined,
        empty: sessions.size === 0 && !testing,
        // Set by infra/aws/publish.sh.
        release: process.env.RELEASE ?? "",
        protocol: PROTOCOL_VERSION,
      });
    } else if (request.method === "GET" && request.url === "/voice") {
      json(200, { voice: options.media !== undefined });
    } else if (request.method === "POST" && request.url?.split("?")[0] === "/sessions") {
      const params = new URLSearchParams(request.url.split("?")[1]);
      const wanted = Number(params.get("floor"));
      const asked = Number(params.get("puzzle"));
      const puzzle = options.devFloors && asked >= 1 && asked <= PUZZLES ? Math.floor(asked) : 0;
      const floor = options.devFloors && isFloor(wanted) ? wanted : 0;
      const day = options.devFloors ? (params.get("day") ?? undefined) : undefined;
      const keyed = options.createKey !== undefined;
      if (keyed && !isCreateKey(request.headers["x-create-key"])) {
        response.writeHead(403).end();
        return;
      }
      if (sessions.size >= MAX_SESSIONS) {
        response.writeHead(503).end();
        return;
      }
      // The team is on its way: the server must not stop before it arrives.
      if (keyed) lastBusy = now();
      json(201, createSession(keyed ? "team" : (options.plan ?? "trial"), floor, puzzle, day));
    } else if (request.method === "GET" && sessionPath.test(request.url ?? "")) {
      open(sessionPath.exec(request.url ?? "")![1]!).then(
        ({ status, body }) => json(status, body),
        () => {
          // Without the error: it holds the address with the code.
          console.error("bookings: the account service could not be asked");
          json(503, {});
        },
      );
    } else if (request.method === "POST" && invitationPath.test(request.url ?? "")) {
      invite(invitationPath.exec(request.url ?? "")![1]!, request).then(
        ({ status, body }) => json(status, body),
        () => {
          console.error("invitations: a request failed");
          if (!response.headersSent) response.writeHead(500);
          response.end();
        },
      );
    } else if (request.method === "POST" && failurePath.test(request.url ?? "")) {
      void takeFailure(failurePath.exec(request.url ?? "")![1]!, request).then((status) => {
        // What was not read is not waited for.
        if (status !== 204) response.setHeader("Connection", "close");
        response.writeHead(status).end();
      });
    } else if (request.method === "POST" && picturePath.test(request.url ?? "")) {
      takePicture(picturePath.exec(request.url ?? "")![1]!, request)
        .catch(() => {
          console.error("pictures: one could not be kept");
          return 503;
        })
        .then((status) => {
          // What was not read is not waited for.
          if (status !== 204) response.setHeader("Connection", "close");
          response.writeHead(status).end();
        });
    } else {
      response.writeHead(404).end();
    }
  });

  const upgrades = new WebSocketServer({ noServer: true, maxPayload: MAX_MESSAGE_BYTES });
  http.on("upgrade", (request, socket, head) => {
    // Without a listener a reset connection would end the process.
    socket.on("error", () => socket.destroy());
    // Split by hand: `new URL` throws on some targets a client can send.
    const [path = "", query] = (request.url ?? "").split("?", 2);
    if (path === CHECK_PATH && checkKey !== undefined) {
      upgrades.handleUpgrade(request, socket, head, (webSocket) =>
        connectionTests.attach(webSocket),
      );
      return;
    }
    const code = path.startsWith("/s/") ? path.slice(3) : "";
    const role = new URLSearchParams(query).get("role");
    const transport = sockets.get(code);
    if (!transport || (role !== "client" && role !== "admin") || transport.peerCount >= MAX_PEERS) {
      socket.end("HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n", () => socket.destroy());
      return;
    }
    upgrades.handleUpgrade(request, socket, head, (webSocket) => {
      emptySince.delete(code);
      transport.attach(webSocket, role, browserOf(request.headers["user-agent"]));
    });
  });

  await new Promise<void>((resolve, reject) => {
    http.once("error", reject);
    http.listen(options.port ?? 8787, options.host ?? "127.0.0.1", resolve);
  });
  const keepOwed = (code: string): void => {
    const photographer = sessions.get(code)?.photographer;
    if (photographer?.owesOff) unsettled.add(photographer);
  };
  const closeSession = (code: string): void => {
    // What is kept stays as it is: who loses the connection now has not left.
    const session = sessions.get(code);
    if (session) session.onChange = undefined;
    sockets.get(code)?.close();
    sockets.delete(code);
    void sessions.get(code)?.voice?.close();
    keepOwed(code);
    void tallies.get(code)?.tell(true, true);
    tallies.delete(code);
    sessions.delete(code);
    visitors.delete(code);
    invited.delete(code);
    emptySince.delete(code);
    bookedUntil.delete(code);
    withdrawn.delete(code);
    leadKeys.delete(code);
  };

  const tellTallies = (): void => {
    for (const [code, report] of tallies) {
      const session = sessions.get(code);
      // First on the disk: after a crash no less is told than before it.
      session?.keepCounts();
      void report.tell(!session || session.phase !== "running" || session.players.size === 0);
    }
  };

  /**
   * A cancelled booking, or one of a deleted account, ends its session. Before the booked start there
   * is no end to be shown: it closes, and the link says why.
   */
  let checking = false;
  const checkBookings = async (): Promise<void> => {
    // One at a time: a slow look-up is shared, and the next check would take its answer for news.
    if (checking) return;
    checking = true;
    try {
      await checkAll();
    } finally {
      checking = false;
    }
  };
  const checkAll = async (): Promise<void> => {
    for (const photographer of [...unsettled]) {
      await photographer.settle();
      if (!photographer.owesOff) unsettled.delete(photographer);
    }
    // Also the sessions from before a restart that nobody has asked for again.
    for (const code of new Set([...bookedUntil.keys(), ...decisions.codes, ...runs.codes])) {
      try {
        const photographer = sessions.get(code)?.photographer;
        let found = true;
        let closed = false;
        const look = async (): Promise<Pictures | undefined> => {
          const booking = await options.bookings!(code);
          found = booking !== undefined;
          closed = booking !== undefined && opensIn(booking) > 0;
          return booking?.pictures;
        };
        await (photographer ? photographer.follow(look) : look());
        // Moved while the first were in it already: the link waits for the new time.
        if (closed && bookedUntil.has(code)) {
          closeSession(code);
          runs.forget(code);
        }
        if (found) continue;
      } catch {
        // Not to be found out now: the session goes on.
        continue;
      }
      // Nobody asks about this session again.
      const session = sessions.get(code);
      if (session?.early) closeSession(code);
      keepOwed(code);
      leadKeys.delete(code);
      decisions.forget(code);
      runs.forget(code);
      if (bookedUntil.delete(code)) {
        session?.cancel();
        withdrawn.add(code);
      }
    }
  };

  /** The program did nothing for so long: nobody was heard or told anything. */
  const noteStall = (ms: number): void => {
    const hit = [...sessions.values()].filter((session) => session.stalled()).length;
    if (hit > 0) console.error(`failure: stall, ${VERSION}, ${Math.round(ms)} ms`);
  };

  const tickMs = 1000 / TICK_RATE;
  let last = performance.now();
  let owed = 0;
  const stallMs = options.stallMs ?? STALL_MS;
  const loop = setInterval(() => {
    const time = performance.now();
    if (time - last >= stallMs) noteStall(time - last);
    owed = Math.min(owed + time - last, tickMs * MAX_CATCH_UP_TICKS);
    last = time;
    if (countPlayers() > 0) lastBusy = now();
    for (; owed >= tickMs; owed -= tickMs) {
      for (const [code, session] of sessions) {
        session.checkTime();
        if (!session.active) continue;
        try {
          session.tick();
        } catch (error) {
          // One broken world must not take the other sessions down.
          console.error("session closed after an error", error);
          closeSession(code);
        }
      }
    }
    for (const [code, transport] of sockets) {
      if (transport.peerCount > 0) continue;
      // A booked session is there for all of its time: a break loses nothing.
      if (time < (bookedUntil.get(code) ?? 0)) continue;
      const since = emptySince.get(code);
      if (since === undefined) emptySince.set(code, time);
      else {
        // The invited have the link in a mail, which the lead cannot take back.
        const kept = invited.has(code)
          ? Math.max(emptySessionMs, INVITED_SESSION_MS)
          : emptySessionMs;
        if (time - since >= kept) closeSession(code);
      }
    }
  }, 4);
  const pings = setInterval(() => {
    for (const transport of sockets.values()) transport.heartbeat();
  }, options.heartbeatMs ?? 5000);
  // Holds what the team lead has decided against a client that does not.
  const sweeps = setInterval(() => {
    for (const session of sessions.values()) void session.voice?.sweep();
  }, VOICE_SWEEP_MS);

  const checks = setInterval(() => {
    tellTallies();
    presence.keep(countPlayers());
    decisions.sweep();
    runs.sweep();
    void checkBookings();
  }, options.bookingCheckMs ?? 30_000);

  const address = http.address();

  return {
    port: typeof address === "object" && address ? address.port : 0,
    sessions,
    close: async () => {
      for (const session of sessions.values()) {
        // So that the next one does not take this one for fallen over.
        if (session.tally) session.tally.stays.stopping = true;
        session.keepCounts();
      }
      // Nobody is left talking in a session whose game is gone. What was counted would be lost.
      const lastWords = Promise.all([
        ...[...sessions.values()].map((session) => session.voice?.close()),
        ...[...tallies.values()].map((report) => report.tell(true, true)),
      ]);
      let given: ReturnType<typeof setTimeout> | undefined;
      const over = new Promise((late) => {
        given = setTimeout(late, options.lastWordsMs ?? LAST_WORDS_MS);
      });
      await Promise.race([lastWords, over]).finally(() => clearTimeout(given));
      await new Promise<void>((resolve) => {
        clearInterval(loop);
        clearInterval(pings);
        clearInterval(sweeps);
        clearInterval(checks);
        for (const session of sessions.values()) session.onChange = undefined;
        for (const transport of sockets.values()) transport.close();
        connectionTests.close();
        http.close(() => resolve());
        http.closeAllConnections();
      });
      await Promise.all([decisions.settled(), runs.settled()]);
    },
  };
}
