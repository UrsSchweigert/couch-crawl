/**
 * The controls of one session as screens: what the players are in right now with what can be done
 * about it, the party, the chronicle of the run, and all that can wait. Nothing about bookings is
 * here but the way back to them. Each screen is a step in the browser's history (`route.ts`).
 * Everything from the server goes in as text.
 */
import { HOST_SLOT, type Invitee, type RosterEntry } from "@couch-crawl/protocol";
import { afterEnding } from "../ending";
import { mountInvitations, type InviteAnswer } from "../invitations";
import { box, element, line, plaque, rule, setRoom, tapped, type Room } from "../look";
import { brazier } from "../loading";
import { COME_BACK, WEBSITE_ABOUT, connect, leadParts, type Press } from "../parts";
import {
  FLOORS,
  aboutRetry,
  clock,
  placeOnTheWay,
  progressView,
  retryWords,
  usedNow,
} from "../progress";
import { QUEST_CHOICES } from "../quests";
import { goTo, onScreen, replaceBy, screenNow } from "../route";
import { colorOf, pane, signal, vial } from "./hero";
import { icon, type IconName } from "./icons";
import { morph } from "./morph";
import {
  CLASS_NAMES,
  boughtLine,
  chronicleOf,
  connectionNote,
  floorOf,
  heroOf,
  leaders,
  signalOf,
  situation,
  type Action,
  type Known,
} from "./situation";

export interface SessionPage {
  root: HTMLElement;
  code: string;
  /** Of the controls. */
  key: string;
  /** For the players. */
  link: string;
  /** How many the session lets in. */
  seats: number;
  /** It was booked, so its end is the end of a booking. */
  booked: boolean;
  /** Which session this is, in words. */
  about: string;
  /** To where the lead came from; the session goes on. */
  leave: () => void;
  invite: {
    send: (from: string, players: Invitee[]) => Promise<InviteAnswer>;
    /** How long the link works. */
    lasts?: string;
  };
}

const TABS: readonly [screen: string, name: string, icon: IconName][] = [
  ["", "Now", "lantern"],
  ["party", "Party", "party"],
  ["chronicle", "Chronicle", "book"],
  ["setup", "Setup", "key"],
];
const BOSS_FLOORS = [3, 6, 9, 10];
const OVER = "The game server is off again. Thank you for playing.";
const NO_ANSWER =
  "It may be starting, which can take a few minutes, or your own connection is down. " +
  "Leave this page open: the controls appear by themselves.";
const NOT_TOLD = "The game server is older than this page and does not tell this.";
const endTime = (at: number): string =>
  new Date(at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
const figure = (n: number): string => n.toLocaleString("en-GB");

/** The way down as a string of lanterns: lit as far as the party is, the large ones for bosses. */
function lanterns(floor: number): HTMLElement {
  const path = element("div", "", "path");
  path.setAttribute("role", "img");
  path.setAttribute("aria-label", placeOnTheWay(floor));
  // The hall with all four has a lantern only once the party is there: nobody has to go.
  const all = Array.from({ length: FLOORS }, (_, i) => i + 1);
  for (const at of floor > FLOORS ? [...all, floor] : all) {
    const lit = at <= floor;
    const classes = [
      (BOSS_FLOORS.includes(at) || at > FLOORS) && "boss",
      lit && "lit",
      at === floor && "here",
    ];
    const step = element("i", "", classes.filter(Boolean).join(" "));
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 34");
    svg.innerHTML =
      '<path d="M8 2h8l3 5H5Z" fill="#6d5326"/>' +
      `<path d="M4 7h16v20H4Z" fill="${lit ? "#f2b84a" : "#2a2228"}" stroke="#0b090d" stroke-width="2"/>` +
      (lit ? '<path d="M12 11c5 5 4 12 0 12s-5-7 0-12Z" fill="#fff2bc"/>' : "") +
      '<path d="M12 7v20M4 17h16" stroke="#0b090d" stroke-width="1.4" opacity=".7"/>' +
      '<path d="M6 27h12v5H6Z" fill="#6d5326"/>';
    step.append(svg, element("small", String(at)));
    path.append(step);
  }
  return path;
}

/** Shows the session's screens in `root` for as long as the page is open. */
export function mountSession(page: SessionPage): void {
  const { root, seats } = page;
  const lead = connect(
    page.code,
    page.key,
    () => render(),
    () => render(),
  );
  const parts = leadParts(lead, page.booked, () => render());
  const { command, once } = parts;
  let room: Room = "crypt";

  const bar = element("header", "", "bar");
  const head = element("div", "", "title");
  const stage = element("div", "", "stage");
  // These stay on the page, so that nothing typed is lost when somebody joins.
  const sharing = element("div", "", "stage sharing");
  const invite = element("input");
  invite.readOnly = true;
  invite.value = page.link;
  invite.setAttribute("aria-label", "Session link");
  invite.onfocus = () => invite.select();
  const copier = tapped(element("button", "Copy link"), () => {
    invite.select();
    // Without a secure context there is no clipboard: the selected text can be copied by hand.
    navigator.clipboard?.writeText(page.link).then(
      () => {
        copier.textContent = "Copied";
        setTimeout(() => (copier.textContent = "Copy link"), 2000);
      },
      () => {},
    );
  });
  const switches = element("div", "", "stage");
  const invitations = element("section", "", "panel");
  invitations.id = "invitations";
  const tellEnd = mountInvitations(
    invitations,
    page.invite.send,
    page.code,
    localStorage,
    ...(page.invite.lasts === undefined ? [] : [page.invite.lasts]),
  );
  sharing.append(box("panel", box("link", invite, copier), switches), invitations);
  const { reward, extras, website, quests } = parts.forms;
  const kept: Record<string, HTMLElement> = {
    "setup/link": sharing,
    "setup/reward": box("panel", reward),
    "setup/decorations": box("panel", extras),
    "setup/website": box("panel", website),
    "setup/quests": quests,
  };
  const nav = element("nav");
  nav.setAttribute("aria-label", "Session");
  root.classList.add("screens");
  document.body.classList.add("in-session");
  root.replaceChildren(bar, head, stage, ...Object.values(kept), nav);

  const about = (text: string): HTMLElement => element("p", text, "about");
  const nameOf = (slot: number): string =>
    lead.client.roster.find((p) => p.slot === slot)?.name ??
    lead.client.lead?.names.find(([of]) => of === slot)?.[1] ??
    "somebody";
  const colorIn = (slot: number): number =>
    lead.client.roster.find((p) => p.slot === slot)?.color ??
    lead.client.lead?.names.find(([of]) => of === slot)?.[2] ??
    0;

  /** A line that does one thing; its words change while it waits for a second tap. */
  function act(name: IconName, press: Press, sub = "", className = ""): HTMLButtonElement {
    const node = line(
      name,
      press.label,
      sub,
      press.tap,
      `${press.armed ? "armed" : ""} ${className}`,
    );
    // Not also the words: the second tap is on the same button.
    node.dataset.key = press.id;
    return node;
  }

  /** What an action sends, with the second tap where the command takes one. */
  const pressOf = ({
    words,
    command: name,
    slot,
    atOnce,
  }: Extract<Action, { command: unknown }>) =>
    atOnce
      ? once(`now:${name}`, words, () => lead.client.send(name, slot))
      : command(words, name, slot);

  function large(action: Action): HTMLButtonElement {
    const { icon: name, words, sub, tone } = action;
    if ("leave" in action) return plaque(name, words, sub, page.leave, tone);
    if ("screen" in action) return plaque(name, words, sub, () => goTo(action.screen), tone);
    const press = pressOf(action);
    const node = plaque(name, press.label, sub, press.tap, tone);
    node.dataset.key = press.id;
    node.disabled = action.waits === true;
    return node;
  }
  function small(action: Action): HTMLButtonElement {
    const { icon: name, words, sub } = action;
    if ("leave" in action) return line(name, words, sub, page.leave);
    if ("screen" in action) return line(name, words, sub, () => goTo(action.screen), "further");
    const node = act(name, pressOf(action), sub);
    node.disabled = action.waits === true;
    return node;
  }

  /** What the server last said, and in what order the players stand. */
  function known(): Known {
    const { phase, begins, progress, lead: state, endsAt } = lead.client;
    const party = { roster: players(), progress, lead: state, seats };
    return { phase, begins, ...party, endsAt, now: Date.now() };
  }
  const players = (): RosterEntry[] => lead.client.roster.filter(({ slot }) => slot !== HOST_SLOT);
  const heroIn = (slot: number) => {
    const row = lead.client.lead?.heroes.find(([of]) => of === slot);
    return row && heroOf(row);
  };

  /** Everybody small, side by side; in a camp with who is done instead of their health. */
  function strip(camp: boolean): HTMLElement {
    const all = players();
    const list = element("ul", "", `strip${all.length > 8 ? " many" : ""}`);
    list.append(
      ...all.map((player) => {
        const { slot, name, color, away, bot } = player;
        const hero = heroIn(slot);
        const down = hero?.health === 0;
        const strength = away ? 0 : hero && signalOf(hero.delay);
        const cell = element("li", "", "hero");
        const look = { heroClass: hero?.heroClass, color, down, away, bot, signal: strength };
        const words = element("b", name, down ? "warn" : "");
        const open = tapped(element("button"), () => goTo(`party/${slot}`));
        open.append(pane(look), words);
        if (camp && hero) {
          const state = element("span", "", hero.done ? "state" : "state busy");
          state.append(icon(hero.done ? "check" : "stall", 16), hero.done ? " done" : " choosing");
          open.append(state);
        } else open.append(vial(away && !bot ? undefined : hero?.health));
        cell.append(open);
        return cell;
      }),
    );
    return list;
  }

  function noteLine(words: string, sign?: Element, bad = false): HTMLElement {
    const node = box(`note${bad ? " warn" : ""}`, ...(sign ? [sign] : []), element("span", words));
    return node;
  }

  function said(): HTMLElement[] {
    const { note } = lead.client;
    const node = element("p", note, "said");
    node.setAttribute("role", "status");
    return [node];
  }

  function nowScreen(): { kind: string; title: string; sub: string; parts: HTMLElement[] } {
    const now = known();
    const { kind, title, sub, main, others } = situation(now);
    const { lead: state, reward: promised } = lead.client;
    const inside: HTMLElement[] = [];
    if (kind === "camp" && state) {
      const done = state.heroes.map(heroOf).filter((hero) => hero.done).length;
      inside.push(
        box(
          "panel purse",
          icon("coin", 44),
          box("", element("b", figure(state.gold)), element("small", "gold in the party's purse")),
          box(
            "ready",
            element("b", `${done} of ${state.heroes.length}`),
            element("small", "are done"),
          ),
        ),
      );
    } else if (kind !== "lobby" && kind !== "ended") inside.push(lanterns(floorOf(now)), rule());
    if (kind === "won") {
      inside.push(
        box(
          "panel centre",
          icon("gift", 54),
          element("h2", promised || "The town is safe again"),
          element(
            "p",
            promised ? "Your players see this now." : "Your players see the final screen.",
          ),
        ),
      );
    } else if (kind !== "ended" && players().length > 0) inside.push(strip(kind === "camp"));
    if (kind === "camp" && state) {
      const bought = boughtLine(state, nameOf);
      if (bought) inside.push(noteLine(bought));
    } else if (kind !== "won" && kind !== "ended") {
      const note = connectionNote(players(), state);
      if (note) inside.push(noteLine(note.words, signal(note.signal), note.bad));
    }
    inside.push(...said());
    const [pause, ...rest] = others;
    // Pausing stays one tap away while something else comes first.
    if (pause && "command" in pause && pause.command === "pause") {
      const press = command(pause.words, "pause");
      const round = tapped(element("button", "", "round"), press.tap);
      round.setAttribute("aria-label", press.label);
      round.append(icon("pause", 26));
      inside.push(box("acts", large(main), round), ...rest.map(small));
    } else inside.push(large(main), ...others.map(small));
    return { kind, title, sub, parts: inside };
  }

  const stateOf = (player: RosterEntry): string => {
    const hero = heroIn(player.slot);
    const isHost = player.slot === HOST_SLOT;
    return [
      isHost ? "Host, without a hero" : hero && CLASS_NAMES[hero.heroClass],
      hero?.health === 0 && "down",
      player.away && "away",
      player.bot && "a bot plays",
      player.muted && "muted",
    ]
      .filter(Boolean)
      .join(" · ");
  };

  function net(player: RosterEntry): HTMLElement {
    const hero = heroIn(player.slot);
    const strength = player.away ? 0 : hero && signalOf(hero.delay);
    const words = player.away ? "lost" : hero && hero.delay >= 0 ? `${hero.delay} ms` : "";
    return box("net", signal(strength), element("small", words));
  }

  function person(player: RosterEntry): HTMLElement[] {
    const { slot, name, color, away, bot } = player;
    const hero = heroIn(slot);
    const isHost = slot === HOST_SLOT;
    const look = { heroClass: hero?.heroClass, color, down: hero?.health === 0, away, bot };
    const about = box("who", element("b", name, "name"), element("small", stateOf(player)));
    if (hero) about.append(vial(hero.health), element("small", `${hero.health} % health`));
    return isHost
      ? [box("pane big host", icon("lantern", 48)), about]
      : [pane({ ...look, size: "big" }), about, net(player)];
  }

  function partyScreen(): HTMLElement[] {
    const { roster, shared, lead: state } = lead.client;
    const list = element("ul", "", "gallery");
    for (const player of roster) {
      const item = element("li");
      const open = tapped(element("button", "", "person"), () => goTo(`party/${player.slot}`));
      open.append(...person(player));
      item.append(open);
      list.append(item);
    }
    return [
      ...said(),
      list,
      element("p", `${players().length} of ${seats} players`, "note"),
      ...(state ? [] : [about(NOT_TOLD)]),
      ...(roster.length > 0
        ? [about("Tap a player for a bot, to bring them back, mute or remove them.")]
        : []),
      ...(shared && roster.length > 0
        ? [about(`${COME_BACK}To prevent that, switch it off under Setup, Link and invitations.`)]
        : []),
    ];
  }

  function playerScreen(player: RosterEntry): HTMLElement[] {
    const { slot, bot, muted } = player;
    const acts: HTMLElement[] = [];
    // The host has no hero.
    if (slot !== HOST_SLOT) {
      acts.push(
        bot
          ? act("bot", command("Stop the bot", "unbot", slot), "Gives them their hero back")
          : act(
              "bot",
              command("Let a bot play", "bot", slot),
              "For a break, until they press a key",
            ),
        act("bring", command("Bring to party", "bring", slot), "Moves their hero to the others"),
      );
    }
    // Of the chat and the voice; taken back as easily, so without a second tap.
    acts.push(
      muted
        ? act("mute", command("Unmute", "unmute", slot), "Lets them write and speak again")
        : act("mute", command("Mute", "mute", slot), "No more chat or voice from them"),
      act("leave", command("Remove", "remove", slot), "Out of the session", "danger"),
    );
    const stats = heroIn(slot)?.stats;
    const card = box("person", ...person(player));
    return [card, ...said(), ...acts, ...(stats ? [rule(), deeds(stats)] : [])];
  }

  const DEEDS = [
    ["kills", "sword", "Fiends beaten"],
    ["healing", "heart", "Health given"],
    ["revives", "bring", "Helped up"],
    ["damageTaken", "shield", "Damage taken"],
    ["barrels", "barrel", "Barrels broken"],
    ["explored", "map", "Map squares found"],
  ] as const;
  type Stats = ReturnType<typeof heroOf>["stats"];
  const deeds = (stats: Stats): HTMLElement =>
    box(
      "chips three",
      ...DEEDS.map(([stat, name, words]) => chip(name, figure(stats[stat]), words)),
    );
  const chip = (name: IconName, value: string, words: string): HTMLElement =>
    box("chip", icon(name, 26), element("b", value), element("small", words));

  function chronicleScreen(): { sub: string; parts: HTMLElement[] } {
    const { lead: state, phase, progress } = lead.client;
    if (!state) return { sub: "", parts: [about(NOT_TOLD)] };
    if (state.heroes.length === 0) {
      return {
        sub: "",
        parts: [about("The deeds of the party stand here once somebody has joined.")],
      };
    }
    const now = known();
    const sub = chronicleOf(phase);
    const best = leaders(state).map(({ slot, value, award }) => {
      const look = {
        heroClass: heroIn(slot)?.heroClass,
        color: colorIn(slot),
        size: "mid" as const,
      };
      const medal = element("span", "", "medal");
      medal.append(icon(award.icon, 26));
      return box(
        "award",
        ...[pane(look), medal, element("b", figure(value)), element("small", award.words)],
        element("small", nameOf(slot)),
      );
    });
    const table = element("table");
    const top = element("tr");
    top.append(element("th"));
    const shown = DEEDS.slice(0, 4);
    for (const [, name, words] of shown) {
      const cell = element("th");
      cell.title = words;
      cell.append(icon(name, 22), element("span", words, "unseen"));
      top.append(cell);
    }
    table.append(top);
    for (const { slot, stats } of state.heroes.map(heroOf)) {
      const row = element("tr");
      const who = element("td");
      const gem = element("i");
      gem.style.background = colorOf(colorIn(slot));
      who.append(gem, element("span", nameOf(slot)));
      row.append(who, ...shown.map(([stat]) => element("td", figure(stats[stat]))));
      table.append(row);
    }
    const body = element("tbody");
    body.append(...table.childNodes);
    table.append(body);
    return {
      sub,
      parts: [
        box(
          "chips",
          chip("stairs", String(Math.max(floorOf(now), progress?.floor ?? 0)), "floor"),
          chip("lantern", clock(state.seconds), "time"),
          chip("sword", figure(state.beaten), "fiends"),
          chip("coin", figure(state.gold), "gold"),
        ),
        rule(),
        ...(best.length > 0 ? [box("awards", ...best), rule()] : []),
        box("panel", table),
        element("p", shown.map(([, , words]) => words).join(" · "), "legend"),
      ],
    };
  }

  function setupScreen(): HTMLElement[] {
    const {
      phase,
      shared,
      locked,
      reward: promised,
      pictures,
      decorations,
      website: named,
      quests: mask,
    } = lead.client;
    const to = (screen: string, name: IconName, words: string, sub: string): HTMLElement =>
      line(name, words, sub, () => goTo(`setup/${screen}`), "further");
    const chosen = QUEST_CHOICES.filter((quest) => mask & quest.mask).map(({ name }) => name);
    const over = phase === "ended";
    const later = [
      to(
        "link",
        "mail",
        "Link and invitations",
        shared ? "The shared link is on" : "The shared link is off",
      ),
      act(
        "lock",
        locked ? command("Unlock", "unlock") : command("Lock", "lock"),
        locked ? "Nobody new gets in now" : "Lets nobody new in, by any link",
      ),
      to("quests", "scroll", "Quests", chosen.join(", ") || "None"),
      to("reward", "gift", "Special reward", promised || "The usual words"),
      ...(pictures === "none"
        ? []
        : [to("pictures", "frame", "Pictures", pictures === "on" ? "On" : "Off")]),
      to("decorations", "star", "Holiday decorations", decorations ? "On" : "Off"),
      ...(named === undefined
        ? []
        : [to("website", "lantern", "Website at the end", named ? "On" : "Off")]),
      to("run", "stairs", "The run", "Progress, intervention, restart"),
    ];
    return [
      ...(over ? [about(afterEnding(lead.client.endsAt, Date.now()))] : later),
      line("party", "Connect again", "If this page seems to hang", () => window.location.reload()),
      ...(over
        ? []
        : [
            line(
              "leave",
              "End session",
              "Asks before it does",
              () => goTo("setup/end"),
              "danger further",
            ),
          ]),
      about(page.about),
    ];
  }

  function runScreen(): HTMLElement[] {
    const { progress, phase } = lead.client;
    const help = parts.mercy();
    const mercy = act("sun", help.press, help.about);
    mercy.disabled = !help.can;
    const back = phase === "lobby" ? 0 : (progress?.retry ?? 0);
    return [
      ...said(),
      ...(progress
        ? [box("panel controls", progressView(progress, usedNow(progress, Date.now())))]
        : []),
      mercy,
      ...(progress?.intro
        ? [act("play", command("Skip the introduction", "skip"), "For everybody, at once")]
        : []),
      ...(back > 0 ? [act("stairs", command(retryWords(back), "retry"), aboutRetry(back))] : []),
      ...(phase === "lobby"
        ? []
        : [
            act("play", command("New run", "restart"), "From the first floor again, for everybody"),
          ]),
    ];
  }

  function endScreen(): HTMLElement[] {
    const words = parts.endWords();
    const question = box("panel ending", element("p", words.about));
    question.setAttribute("role", "alertdialog");
    question.setAttribute("aria-label", "End the session?");
    const back = (): void => replaceBy("");
    return [
      question,
      plaque("play", words.keep, "Changes nothing", back, "emerald"),
      act(
        "leave",
        once("end", words.end, () => (lead.client.send("end"), back())),
        "",
        "danger",
      ),
    ];
  }

  function picturesScreen(): HTMLElement[] {
    const { press, about: text } = parts.pictureSwitch();
    return [box("panel", element("p", text)), act("frame", press)];
  }

  const SETUP: Record<string, { title: string; parts: () => HTMLElement[] }> = {
    "setup/link": { title: "Link and invitations", parts: () => [] },
    "setup/quests": { title: "Quests", parts: () => [] },
    "setup/reward": { title: "Special reward", parts: () => [] },
    "setup/decorations": { title: "Holiday decorations", parts: () => [] },
    "setup/website": { title: "Website at the end", parts: () => [about(WEBSITE_ABOUT)] },
    "setup/pictures": { title: "Pictures", parts: picturesScreen },
    "setup/run": { title: "The run", parts: runScreen },
    "setup/end": { title: "End the session?", parts: endScreen },
  };

  function drawBar(screen: string): void {
    const { client } = lead;
    const deep = screen.includes("/");
    const back = deep
      ? tapped(element("button", "‹ Back", "leave"), () => goTo(screen.split("/")[0]!))
      : tapped(element("button", "‹ Leave", "leave"), page.leave);
    if (!deep) back.title = "The session goes on without you";
    const mine = element("span", "", "mine");
    if (client.status === "ready") {
      if (client.locked) {
        const lock = element("span", "locked");
        lock.prepend(icon("lock", 16), " ");
        mine.append(lock);
      }
      mine.append(signal(client.lead ? signalOf(client.lead.delay) : undefined));
      const { endsAt } = client;
      if (endsAt !== undefined && client.phase !== "ended") {
        const minutes = Math.ceil((endsAt - Date.now()) / 60_000);
        const soon = minutes <= 10;
        mine.append(
          element(
            "span",
            soon ? `Ends in ${minutes} min` : `Ends ${endTime(endsAt)}`,
            soon ? "warn" : "",
          ),
        );
      }
    } else mine.append(signal(0));
    morph(bar, [back, mine]);
  }

  function drawNav(screen: string): void {
    const [open] = screen.split("/");
    morph(
      nav,
      TABS.map(([to, name, picture]) => {
        const tab = tapped(element("button"), () => goTo(to));
        tab.append(icon(picture, 28), element("span", name));
        if (to === open) tab.setAttribute("aria-current", "page");
        return tab;
      }),
    );
  }

  function draw(title: string, sub: string, inside: HTMLElement[]): void {
    morph(head, [element("h1", title), element("p", sub)]);
    morph(stage, inside);
  }

  function render(): void {
    // The first is drawn once there is a connection to ask.
    if (!lead.client) return;
    const { client } = lead;
    const { status } = client;
    const ended = status === "ready" ? client.phase === "ended" : lead.over || lead.gone;
    if (status === "ready" || ended) tellEnd({ endsAt: client.endsAt, over: ended });
    const screen = screenNow();
    drawBar(status === "ready" ? screen : "");
    const ready = status === "ready";
    nav.hidden = !ready;
    for (const node of Object.values(kept)) node.hidden = true;
    root.classList.toggle("open", !ready || screen === "");
    if (!ready) {
      setRoom(room);
      const again = line("party", "Connect again", "", () => window.location.reload());
      if (status === "denied") {
        return draw("Not your session", "This browser may not control the session.", []);
      }
      if (lead.over) return draw("This session is over", OVER, [again]);
      if (lead.gone) return draw("Nobody answers", "This session no longer exists.", [again]);
      return lead.silent
        ? draw("The game server does not answer", NO_ANSWER, [brazier(), again])
        : draw("One moment", "Connecting to the server…", [brazier(), again]);
    }
    parts.forms.update();
    const { link, id } = { link: parts.linkSwitch(), id: Number(screen.split("/")[1]) };
    invite.disabled = !client.shared;
    copier.disabled = !client.shared;
    morph(switches, [act("mail", link.press), about(link.about)]);
    const over = client.phase === "ended";
    room = situation(known()).room;
    setRoom(room, screen !== "");

    if (screen.startsWith("party/")) {
      const player = client.roster.find(({ slot }) => slot === id);
      if (player) return drawAll(screen, player.name, "", playerScreen(player));
      return replaceBy("party");
    }
    const setup = SETUP[screen];
    if (setup) {
      if (over) return replaceBy("setup");
      const node = kept[screen];
      if (node) node.hidden = false;
      return drawAll(screen, setup.title, "", setup.parts());
    }
    if (screen === "party") return drawAll(screen, "Party", "", partyScreen());
    if (screen === "chronicle") {
      const { sub, parts: inside } = chronicleScreen();
      return drawAll(screen, "Chronicle", sub, inside);
    }
    if (screen === "setup") return drawAll(screen, "Setup", "", setupScreen());
    const { kind, title, sub, parts: inside } = nowScreen();
    root.dataset.now = kind;
    drawAll("", title, sub, inside);
  }
  function drawAll(screen: string, title: string, sub: string, inside: HTMLElement[]): void {
    drawNav(screen);
    draw(title, sub, inside);
  }

  onScreen(render);
}
