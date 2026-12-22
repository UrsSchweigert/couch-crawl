/**
 * The controls as DOM, the same on the admin page and beside the game. Player names go in as
 * text, never as HTML. Ending, restarting and removing take a second tap.
 */
import { PLAYER_COLORS, webSocketTransport, type AdminCommand } from "@couch-crawl/protocol";
import { AdminClient } from "./client";

export const SERVER_PORT = 8787;
const RECONNECT_MS = 2000;
/** A forgotten first tap must not fire much later. */
const CONFIRM_MS = 4000;
/** After this many connections that never got an answer, the session is taken to be gone. */
const MAX_UNANSWERED = 3;

/** Where the server and the invite link's game page are, seen from this page. */
export const serverHost = (): string => `${window.location.hostname}:${SERVER_PORT}`;

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  text = "",
  className = "",
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.textContent = text;
  node.className = className;
  return node;
}

/** Connects to a session as its owner and keeps `root` showing its controls. */
export function mountControls(root: HTMLElement, code: string, key: string, link: string): void {
  let client: AdminClient;
  /** The action waiting for its second tap. */
  let armed = "";
  let disarm: ReturnType<typeof setTimeout> | undefined;
  let unanswered = 0;
  // Kept across updates, so the link stays selected.
  const header = element("p");
  const invite = element("input");
  invite.readOnly = true;
  invite.value = link;
  invite.onfocus = () => invite.select();
  const body = element("div");
  root.replaceChildren(header, invite, body);

  function button(label: string, command: AdminCommand, slot?: number, confirm = false) {
    // The name too: the slot may have passed to somebody else since the first tap.
    const who = client.roster.find((p) => p.slot === slot)?.name ?? "";
    const id = `${command}:${slot ?? ""}:${who}`;
    const node = element("button", armed === id ? `Confirm: ${label.toLowerCase()}` : label);
    node.type = "button";
    node.onclick = () => {
      // Space and Enter must go back to playing, not press the button again.
      node.blur();
      clearTimeout(disarm);
      if (confirm && armed !== id) {
        armed = id;
        disarm = setTimeout(() => {
          armed = "";
          render();
        }, CONFIRM_MS);
      } else {
        armed = "";
        client.send(command, slot);
      }
      render();
    };
    return node;
  }

  function render(): void {
    const { status, phase, locked, roster } = client;
    const words = {
      lobby: "In the lobby",
      running: "Running",
      paused: "Paused",
      over: "Run over: everyone is down",
      ended: "Ended",
    };
    const minutes = Math.ceil(((client.endsAt ?? Infinity) - Date.now()) / 60_000);
    const ending = phase !== "ended" && minutes <= 10 ? ` · ends in ${minutes} min` : "";
    header.textContent =
      status === "ready"
        ? `${words[phase]}${locked ? " · locked" : ""}${ending}`
        : status === "denied"
          ? "This browser may not control the session."
          : unanswered >= MAX_UNANSWERED
            ? "This session no longer exists."
            : "Connecting to the server…";
    body.replaceChildren();
    if (status !== "ready" || phase === "ended") return;

    const run = element("div", "", "row");
    if (phase === "lobby") run.append(button("Start", "start"));
    if (phase === "running") run.append(button("Pause", "pause"));
    if (phase === "paused") run.append(button("Resume", "resume"));
    if (phase !== "lobby") run.append(button("Restart", "restart", undefined, true));
    run.append(locked ? button("Unlock", "unlock") : button("Lock", "lock"));
    run.append(button("End session", "end", undefined, true));

    const list = element("ul");
    for (const player of roster) {
      const item = element("li");
      const dot = element("span", "●");
      dot.style.color = `#${(PLAYER_COLORS[player.slot] ?? 0xffffff).toString(16).padStart(6, "0")}`;
      const name = element("span", `${player.name}${player.away ? " (away)" : ""}`, "name");
      item.append(dot, name, button("Remove", "remove", player.slot, true));
      list.append(item);
    }
    body.append(run, element("p", `${roster.length} of ${PLAYER_COLORS.length} players`), list);
  }

  function open(): void {
    const socket = new WebSocket(`ws://${serverHost()}/s/${encodeURIComponent(code)}?role=admin`);
    client = new AdminClient(webSocketTransport(socket, "admin"), key);
    client.onChange = () => {
      if (client.status === "ready") unanswered = 0;
      // The session goes on without the controls; come back when the network does.
      else if (client.status === "disconnected") {
        if (++unanswered < MAX_UNANSWERED) setTimeout(open, RECONNECT_MS);
      }
      render();
    };
    render();
  }
  open();
  // The minutes left change without any message.
  setInterval(() => {
    if (client.endsAt !== undefined) render();
  }, 30_000);
}
