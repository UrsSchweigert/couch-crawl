/**
 * The admin page: a placeholder sign-in and a new session, or the controls of the session there is
 * (`session/screens.ts`). `?start` shows the first of the two although there is a session.
 */
import { MAX_PLAYERS } from "@couch-crawl/protocol";
import { gameServer, isHosted, startUrl } from "./config";
import { CreateError, createSession, type Owned } from "./create";
import { forgetInvited, sendInvitations, watchInvited } from "./invitations";
import { plaque } from "./look";
import { mountSession } from "./session/screens";

const EMAIL_KEY = "cc.lead.email";
const SESSION_KEY = "cc.lead.session";
const KEY_NAME = "cc.lead.createKey";
const GAME_PORT = 5173;

const byId = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const signIn = byId<HTMLFormElement>("sign-in");
const create = byId<HTMLButtonElement>("create");
const controls = byId("controls");
const keyField = byId("key-field");
const keyInput = byId<HTMLInputElement>("key");
const problem = byId("problem");

function stored(): Owned | undefined {
  try {
    const value = JSON.parse(localStorage.getItem(SESSION_KEY) ?? "null") as Owned | null;
    return value?.code && value.adminKey ? value : undefined;
  } catch {
    return undefined;
  }
}

function inviteLink(code: string): string {
  // Built for the web: one site, the game under /play/ and this page under /admin/.
  if (isHosted()) return new URL(`../play/?code=${code}`, window.location.href).href;
  return `${window.location.protocol}//${window.location.hostname}:${GAME_PORT}/?code=${code}`;
}

function show(): void {
  const email = localStorage.getItem(EMAIL_KEY);
  const owned = stored();
  signIn.hidden = email !== null;
  create.hidden = email === null;
  keyField.hidden = email === null || !isHosted();
  keyInput.value = localStorage.getItem(KEY_NAME) ?? "";
  create.textContent = owned ? "New session" : "Create session";
  const choosing = new URLSearchParams(window.location.search).has("start");
  const running = owned !== undefined && email !== null && !choosing;
  byId("start").hidden = running;
  controls.hidden = !running;
  if (owned && email !== null && choosing) {
    byId("open").replaceChildren(
      plaque("lantern", "Open the session", "Go to the controls", () =>
        window.location.assign("./"),
      ),
    );
  }
  if (!running) return;
  mountSession({
    root: controls,
    code: owned.code,
    key: owned.adminKey,
    link: inviteLink(owned.code),
    seats: MAX_PLAYERS,
    booked: false,
    about: "A session without a booking",
    leave: () => window.location.assign("?start"),
    invite: {
      send: (from, players) =>
        sendInvitations({
          server: gameServer().http,
          code: owned.code,
          key: isHosted() ? keyInput.value.trim() : undefined,
          from,
          players,
        }),
    },
  });
}

signIn.onsubmit = (event) => {
  event.preventDefault();
  // A stand-in until team lead accounts exist: kept in this browser, checked by nobody.
  localStorage.setItem(EMAIL_KEY, new FormData(signIn).get("email") as string);
  show();
};

// Also without a new session: the invitations of the one there is are sent with it.
keyInput.onchange = () => localStorage.setItem(KEY_NAME, keyInput.value.trim());

let confirming: ReturnType<typeof setTimeout> | undefined;

create.onclick = async () => {
  const key = keyInput.value.trim();
  if (isHosted() && !key) {
    problem.textContent = "Enter the key for creating sessions.";
    keyInput.focus();
    return;
  }
  // Replacing a session throws its admin key away, so that takes a second tap.
  if (stored() && confirming === undefined) {
    create.textContent = "Confirm: leave the current session";
    confirming = setTimeout(() => {
      confirming = undefined;
      create.textContent = "New session";
    }, 4000);
    return;
  }
  clearTimeout(confirming);
  problem.textContent = "";
  create.disabled = true;
  try {
    const owned = await createSession({
      server: gameServer().http,
      startUrl: startUrl(),
      key: isHosted() ? key : undefined,
      onStarting: () => {
        create.textContent = "Starting the server…";
        problem.textContent = "The server is starting. This takes 1 to 2 minutes.";
      },
    });
    localStorage.setItem(SESSION_KEY, JSON.stringify(owned));
    // They had the link of the session that is left now.
    forgetInvited(localStorage);
    if (isHosted()) localStorage.setItem(KEY_NAME, key);
    // Another page load drops the controls of the previous session with its connection.
    window.location.replace(window.location.pathname);
  } catch (error) {
    const wrongKey = error instanceof CreateError && error.reason === "wrong-key";
    problem.textContent = wrongKey ? "That key is not right." : "No game server reachable.";
    create.disabled = false;
    confirming = undefined;
    create.textContent = stored() ? "New session" : "Create session";
  }
};

// Accounts run only on this computer so far, or where the build names a service for them.
byId("account-link").hidden = isHosted() && !import.meta.env.VITE_ACCOUNT_URL;
watchInvited();
show();
