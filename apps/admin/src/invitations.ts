/**
 * Invitation mails: the team lead enters names and addresses, the server sends. They are kept
 * nowhere, also not in this browser: they are gone when the page is closed.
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

/** The server waits for ten mails, one after the other. */
const REQUEST_MS = 60_000;

export async function sendInvitations(options: {
  /** The server's HTTP origin. */
  server: string;
  code: string;
  key?: string | undefined;
  from: string;
  players: Invitee[];
  fetch?: typeof fetch;
}): Promise<InviteAnswer> {
  const { server, code, key, from, players } = options;
  const request = options.fetch ?? ((input, init) => fetch(input, init));
  const lost = "No answer from the server. Some mails may have been sent. Is the session still on?";
  let response: Response;
  try {
    response = await request(`${server}/sessions/${encodeURIComponent(code)}/invitations`, {
      method: "POST",
      headers: key ? { "X-Create-Key": key } : {},
      body: JSON.stringify({ from, players }),
      signal: AbortSignal.timeout(REQUEST_MS),
    });
  } catch {
    return { problem: lost };
  }
  const answer = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  const { results } = answer;
  if (response.status === 403) return { problem: "The key for creating sessions is not right." };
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
  return { problem: lost };
}

const WORDS: Record<InviteOutcome, string> = {
  sent: "sent",
  refused: "refused by the mail service",
  failed: "not sent, try again later",
  unsure: "no answer: it may have been sent",
  off: "not sent: this server sends no mail",
};

const lines = (players: Invitee[]): string =>
  players.map(({ name, address }) => `${name}, ${address}\n`).join("");

/** Everything entered is shown as text, never as HTML. */
export function mountInvitations(
  root: HTMLElement,
  send: (from: string, players: Invitee[]) => Promise<InviteAnswer>,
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
  root.replaceChildren(
    element("h2", "Invite by email"),
    element(
      "p",
      "Each player gets a description of the game and the link, and you tell them when to join. " +
        "Send it shortly before you play: the link stops working when nobody has played for 30 minutes.",
    ),
    form,
    status,
    element("p", "Names and addresses are used for the mails and not kept."),
  );

  const say = (...rows: string[]): void =>
    status.replaceChildren(...rows.map((r) => element("p", r)));

  form.onsubmit = async (event) => {
    event.preventDefault();
    const from = inviteName(lead.value);
    const { players, problems } = parseInvitees(list.value);
    if (!from) problems.unshift("Enter your name: letters and spaces.");
    else if (players.length === 0 && problems.length === 0) problems.push("Enter a player.");
    if (!from || problems.length > 0) return say(...problems);
    button.disabled = list.readOnly = true;
    say("Sending…");
    const answer = await send(from, players);
    button.disabled = list.readOnly = false;
    if ("problem" in answer) return say(answer.problem);
    const { results } = answer;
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
