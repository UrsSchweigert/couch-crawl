/** The admin page: a placeholder sign-in, a new session, then its controls. */
import { mountControls, serverHost } from "./panel";

const EMAIL_KEY = "cc.lead.email";
const SESSION_KEY = "cc.lead.session";
const GAME_PORT = 5173;

interface Owned {
  code: string;
  adminKey: string;
}

const byId = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const signIn = byId<HTMLFormElement>("sign-in");
const create = byId<HTMLButtonElement>("create");
const controls = byId("controls");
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
  return `${window.location.protocol}//${window.location.hostname}:${GAME_PORT}/?code=${code}`;
}

function show(): void {
  const email = localStorage.getItem(EMAIL_KEY);
  const owned = stored();
  signIn.hidden = email !== null;
  create.hidden = email === null;
  create.textContent = owned ? "New session" : "Create session";
  if (owned && email !== null) {
    mountControls(controls, owned.code, owned.adminKey, inviteLink(owned.code));
  }
}

signIn.onsubmit = (event) => {
  event.preventDefault();
  // A stand-in until team lead accounts exist: kept in this browser, checked by nobody.
  localStorage.setItem(EMAIL_KEY, new FormData(signIn).get("email") as string);
  show();
};

let confirming: ReturnType<typeof setTimeout> | undefined;

create.onclick = async () => {
  // Replacing a session throws its admin key away, so that takes a second tap.
  if (stored() && confirming === undefined) {
    create.textContent = "Confirm: leave the current session";
    confirming = setTimeout(() => {
      confirming = undefined;
      create.textContent = "New session";
    }, 4000);
    return;
  }
  problem.textContent = "";
  try {
    const response = await fetch(`http://${serverHost()}/sessions`, { method: "POST" });
    if (!response.ok) throw new Error(String(response.status));
    localStorage.setItem(SESSION_KEY, JSON.stringify(await response.json()));
    // A reload drops the controls of the previous session with its connection.
    window.location.reload();
  } catch {
    problem.textContent = "No game server reachable.";
  }
};

show();
