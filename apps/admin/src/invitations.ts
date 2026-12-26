/**
 * Invitation mails: the team lead enters names and addresses, the server sends and keeps none of
 * them. Whom a mail went to is kept in this browser, for the session of that link, so that it can
 * be sent again.
 */
import {
  INVITE_OUTCOMES,
  MAX_INVITATIONS,
  MAX_INVITE_NAME,
  inviteName,
  parseInvitees,
  type InviteOutcome,
  type Invitee,
} from "@couch-crawl/protocol";

export type InviteAnswer = { results: InviteOutcome[] } | { problem: string };

const LOST = "No answer from the server. Some mails may have been sent. Is the session still on?";

/** The server waits for ten mails, one after the other. */
const REQUEST_MS = 60_000;

export async function sendInvitations(options: {
  /** The server's HTTP origin. */
  server: string;
  code: string;
  /** The owner's key for creating sessions, on the page that makes them. */
  key?: string | undefined;
  /** Or the key of the controls of a booked session. */
  adminKey?: string | undefined;
  from: string;
  players: Invitee[];
  fetch?: typeof fetch;
}): Promise<InviteAnswer> {
  const { server, code, key, adminKey, from, players } = options;
  const request = options.fetch ?? ((input, init) => fetch(input, init));
  let response: Response;
  try {
    response = await request(`${server}/sessions/${encodeURIComponent(code)}/invitations`, {
      method: "POST",
      headers: {
        ...(key ? { "X-Create-Key": key } : {}),
        ...(adminKey ? { "X-Admin-Key": adminKey } : {}),
      },
      body: JSON.stringify({ from, players }),
      signal: AbortSignal.timeout(REQUEST_MS),
    });
  } catch {
    return { problem: LOST };
  }
  const answer = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  const { results } = answer;
  if (response.status === 403) {
    return {
      problem: adminKey
        ? "The server does not take this session's controls. Reload this page and try again."
        : "The key for creating sessions is not right. Leave the controls to change it.",
    };
  }
  if (response.status === 404) return { problem: "This session no longer exists." };
  if (response.status === 400) return { problem: "The server did not accept these entries." };
  if (response.status === 429) {
    const left = Math.max(0, Number(answer.left) || 0);
    const when = answer.per === "day" ? "today" : "for this session";
    return { problem: `Nothing sent. Only ${left} more mails are possible ${when}.` };
  }
  const known = (o: unknown): boolean => INVITE_OUTCOMES.includes(o as InviteOutcome);
  if (Array.isArray(results) && results.length === players.length && results.every(known)) {
    return { results: results as InviteOutcome[] };
  }
  return { problem: LOST };
}

const WORDS: Record<InviteOutcome, string> = {
  sent: "sent",
  refused: "refused by the mail service",
  failed: "not sent, try again later",
  unsure: "no answer: it may have been sent",
  off: "not sent: this server sends no mail",
};

const INVITED_KEY = "cc.lead.invited";

export interface Invited {
  /** The session whose link they were sent. */
  code: string;
  from: string;
  players: Invitee[];
}

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** Those invited to this session. A list of another session is thrown away. */
export function loadInvited(store: Store, code: string): Invited {
  try {
    const kept = JSON.parse(store.getItem(INVITED_KEY) ?? "null") as Invited | null;
    if (kept?.code === code && Array.isArray(kept.players)) return kept;
  } catch {
    // Unreadable: as good as none.
  }
  store.removeItem(INVITED_KEY);
  return { code, from: "", players: [] };
}

/** Adds those a mail may have reached; one address stands once, with the newest name. */
export function keepInvited(
  store: Store,
  invited: Invited,
  from: string,
  players: Invitee[],
  results: InviteOutcome[],
): Invited {
  const reached = players.filter((_, i) => results[i] === "sent" || results[i] === "unsure");
  if (reached.length === 0) return invited;
  const same = (a: Invitee, b: Invitee) => a.address.toLowerCase() === b.address.toLowerCase();
  const others = invited.players.filter((old) => !reached.some((p) => same(p, old)));
  const next = { code: invited.code, from, players: [...others, ...reached] };
  store.setItem(INVITED_KEY, JSON.stringify(next));
  return next;
}

export const forgetInvited = (store: Store): void => store.removeItem(INVITED_KEY);

/** The server takes so many in one request. */
export async function resend(
  send: (from: string, players: Invitee[]) => Promise<InviteAnswer>,
  from: string,
  players: Invitee[],
): Promise<string> {
  let sent = 0;
  for (let i = 0; i < players.length; i += MAX_INVITATIONS) {
    const batch = players.slice(i, i + MAX_INVITATIONS);
    const answer = await send(from, batch);
    const before = sent > 0 ? `Sent again to ${sent}. ` : "";
    if ("problem" in answer) return before + answer.problem;
    sent += answer.results.filter((outcome) => outcome === "sent").length;
    const failed = answer.results.findIndex((outcome) => outcome !== "sent");
    if (failed >= 0) {
      return `Sent again to ${sent}. ${batch[failed]!.name}: ${WORDS[answer.results[failed]!]}.`;
    }
  }
  return players.length === 1 ? `Sent again to ${players[0]!.name}.` : `Sent again to all ${sent}.`;
}

const lines = (players: Invitee[]): string =>
  players.map(({ name, address }) => `${name}, ${address}\n`).join("");

/** When to send, for a session made on the spot. */
const UNBOOKED =
  "Send it shortly before you play: the link stops working when nobody has played for 30 minutes.";

/** Everything entered is shown as text, never as HTML. */
export function mountInvitations(
  root: HTMLElement,
  send: (from: string, players: Invitee[]) => Promise<InviteAnswer>,
  code: string,
  store: Store = localStorage,
  /** How long the link of this session works. */
  lasts: string = UNBOOKED,
): void {
  const element = <K extends keyof HTMLElementTagNameMap>(tag: K, text = "") => {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
  };
  const form = element("form");
  const lead = element("input");
  lead.autocomplete = "name";
  lead.maxLength = MAX_INVITE_NAME;
  const leadLabel = element("label", "Your name, as the mail gives it");
  leadLabel.append(lead);
  const list = element("textarea");
  list.rows = 5;
  list.autocomplete = "off";
  list.spellcheck = false;
  list.placeholder = "Anna Berg, anna@example.com";
  const listLabel = element("label", `Players, one a line: name, email (up to ${MAX_INVITATIONS})`);
  listLabel.append(list);
  const button = element("button", "Send invitations");
  const status = element("div");
  status.setAttribute("role", "status");
  form.append(leadLabel, listLabel, button);
  let invited = loadInvited(store, code);
  lead.value = invited.from;
  const again = element("div");
  /** While mails are on their way nothing else is sent. */
  let busy = false;
  let armed: ReturnType<typeof setTimeout> | undefined;

  const working = (on: boolean): void => {
    busy = list.readOnly = on;
    button.disabled = on;
    for (const node of again.querySelectorAll("button")) node.disabled = on;
  };
  const sendAgain = async (players: Invitee[]): Promise<void> => {
    if (busy) return;
    working(true);
    say("Sending…");
    say(await resend(send, invited.from, players));
    working(false);
  };
  const showAgain = (): void => {
    // A new list asks for both taps anew.
    clearTimeout(armed);
    armed = undefined;
    const act = (text: string, click: () => void): HTMLButtonElement => {
      const node = element("button", text);
      node.type = "button";
      node.disabled = busy;
      node.onclick = click;
      return node;
    };
    again.replaceChildren();
    again.className = "again";
    if (invited.players.length === 0) return;
    const rows = element("ul");
    for (const player of invited.players) {
      const row = element("li");
      const who = element("span", `${player.name}, ${player.address}`);
      row.append(
        who,
        act("Resend link", () => void sendAgain([player])),
      );
      rows.append(row);
    }
    // To everybody takes a second tap.
    const all = act("Resend to all", () => {
      if (armed === undefined) {
        all.textContent = "Confirm: resend to all";
        armed = setTimeout(() => {
          armed = undefined;
          all.textContent = "Resend to all";
        }, 4000);
        return;
      }
      clearTimeout(armed);
      armed = undefined;
      all.textContent = "Resend to all";
      void sendAgain(invited.players);
    });
    const forget = act("Forget this list", () => {
      forgetInvited(store);
      invited = { code, from: "", players: [] };
      showAgain();
    });
    again.append(element("h3", "Invited"), rows, all, forget);
  };

  root.replaceChildren(
    element("h2", "Invite by email"),
    element(
      "p",
      "Each player gets a description of the game and a link of their own, which always leads to the " +
        `same seat. You tell them when to join. ${lasts}`,
    ),
    form,
    status,
    again,
    element(
      "p",
      "The server keeps no names or addresses. Each link carries the name and a number that the " +
        "server works out from the address. It keeps that number with the seat until the session " +
        "is over or the game server is started again. Whether you have muted or removed this link " +
        "it keeps until the booked time is over. With the shared link the same person can still join as a new player, " +
        "unless you switch it off. This browser keeps those you invited, to " +
        "send the same link again, until you forget them or create a new session.",
    ),
  );

  showAgain();
  const say = (...rows: string[]): void =>
    status.replaceChildren(...rows.map((r) => element("p", r)));

  form.onsubmit = async (event) => {
    event.preventDefault();
    const from = inviteName(lead.value);
    const { players, problems } = parseInvitees(list.value);
    if (!from) problems.unshift("Enter your name: letters and spaces.");
    else if (players.length === 0 && problems.length === 0) problems.push("Enter a player.");
    if (!from || problems.length > 0) return say(...problems);
    if (busy) return;
    working(true);
    say("Sending…");
    const answer = await send(from, players);
    working(false);
    if ("problem" in answer) {
      // They may have the mail: listed, so that the link can be sent again.
      if (answer.problem === LOST) {
        const unsure = players.map(() => "unsure" as const);
        invited = keepInvited(store, invited, from, players, unsure);
        showAgain();
      }
      return say(answer.problem);
    }
    const { results } = answer;
    invited = keepInvited(store, invited, from, players, results);
    showAgain();
    const shown = element("ul");
    shown.append(
      ...players.map((p, i) => element("li", `${p.name}, ${p.address}: ${WORDS[results[i]!]}`)),
    );
    // What was sent is gone from the field, so that nobody gets it twice.
    list.value = lines(players.filter((_, i) => results[i] !== "sent"));
    status.replaceChildren(shown);
    if (results.includes("sent")) {
      status.append(
        element(
          "p",
          "A mistyped address also shows as sent. Ask your team whether everybody got the mail.",
        ),
      );
    }
  };
}
