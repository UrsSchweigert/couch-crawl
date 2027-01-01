/**
 * The controls as one compact list, beside the game of a host or lead who plays: no pictures, small
 * and quick to load. The lead's own pages show the same with a screen for each thing
 * (`session/screens.ts`); what both do is in `parts.ts`. Player names go in as text, never as HTML.
 */
import {
  HOST_SLOT,
  MAX_PLAYERS,
  PLAYER_COLORS,
  type AdminCommand,
  type RosterEntry,
} from "@couch-crawl/protocol";
import { afterEnding, canReopen } from "./ending";
import { element } from "./look";
import { COME_BACK, connect, leadParts, type Press } from "./parts";
import { aboutRetry, progressView, retryWords, usedNow, voteLine } from "./progress";
import { seconds } from "./session/situation";

const stateOf = ({ away, bot }: RosterEntry): string => {
  const words = [away ? "away" : "", bot ? "a bot plays" : ""].filter(Boolean);
  return words.length > 0 ? ` (${words.join(", ")})` : "";
};

function button({ label, tap }: Press, title = ""): HTMLButtonElement {
  const node = element("button", label);
  node.type = "button";
  node.title = title;
  node.onclick = () => {
    // Space and Enter must go back to playing, not press the button again.
    node.blur();
    tap();
  };
  return node;
}

const row = (...inside: Node[]): HTMLElement => {
  const node = element("div", "", "row");
  node.append(...inside);
  return node;
};

/**
 * Connects to a session as its owner and keeps `root` showing its controls. Returns the way to send
 * a command from elsewhere on the page.
 */
export function mountControls(
  root: HTMLElement,
  code: string,
  key: string,
  link: string,
  /** How many the session lets in. */
  seats = MAX_PLAYERS,
  /** It was booked, so its end is the end of a booking. */
  booked = false,
): (command: AdminCommand) => void {
  /** The lead has asked for the end and has not said yet that it is meant. */
  let ending = false;
  // Kept across updates, so the link stays selected.
  const header = element("p");
  const invite = element("input");
  invite.readOnly = true;
  invite.value = link;
  invite.onfocus = () => invite.select();
  const sharing = element("div");
  const body = element("div");
  const pictures = element("div");
  // It shows nothing of how the party does. Drawn anew each second, it would lose clicks and focus.
  const lead = connect(
    code,
    key,
    () => render(),
    () => {},
  );
  const { once, command, linkSwitch, pictureSwitch, mercy, endWords, forms } = leadParts(
    lead,
    booked,
    () => render(),
  );
  const { reward, extras, website, quests } = forms;
  root.replaceChildren(header, invite, sharing, body, quests, reward, extras, website, pictures);

  const about = (text: string): HTMLElement => element("p", text, "about");

  function endQuestion(): HTMLElement {
    const words = endWords();
    const box = element("div", "", "ending");
    box.setAttribute("role", "alertdialog");
    box.setAttribute("aria-label", "End the session?");
    box.append(
      element("p", words.about),
      row(
        // No timeout as for a second tap: this is to be read.
        button(once("keep", words.keep, () => (ending = false))),
        button(
          once("end", words.end, () => {
            ending = false;
            lead.client.send("end");
          }),
        ),
      ),
    );
    return box;
  }

  function playerRow(player: RosterEntry): HTMLElement {
    const { slot } = player;
    const item = element("li");
    const dot = element("span", "●");
    const isHost = slot === HOST_SLOT;
    if (!isHost)
      dot.style.color = `#${(PLAYER_COLORS[player.color] ?? 0xffffff).toString(16).padStart(6, "0")}`;
    const name = element("span", `${player.name}${isHost ? " (host)" : stateOf(player)}`, "name");
    const acts = element("span", "", "acts");
    // The host has no hero.
    if (!isHost) {
      acts.append(
        player.bot
          ? button(command("Stop the bot", "unbot", slot), "Give them their hero back")
          : button(
              command("Let a bot play", "bot", slot),
              "For a break: a bot plays their hero until they press a key",
            ),
        button(command("Bring to party", "bring", slot), "Move their hero to the others"),
      );
    }
    // Of the chat and the voice; taken back as easily, so without a second tap.
    acts.append(
      player.muted
        ? button(command("Unmute", "unmute", slot), "Let them write and speak again")
        : button(command("Mute", "mute", slot), "No more chat or voice from them"),
      button(command("Remove", "remove", slot)),
    );
    item.append(dot, name, acts);
    return item;
  }

  function render(): void {
    const { client } = lead;
    const { status, phase, locked, roster, progress } = client;
    const words = {
      lobby: "In the lobby",
      running: "Running",
      paused: "Paused",
      over: "Run over",
      ended: "Ended",
    };
    const minutes = Math.ceil(((client.endsAt ?? Infinity) - Date.now()) / 60_000);
    const soon = phase !== "ended" && minutes <= 10 ? ` · ends in ${minutes} min` : "";
    header.textContent =
      status === "ready"
        ? `${words[phase]}${locked ? " · locked" : ""}${soon}`
        : status === "denied"
          ? "This browser may not control the session."
          : lead.moved
            ? "This session was moved to another time."
            : lead.gone && lead.early
              ? "This session is closed: cancelled, or its new time still has to be confirmed."
              : lead.over
                ? "This session is over."
                : lead.gone
                  ? "This session no longer exists."
                  : lead.silent
                    ? "The game server does not answer. It may be starting. Trying again…"
                    : "Connecting to the server…";
    body.replaceChildren();
    const over = status !== "ready" || phase === "ended";
    for (const part of [reward, extras, quests, sharing]) part.hidden = over;
    website.hidden = over || client.website === undefined;
    pictures.hidden = over || client.pictures === "none";
    const shared = linkSwitch();
    sharing.replaceChildren(row(button(shared.press)), about(shared.about));
    invite.disabled = status === "ready" && !client.shared;
    const taken = pictureSwitch();
    pictures.replaceChildren(row(button(taken.press)), about(taken.about));
    forms.update();
    if (status !== "ready") return;
    if (phase === "ended") {
      ending = false;
      body.append(element("p", afterEnding(client.endsAt, Date.now())));
      // The server opens an ended session again on this command.
      const again = once("again", "Open it again", () => client.send("restart"));
      if (canReopen(client.endsAt, Date.now())) body.append(button(again));
      return;
    }

    const run = row();
    if (phase === "lobby") run.append(button(command("Start", "start")));
    const { vote } = client.lead ?? {};
    const voting = phase === "over" && vote;
    if (phase === "running" || voting) run.append(button(command("Pause", "pause")));
    if (phase === "paused") run.append(button(command("Resume", "resume")));
    // For everybody: the players themselves cannot.
    if (progress?.intro) run.append(button(command("Skip the introduction", "skip")));
    const back = phase === "lobby" ? 0 : (progress?.retry ?? 0);
    if (back > 0) run.append(button(command(retryWords(back), "retry")));
    if (phase !== "lobby") run.append(button(command("New run", "restart")));
    run.append(button(locked ? command("Unlock", "unlock") : command("Lock", "lock")));
    if (!ending) run.append(button(once("ask", "End session", () => (ending = true))));

    const players = roster.filter(({ slot }) => slot !== HOST_SLOT).length;
    const list = element("ul");
    list.append(...roster.map(playerRow));
    const note = element("p", client.note);
    note.setAttribute("role", "status");
    body.append(run);
    if (back > 0) body.append(about(aboutRetry(back)));
    if (vote) {
      const left = `${seconds(vote.seconds)} left`;
      body.append(
        about(
          `Your players vote on two more floors and the Casting Hall, about 50 minutes: ` +
            `${voteLine(vote)}, ${left}.`,
        ),
      );
    }
    if (ending) body.append(endQuestion());
    if (progress) {
      const help = mercy();
      const act = button(help.press);
      act.disabled = !help.can;
      body.append(progressView(progress, usedNow(progress, Date.now())), row(act));
      body.append(about(help.about));
    }
    body.append(note, element("p", `${players} of ${seats} players`), list);
    if (client.shared && players > 0) {
      body.append(about(`${COME_BACK}To prevent that, switch it off above.`));
    }
  }

  return (name) => lead.client.send(name);
}
