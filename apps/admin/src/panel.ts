/**
 * The controls as DOM, the same on the admin page and beside the game. Player names go in as
 * text, never as HTML. Restarting and removing take a second tap; ending says first what it means.
 */
import {
  DEFAULT_REWARD,
  HOST_SLOT,
  MAX_PLAYERS,
  MAX_REWARD_LENGTH,
  cleanReward,
  PLAYER_COLORS,
  webSocketTransport,
  type AdminCommand,
  type RosterEntry,
} from "@couch-crawl/protocol";
import { AdminClient } from "./client";
import { gameServer } from "./config";
import { afterEnding, beforeEnding, canReopen } from "./ending";
import { aboutRetry, bossName, progressView, usedNow } from "./progress";
import { QUEST_CHOICES } from "./quests";

const RECONNECT_MS = 2000;
const SHARED_ON =
  "Anybody who has this link can join, also somebody you have muted or removed, as a new player. " +
  "An invitation by email has a link of its own for each person.";
const SHARED_OFF =
  "This link lets nobody new in, only the personal ones in the invitations by email do. Whoever " +
  "is in can come back until you end the session. If you play too, join first or invite yourself. " +
  "If the game server has to be started again, this link is on again, and nobody is muted or " +
  "removed any more: look here then.";
/** Beside the players, where the lead mutes and removes. */
const COME_BACK =
  "Whoever you mute or remove can come in again as a new player while the shared link is on. " +
  "To prevent that, switch it off above.";
const PICTURES_ON =
  "Pictures of the best fights are taken, without names, chat or voice. The players are told. " +
  "You find them on your account page. Off also deletes those of this session.";
/** A forgotten first tap must not fire much later. */
const CONFIRM_MS = 4000;
/** After this many connections that never got an answer, the session is taken to be gone. */
const MAX_UNANSWERED = 3;

const stateOf = ({ away, bot }: RosterEntry): string => {
  const words = [away ? "away" : "", bot ? "a bot plays" : ""].filter(Boolean);
  return words.length > 0 ? ` (${words.join(", ")})` : "";
};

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
  let client: AdminClient;
  /** The action waiting for its second tap. */
  let armed = "";
  /** The lead has asked for the end and has not said yet that it is meant. */
  let ending = false;
  let disarm: ReturnType<typeof setTimeout> | undefined;
  let unanswered = 0;
  // Kept across updates, so the link stays selected.
  const header = element("p");
  const invite = element("input");
  invite.readOnly = true;
  invite.value = link;
  invite.onfocus = () => invite.select();
  const sharing = element("div");
  const body = element("div");
  // Also kept, so that nothing typed is lost when somebody joins.
  const reward = element("form");
  const prize = element("input");
  prize.maxLength = MAX_REWARD_LENGTH;
  prize.placeholder = DEFAULT_REWARD;
  const label = element("label", "Special reward for beating the last boss");
  label.append(prize);
  const save = element("button", "Save reward");
  const saved = element("span");
  reward.append(label, save, saved);
  let told = 0;
  let sent: string | undefined;
  prize.oninput = () => (saved.textContent = "");
  reward.onsubmit = (event) => {
    event.preventDefault();
    prize.blur();
    save.blur();
    sent = cleanReward(prize.value);
    client.setReward(prize.value);
  };
  const extras = element("label", "", "extras");
  const decorations = element("input");
  decorations.type = "checkbox";
  decorations.onchange = () => {
    decorations.blur();
    client.setDecorations(decorations.checked);
  };
  extras.append(decorations, " Small holiday decorations in the dungeon");
  const quests = element("fieldset", "", "quests");
  quests.append(element("legend", "Quests (from the next new run)"));
  const ticks = QUEST_CHOICES.map(({ name, text }) => {
    const choice = element("label");
    const tick = element("input");
    tick.type = "checkbox";
    tick.onchange = () => {
      tick.blur();
      client.setQuests(ticks.reduce((mask, t, i) => (t.checked ? mask | (1 << i) : mask), 0));
    };
    const about = element("span");
    about.append(element("b", name), ` ${text}`);
    choice.append(tick, about);
    quests.append(choice);
    return tick;
  });
  const pictures = element("div");
  root.replaceChildren(header, invite, sharing, body, quests, reward, extras, pictures);

  function button(label: string, command: AdminCommand, slot?: number, confirm = false) {
    // The name too: the slot may have passed to somebody else since the first tap.
    // For intervention the boss, and for going back the floor: the party may have got further.
    const who =
      command === "intervene"
        ? (client.progress?.target ?? "")
        : command === "retry"
          ? (client.progress?.retry ?? "")
          : (client.roster.find((p) => p.slot === slot)?.name ?? "");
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

  /** No timeout as for a second tap: this is to be read. */
  function plain(label: string, act: () => void): HTMLButtonElement {
    const node = element("button", label);
    node.type = "button";
    node.onclick = () => {
      node.blur();
      act();
      render();
    };
    return node;
  }

  function endQuestion(): HTMLElement {
    const box = element("div", "", "ending");
    box.setAttribute("role", "alertdialog");
    box.setAttribute("aria-label", "End the session?");
    const row = element("div", "", "row");
    row.append(
      plain("Keep playing", () => (ending = false)),
      plain(booked ? "End my booking" : "End for everybody", () => {
        ending = false;
        client.send("end");
      }),
    );
    box.append(element("p", beforeEnding(booked, client.endsAt, Date.now())), row);
    return box;
  }

  /** Whether pictures are taken. A second tap for "off", which deletes. */
  function pictureSwitch(): HTMLElement[] {
    const on = client.pictures === "on";
    const act = !on
      ? plain("Take pictures", () => client.setPictures(true))
      : armed === "pictures"
        ? plain("Confirm: switch off and delete", () => {
            armed = "";
            client.setPictures(false);
          })
        : plain("Switch pictures off", () => {
            armed = "pictures";
            clearTimeout(disarm);
            disarm = setTimeout(() => {
              armed = "";
              render();
            }, CONFIRM_MS);
          });
    const row = element("div", "", "row");
    row.append(act);
    return [row, element("p", on ? PICTURES_ON : "No pictures are taken.", "about")];
  }

  /** Whether the link above works for new players. */
  function linkSwitch(): HTMLElement[] {
    const { shared } = client;
    const row = element("div", "", "row");
    row.append(
      shared ? button("Switch this link off", "unshare") : button("Switch this link on", "share"),
    );
    return [row, element("p", shared ? SHARED_ON : SHARED_OFF, "about")];
  }

  /** The button for divine intervention, and what it would do. */
  function mercy({ target, left }: { target: number; left: number }): HTMLElement[] {
    const running = client.phase === "running" || client.phase === "paused";
    const act = button("Divine intervention", "intervene", undefined, true);
    act.disabled = !running || !target || left === 0;
    const what = !target
      ? "No boss to weaken here now."
      : left === 0
        ? `${bossName(target)} cannot be weakened any further.`
        : `Takes a quarter off the health and damage of ${bossName(target)}: ` +
          `${left === 1 ? "once more" : "twice"}. Everybody sees it.` +
          (running ? "" : " Once the run has started.");
    const row = element("div", "", "row");
    row.append(act);
    return [row, element("p", what, "about")];
  }

  function render(): void {
    const { status, phase, locked, roster } = client;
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
          : unanswered >= MAX_UNANSWERED
            ? "This session no longer exists."
            : "Connecting to the server…";
    body.replaceChildren();
    reward.hidden = status !== "ready" || phase === "ended";
    extras.hidden = reward.hidden;
    decorations.checked = client.decorations;
    sharing.hidden = reward.hidden;
    sharing.replaceChildren(...linkSwitch());
    invite.disabled = status === "ready" && !client.shared;
    pictures.hidden = reward.hidden || client.pictures === "none";
    pictures.replaceChildren(...pictureSwitch());
    quests.hidden = reward.hidden;
    ticks.forEach((tick, i) => {
      tick.checked = (client.quests & (1 << i)) !== 0;
    });
    // The first answer fills the field, later ones say what became of what was sent.
    if (client.rewardsTold !== told) {
      told = client.rewardsTold;
      const kept = client.reward ?? "";
      const refused = sent !== undefined && sent !== kept;
      if (document.activeElement !== prize) prize.value = kept;
      sent = undefined;
      saved.textContent = refused
        ? " Not changed: this run is won. Start a new run first."
        : kept
          ? " Saved. The players see it when they have won."
          : " Empty: the text in grey is shown.";
    }
    if (status !== "ready") return;
    if (phase === "ended") {
      ending = false;
      body.append(element("p", afterEnding(client.endsAt, Date.now())));
      // The server opens an ended session again on this command.
      const again = plain("Open it again", () => client.send("restart"));
      if (canReopen(client.endsAt, Date.now())) body.append(again);
      return;
    }

    const run = element("div", "", "row");
    if (phase === "lobby") run.append(button("Start", "start"));
    if (phase === "running") run.append(button("Pause", "pause"));
    if (phase === "paused") run.append(button("Resume", "resume"));
    // For everybody: the players themselves cannot.
    if (client.progress?.intro) run.append(button("Skip the introduction", "skip"));
    const back = phase === "lobby" ? 0 : (client.progress?.retry ?? 0);
    if (back > 0) run.append(button(`Restart from floor ${back}`, "retry", undefined, true));
    if (phase !== "lobby") run.append(button("New run", "restart", undefined, true));
    run.append(locked ? button("Unlock", "unlock") : button("Lock", "lock"));
    if (!ending) run.append(plain("End session", () => (ending = true)));

    const players = roster.filter(({ slot }) => slot !== HOST_SLOT).length;
    const list = element("ul");
    for (const player of roster) {
      const item = element("li");
      const dot = element("span", "●");
      const isHost = player.slot === HOST_SLOT;
      if (!isHost)
        dot.style.color = `#${(PLAYER_COLORS[player.color] ?? 0xffffff).toString(16).padStart(6, "0")}`;
      const name = element("span", `${player.name}${isHost ? " (host)" : stateOf(player)}`, "name");
      // Of the chat and the voice; taken back as easily, so without a second tap.
      const bring = button("Bring to party", "bring", player.slot);
      bring.title = "Move their hero to the others";
      const mute = player.muted
        ? button("Unmute", "unmute", player.slot)
        : button("Mute", "mute", player.slot);
      mute.title = player.muted
        ? "Let them write and speak again"
        : "No more chat or voice from them";
      const bot = player.bot
        ? button("Stop the bot", "unbot", player.slot)
        : button("Let a bot play", "bot", player.slot);
      bot.title = player.bot
        ? "Give them their hero back"
        : "For a break: a bot plays their hero until they press a key";
      const acts = element("span", "", "acts");
      // The host has no hero.
      if (!isHost) acts.append(bot, bring);
      acts.append(mute, button("Remove", "remove", player.slot, true));
      item.append(dot, name, acts);
      list.append(item);
    }
    const note = element("p", client.note);
    note.setAttribute("role", "status");
    body.append(run);
    if (back > 0) body.append(element("p", aboutRetry(back), "about"));
    if (ending) body.append(endQuestion());
    const { progress } = client;
    if (progress) {
      body.append(progressView(progress, usedNow(progress, Date.now())), ...mercy(progress));
    }
    body.append(note, element("p", `${players} of ${seats} players`), list);
    if (client.shared && players > 0) body.append(element("p", COME_BACK, "about"));
  }

  function open(): void {
    const socket = new WebSocket(`${gameServer().ws}/s/${encodeURIComponent(code)}?role=admin`);
    client = new AdminClient(webSocketTransport(socket, "admin"), key);
    told = 0;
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
  return (command) => client.send(command);
}
