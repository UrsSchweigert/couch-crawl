/**
 * What the compact controls beside the game (`panel.ts`) and the lead's own screens
 * (`session/screens.ts`) share: the connection, the second tap, the forms and the longer texts.
 */
import {
  DEFAULT_REWARD,
  MAX_REWARD_LENGTH,
  WEBSITE,
  WEBSITE_WORDS,
  cleanReward,
  webSocketTransport,
  type AdminCommand,
} from "@couch-crawl/protocol";
import { AdminClient } from "./client";
import { gameServer } from "./config";
import { isOver } from "./ending";
import { askSession } from "./ready";
import { beforeEnding } from "./ending";
import { element } from "./look";
import { ALL_BOSSES, bossName } from "./progress";
import { QUEST_CHOICES } from "./quests";

const RECONNECT_MS = 2000;
/** A forgotten first tap must not fire much later. */
const CONFIRM_MS = 4000;
/** A computer that draws two pictures a second beside the game needs longer to show it and to click. */
const CONFIRM_FRAMES = 30;
const CONFIRM_LONGEST_MS = 20_000;
/** After this many connections without an answer the server is asked whether there is the session. */
const MAX_UNANSWERED = 3;
/** A server that is asleep does not refuse a connection, it leaves it hanging. */
const CONNECT_MS = 8000;

export const SHARED_ON =
  "Anybody who has this link can join, also somebody you have muted or removed, as a new player. " +
  "An invitation by email has a link of its own for each person.";
export const SHARED_OFF =
  "This link lets nobody new in, only the personal ones in the invitations by email do. Whoever " +
  "is in can come back until you end the session. If you play too, join first or invite yourself.";
/** Beside the players, where the lead mutes and removes. */
export const COME_BACK =
  "Whoever you mute or remove can come in again as a new player while the shared link is on. ";
export const PICTURES_ON =
  "Pictures of the best fights are taken, without names, chat or voice. The players are told. " +
  "You find them on your account page. Off also deletes those of this session.";
export const WEBSITE_ABOUT =
  `Once the team has won or the session is over, one quiet line on the players' screens says: "${WEBSITE_WORDS} ` +
  `${WEBSITE}". Nothing is asked of them.`;
export const PICTURES_OFF = "No pictures are taken.";

const OVER = "The game server is off again. Thank you for playing.";
const MOVED = 'It has a new time. Tap "Connect again" to see when it begins.';
const CLOSED =
  "It was cancelled, or its new time still has to be confirmed. Your bookings say which.";

export interface Lead {
  /** Another one after each loss of the connection. */
  readonly client: AdminClient;
  /** The server says that there is no such session any more. */
  readonly gone: boolean;
  /** It was open, and now opens at another time. */
  readonly moved: boolean;
  /** When last heard, its booked start still lay ahead. */
  readonly early: boolean;
  /** Nobody answers, and the time was over or the lead had ended it: not tried again. */
  readonly over: boolean;
  /** Nobody has answered for a while: the server may be starting. It is tried again. */
  readonly silent: boolean;
}

/**
 * Connects to a session as its owner, again whenever that is lost. `partyChanged`: each second, when
 * there is news of how the party does.
 */
export function connect(
  code: string,
  key: string,
  changed: () => void,
  partyChanged: () => void,
): Lead {
  let unanswered = 0;
  /** The last that was heard; each connection has a client of its own. */
  let phase = "lobby";
  let endsAt: number | undefined;
  const lead = {
    client: undefined as never as AdminClient,
    ...{ gone: false, moved: false, early: false, over: false, silent: false },
  };
  /** Never given up while nobody has said that the session is gone. */
  async function look(): Promise<void> {
    const said = await askSession(code);
    lead.moved = said === "later";
    lead.over = !lead.moved && said !== "there" && isOver(phase, endsAt, Date.now());
    lead.gone = said === "gone";
    lead.silent = said === "silent";
    if (!lead.gone && !lead.moved && !lead.over) setTimeout(open, RECONNECT_MS);
    changed();
  }
  function open(): void {
    const socket = new WebSocket(`${gameServer().ws}/s/${encodeURIComponent(code)}?role=admin`);
    const transport = webSocketTransport(socket, "admin");
    const client = new AdminClient(transport, key);
    const patience = setTimeout(() => {
      if (client.status === "connecting") transport.close();
    }, CONNECT_MS);
    lead.client = client;
    client.onLead = partyChanged;
    client.onChange = () => {
      if (client.status !== "connecting") clearTimeout(patience);
      if (client.status === "ready") {
        unanswered = 0;
        lead.silent = false;
        phase = client.phase;
        lead.early = client.begins !== undefined;
        endsAt = client.endsAt ?? endsAt;
      }
      // The session goes on without the controls; come back when the network does.
      else if (client.status === "disconnected") {
        if (++unanswered < MAX_UNANSWERED) setTimeout(open, RECONNECT_MS);
        else void look();
      }
      changed();
    };
    changed();
  }
  // Not at once: whoever asks for it has to have it before the first `changed`.
  queueMicrotask(open);
  // The minutes left change without any message.
  setInterval(() => {
    if (lead.client.endsAt !== undefined) changed();
  }, 30_000);
  return lead;
}

/**
 * Calls `done` when a first tap counts as forgotten: after a few seconds in which the page was really
 * drawn. Returns the way to stop that.
 */
export function forgetLater(done: () => void): () => void {
  const since = performance.now();
  let drawn = 0;
  let next = requestAnimationFrame(look);
  function look(): void {
    drawn++;
    const passed = performance.now() - since;
    const seen = passed >= CONFIRM_MS && drawn >= CONFIRM_FRAMES;
    if (seen || passed >= CONFIRM_LONGEST_MS) done();
    else next = requestAnimationFrame(look);
  }
  return () => cancelAnimationFrame(next);
}

/** Why the controls are gone for good, where that is known: a title, and what to do. */
export function lostWords(
  lead: Omit<Lead, "client" | "silent">,
): [title: string, text: string] | undefined {
  const { over, moved, gone, early } = lead;
  if (moved) return ["This session was moved", MOVED];
  // Nobody has played yet, so it is not over.
  if (gone && early) return ["This session is closed", CLOSED];
  if (over) return ["This session is over", OVER];
  return gone ? ["Nobody answers", "This session no longer exists."] : undefined;
}

/** Something to tap: what it says now, and whether it waits for the second tap. */
export interface Press {
  id: string;
  label: string;
  armed: boolean;
  tap: () => void;
}

/** `render` draws again: something is armed, let go, or done. */
export function leadParts(lead: Lead, booked: boolean, render: () => void) {
  /** The action waiting for its second tap. */
  let armed = "";
  let stopForgetting = (): void => {};

  /** One that takes a second tap; `id` says what would be done, and to whom. */
  function twice(id: string, label: string, work: () => void, asked?: string): Press {
    return {
      id,
      label: armed === id ? (asked ?? `Confirm: ${label.toLowerCase()}`) : label,
      armed: armed === id,
      tap: () => {
        stopForgetting();
        if (armed === id) {
          armed = "";
          work();
        } else {
          armed = id;
          stopForgetting = forgetLater(() => {
            armed = "";
            render();
          });
        }
        render();
      },
    };
  }

  function once(id: string, label: string, work: () => void): Press {
    const tap = (): void => {
      stopForgetting();
      armed = "";
      work();
      render();
    };
    return { id, label, armed: false, tap };
  }

  /** Restarting, weakening and removing take a second tap. */
  const CONFIRMED: readonly AdminCommand[] = ["retry", "restart", "intervene", "remove"];

  function command(label: string, name: AdminCommand, slot?: number): Press {
    const { client } = lead;
    // The name too: the slot may have passed to somebody else since the first tap.
    // For intervention the boss, and for going back the floor: the party may have got further.
    const who =
      name === "intervene"
        ? (client.progress?.target ?? "")
        : name === "retry"
          ? (client.progress?.retry ?? "")
          : (client.roster.find((p) => p.slot === slot)?.name ?? "");
    const id = `${name}:${slot ?? ""}:${who}`;
    const work = (): void => lead.client.send(name, slot);
    return CONFIRMED.includes(name) ? twice(id, label, work) : once(id, label, work);
  }

  /** Whether the link works for new players. */
  const linkSwitch = (): { press: Press; about: string } =>
    lead.client.shared
      ? { press: command("Switch this link off", "unshare"), about: SHARED_ON }
      : { press: command("Switch this link on", "share"), about: SHARED_OFF };

  /** Whether pictures are taken. A second tap for "off", which deletes. */
  const pictureSwitch = (): { press: Press; about: string } =>
    lead.client.pictures === "on"
      ? {
          press: twice(
            "pictures",
            "Switch pictures off",
            () => lead.client.setPictures(false),
            "Confirm: switch off and delete",
          ),
          about: PICTURES_ON,
        }
      : {
          press: once("take", "Take pictures", () => lead.client.setPictures(true)),
          about: PICTURES_OFF,
        };

  /** Divine intervention: whether it can be had, and what it would do. */
  function mercy(): { press: Press; can: boolean; about: string } {
    const { phase, progress } = lead.client;
    const { target = 0, left = 0 } = progress ?? {};
    const running = phase === "running" || phase === "paused";
    const about = !target
      ? "No boss to weaken here now."
      : left === 0
        ? `${bossName(target)} cannot be weakened any further.`
        : `Takes a quarter off the health and damage of ${target === ALL_BOSSES ? "all four bosses at once" : bossName(target)}: ` +
          `${left === 1 ? "once more" : "twice"}. Everybody sees it.` +
          (running ? "" : " Once the run has started.");
    return {
      press: command("Divine intervention", "intervene"),
      can: running && target > 0 && left > 0,
      about,
    };
  }

  const endWords = (): { about: string; keep: string; end: string } => ({
    about: beforeEnding(booked, lead.client.endsAt, Date.now()),
    keep: "Keep playing",
    end: booked ? "End my booking" : "End for everybody",
  });

  return { once, command, linkSwitch, pictureSwitch, mercy, endWords, forms: forms(lead) };
}

/** Fields that stay on the page, so that nothing typed is lost when somebody joins. */
function forms(lead: Lead) {
  const reward = element("form", "", "reward");
  const prize = element("input");
  prize.maxLength = MAX_REWARD_LENGTH;
  prize.placeholder = DEFAULT_REWARD;
  const label = element("label", "Special reward for beating the last boss");
  label.append(prize);
  const save = element("button", "Save reward");
  const saved = element("span");
  saved.setAttribute("role", "status");
  reward.append(label, save, saved);
  let asked: AdminClient | undefined;
  let told = 0;
  let sent: string | undefined;
  prize.oninput = () => (saved.textContent = "");
  reward.onsubmit = (event) => {
    event.preventDefault();
    prize.blur();
    save.blur();
    sent = cleanReward(prize.value);
    lead.client.setReward(prize.value);
  };
  const tick = (words: Node | string, changed: () => void) => {
    const row = element("label");
    const input = element("input");
    input.type = "checkbox";
    input.onchange = () => {
      // Space must go back to playing, not tick again.
      input.blur();
      changed();
    };
    row.append(input, words);
    return { row, input };
  };
  const extras = tick(" Small holiday decorations in the dungeon", () =>
    lead.client.setDecorations(extras.input.checked),
  );
  extras.row.className = "extras";
  const website = tick(" The website's address on the players' end screen", () =>
    lead.client.setWebsite(website.input.checked),
  );
  website.row.className = "extras";
  const quests = element("fieldset", "", "quests");
  quests.append(element("legend", "Quests (from the next new run)"));
  const ticks = QUEST_CHOICES.map(({ name, text }) => {
    const about = element("span");
    about.append(element("b", name), ` ${text}`);
    const choice = tick(about, () =>
      lead.client.setQuests(
        ticks.reduce((mask, t, i) => (t.checked ? mask | QUEST_CHOICES[i]!.mask : mask), 0),
      ),
    );
    quests.append(choice.row);
    return choice.input;
  });

  return {
    reward,
    extras: extras.row,
    website: website.row,
    quests,
    /** Shows in them what the server has said. */
    update(): void {
      const { client } = lead;
      extras.input.checked = client.decorations;
      website.input.checked = client.website === true;
      ticks.forEach((input, i) => {
        input.checked = (client.quests & QUEST_CHOICES[i]!.mask) !== 0;
      });
      if (asked !== client) {
        asked = client;
        told = 0;
      }
      // The first answer fills the field, later ones say what became of what was sent.
      if (client.rewardsTold === told) return;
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
    },
  };
}
