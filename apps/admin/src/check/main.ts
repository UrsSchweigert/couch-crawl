/**
 * The connection test for the team lead and their colleagues (#124). It begins with a click and shows
 * everything on the page: the result is neither sent nor stored. The part with the game server runs
 * only for somebody signed in with a session or a request.
 */
import type { CheckState } from "@couch-crawl/protocol";
import { AccountApi, ApiError } from "../account/api";
import { byId, element, storedToken } from "../account/ui";
import { NEW_SITE, accountServer, gameServer, isHosted } from "../config";
import {
  WAY_NAMES,
  answer,
  hasLines,
  itText,
  meaning,
  whyNot,
  type Found,
  type Hosts,
} from "./answers";
import { lookHere } from "./here";
import { Line, healthOf, waitForServer, whyBroken } from "./server";

/** The folder with the game's page: beside this one on the site, the game's own server otherwise. */
const GAME = isHosted()
  ? new URL("../play/", window.location.href).href
  : `http://${window.location.hostname}:${import.meta.env.VITE_GAME_PORT || 5173}/`;
const SERVER = gameServer();
const SERVICE = accountServer();
const hostOf = (url: string): string => new URL(url).hostname;
const HOSTS: Hosts = {
  site: window.location.hostname,
  game: hostOf(SERVER.http),
  // Voice has these names wherever the page was opened (infra/aws/server/voice.sh).
  voice: `game.${NEW_SITE}`,
  relay: `voice.${NEW_SITE}`,
  account: hostOf(SERVICE),
};
const COPIED_MS = 3000;
const SECOND_TRY_MS = 3000;

const api = new AccountApi(SERVICE, storedToken);
const start = byId<HTMLButtonElement>("start");
const again = byId<HTMLButtonElement>("again");
let state: CheckState | "signed-out" | "offline" = "signed-out";
let found: Found | undefined;
let tested = new Date();
/** What the page that measures the game has said. */
let frames = "";

async function askState(): Promise<void> {
  if (!storedToken()) state = "signed-out";
  else {
    try {
      state = await api.checkState();
    } catch (error) {
      const out = error instanceof ApiError && error.reason === "signed-out";
      state = out ? "signed-out" : "offline";
    }
  }
}

const canUseServer = (): boolean => typeof state === "object" && !state.why;

function showScope(): void {
  const left = typeof state === "object" ? state.left : 0;
  const words =
    whyNot(state) ??
    "The test starts our game server, which sleeps while nobody plays: it takes three to six minutes. " +
      `You can make ${left === 1 ? "one more test" : `${left} more tests`} today.`;
  const now =
    "This page now tests the browser, the computer and the download: about half a minute.";
  byId("scope").textContent = canUseServer() ? words : `${now} ${words}`;
  byId("again-note").textContent = words;
}

function doing(words: string, patience = "", share?: number): void {
  const title = byId("doing");
  if (title.textContent !== words) title.textContent = words;
  const note = byId("patience");
  if (note.textContent !== patience) note.textContent = patience;
  const bar = byId<HTMLProgressElement>("share");
  if (share === undefined) bar.removeAttribute("value");
  else bar.value = share;
}

function showLines(): void {
  const list = byId("lines");
  list.hidden = !found;
  if (!found) return;
  list.replaceChildren(
    ...hasLines(found).map(({ name, says, tone }) => {
      const row = element("div");
      row.append(element("dt", name), element("dd", says, tone));
      return row;
    }),
  );
}

function showIt(): void {
  if (found) byId<HTMLTextAreaElement>("it-text").value = itText(found, HOSTS, tested, frames);
}

/** The game server, the WebSocket and the three ways of the sound. */
async function withServer(now: Found): Promise<void> {
  doing(
    "Starting our game server",
    "It sleeps while nobody plays. This takes two to four minutes.",
  );
  let ticket: string;
  try {
    ({ ticket } = await api.startCheck());
  } catch (error) {
    const reason = error instanceof ApiError ? error.reason : "";
    if (reason === "no-session" || reason === "checks-used" || reason === "signed-out") return;
    now.game = { is: "unknown" };
    return;
  }
  const ask = {
    health: () => healthOf(SERVER.http),
    up: async () => (await api.checkUp(ticket)).up,
  };
  const waited = await waitForServer(ask);
  if (waited !== "up") {
    now.game = waited === "blocked" ? { is: "blocked", web: false } : { is: waited };
    return;
  }
  doing("Testing the connection to the game", "Twenty seconds.", 0);
  // A second try: one lost connection is not a blocked one.
  let line = await Line.open(SERVER.ws, ticket);
  if (!line) {
    await new Promise((done) => setTimeout(done, SECOND_TRY_MS));
    line = await Line.open(SERVER.ws, ticket);
  }
  if (typeof line === "string") {
    now.game = { is: line };
    return;
  }
  if (!line) {
    const there = await ask.health();
    now.game = there ? { is: "blocked", web: true } : { is: await whyBroken(ask) };
    return;
  }
  try {
    const game = await line.roundTrips((share) =>
      doing("Testing the connection to the game", "Twenty seconds.", share),
    );
    now.game = game.is === "works" ? game : { is: await whyBroken(ask) };
    showLines();
    if (game.is !== "works" || !now.here.webrtc) return;
    doing("Testing voice", "No microphone is needed.");
    // Loaded only now: most who open this page never need it.
    const { tryVoice } = await import("./voice");
    now.voice = await line.voice(tryVoice, (way) =>
      way === "waiting"
        ? doing("Waiting for voice chat", "It starts after the game: up to three minutes.")
        : doing(`Testing ${WAY_NAMES[way].toLowerCase()}`, "No microphone is needed."),
    );
  } catch {
    // The library did not load, for one. What is known of the game stays.
    now.voice ??= { is: "untried", ways: {} };
  } finally {
    line.close();
  }
}

async function run(): Promise<void> {
  for (const id of ["before", "result", "frames", "it", "after"]) byId(id).hidden = true;
  byId("running").hidden = false;
  found = undefined;
  showLines();
  doing("Testing this computer", "The browser, the graphics and the download.");
  // Asked for by the click, whatever is said meanwhile.
  const server = canUseServer();
  const now: Found = { here: await lookHere(GAME, SERVICE) };
  found = now;
  showLines();
  // In an old browser it would tell nothing, and take one of the day's tests.
  if (server && !now.here.old) await withServer(now);
  tested = new Date();
  byId("running").hidden = true;
  const { words, tone } = answer(now);
  const title = byId("answer");
  title.textContent = words;
  title.className = tone;
  byId("meaning").replaceChildren(...meaning(now).map((text) => element("p", text)));
  showLines();
  showIt();
  for (const id of ["result", "it", "after"]) byId(id).hidden = false;
  // A phone does not play, and what cannot be drawn cannot be measured.
  byId("frames").hidden = now.here.phone || now.here.old || now.here.missing.length > 0;
  byId("result").focus();
  await askState();
  showScope();
}

function copyButton(id: string, text: () => string): void {
  const button = byId(id);
  const words = button.textContent;
  button.onclick = async () => {
    try {
      await navigator.clipboard.writeText(text());
      button.textContent = "Copied";
    } catch {
      // Forbidden by the browser or the company.
      if (id === "copy") byId<HTMLTextAreaElement>("it-text").select();
      button.textContent = id === "copy" ? "Press Ctrl+C to copy" : text();
    }
    setTimeout(() => (button.textContent = words), COPIED_MS);
  };
}

copyButton("copy", () => byId<HTMLTextAreaElement>("it-text").value);
copyButton("copy-link", () => window.location.href.split(/[?#]/)[0]!);
byId("measure").onclick = () => void window.open(`${GAME}?measure`, "cc-measure");
window.addEventListener("message", ({ origin, data }) => {
  const said = (data as { measured?: unknown } | null)?.measured;
  if (origin !== new URL(GAME).origin || typeof said !== "string") return;
  frames = said.slice(0, 100);
  byId("frames-said").textContent = `${frames}.`;
  byId("measure").textContent = "Measure again";
  showIt();
});
for (const button of [start, again]) button.onclick = () => void run();
void askState().then(() => {
  showScope();
  start.disabled = false;
});
