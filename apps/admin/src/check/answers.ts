/**
 * What the connection test (#124) has found, and the words for it: one sentence as the answer, a line
 * for each part, and the text for the IT department. No DOM, so it is tested in Node.
 */
import type { CheckState } from "@couch-crawl/protocol";

/** The ways of the sound, in the order in which the game would take them. */
export const WAYS = ["udp", "tcp", "tls"] as const;
export type Way = (typeof WAYS)[number];

/** What the computer and the way to the website say; needs no server and no account. */
export interface Here {
  browser: string;
  phone: boolean;
  tablet: boolean;
  /** Too old for the game, which then says so itself; the download is not tried either. */
  old: boolean;
  /** What else the game cannot do without, in plain words. */
  missing: string[];
  /** Without it there is no voice, and the game goes on. */
  webrtc: boolean;
  /** Name of the graphics chip; empty if the browser cannot draw the game at all. */
  chip: string;
  /** The processor does the work of the chip. */
  noChip: boolean;
  /**
   * The game's pictures: `small` compressed, `large` the original ones since this computer or this site has
   * no others, `broken` changed on the way, `blocked` did not come, `untried` in an old browser.
   */
  art: "small" | "large" | "broken" | "blocked" | "untried";
  /** About how long the game takes to load. */
  loadSeconds?: number;
  /** Whether the account service answers: for the lead's account, and for players' pages while the game server is off. Missing: not tried. */
  account?: boolean;
}

/**
 * The secure WebSocket to the game. `blocked` only if our own service reached the server at the same
 * time: otherwise it is `silent` (it did not start) or `unknown` (nobody could tell us).
 */
export type Game =
  | { is: "works"; median: number; worst: number }
  /** It opened, and broke off or went silent within the twenty seconds. */
  | { is: "unsteady" }
  /** `web`: other calls to the same server get through, so it is the WebSocket. */
  | { is: "blocked"; web: boolean }
  /** `refused`: our server does not take the ticket of our own service. */
  | { is: "silent" | "unknown" | "busy" | "refused" | "old" };

export interface Voice {
  /** `off`: our server has none now. `late`: it did not start in time. `untried`: nobody could ask. */
  is: "tried" | "off" | "late" | "untried";
  /** `none`: our server did not offer this way. Missing: it was not tried. */
  ways: Partial<Record<Way, boolean | "none">>;
}

export interface Found {
  here: Here;
  /** Missing: not tested, since that takes the game server. */
  game?: Game;
  voice?: Voice;
}

/** From here on a player feels that the answer comes late (`signalOf`: a weak connection). */
export const SLOW_MS = 250;
/** Longer than that and people give up. */
const LONG_LOAD_S = 120;

const voiceWorks = ({ ways }: Voice): boolean => WAYS.some((way) => ways[way] === true);
/** All three were tried, and none got through. Without one of them that cannot be said. */
const voiceBlocked = ({ is, ways }: Voice): boolean =>
  is === "tried" && WAYS.every((way) => ways[way] === false);

export type Tone = "good" | "part" | "bad" | "open";

/** The answer in one sentence. */
export function answer({ here, game, voice }: Found): { words: string; tone: Tone } {
  if (here.old) return { words: "This browser cannot show the game", tone: "bad" };
  const silent = !here.webrtc || (voice !== undefined && voiceBlocked(voice));
  if (here.art === "blocked" || here.art === "broken" || game?.is === "blocked") {
    return { words: "The game is blocked", tone: "bad" };
  }
  if (here.missing.length > 0 && !here.phone) {
    return { words: "This browser cannot show the game", tone: "bad" };
  }
  if (game?.is === "unsteady") {
    return { words: "The connection to the game breaks off", tone: "bad" };
  }
  if (game?.is === "works") {
    if (game.median > SLOW_MS) {
      const also = silent ? ", and voice will not work" : "";
      return { words: `The game works, but slowly${also}`, tone: "part" };
    }
    if (silent) {
      return { words: "The game works, voice will not", tone: "part" };
    }
    if (voice && voiceWorks(voice)) return { words: "Everything works", tone: "good" };
    return { words: "The game works, voice could not be tested", tone: "part" };
  }
  if (game) return { words: "The game could not be tested now", tone: "open" };
  return here.phone
    ? { words: "The website works on this phone", tone: "open" }
    : { words: `This ${here.tablet ? "tablet" : "computer"} can show the game`, tone: "open" };
}

/** What follows from it, in a sentence or two. */
export function meaning(found: Found): string[] {
  const { here, game, voice } = found;
  const said: string[] = [];
  if (here.old) {
    said.push("It is too old. Update it, or use a current Chrome or Edge.");
  } else if (here.art === "broken") {
    said.push("The game's pictures arrive damaged: something on the way changes them.");
  } else if (here.art === "blocked") {
    said.push("The game's pictures do not arrive on this computer.");
  } else if (game?.is === "blocked") {
    said.push(
      game.web
        ? "This computer reaches our game server, but the lasting connection that the game needs does not open. Send the text below to your IT department."
        : "Our game server is up and we can reach it, but this computer cannot. Send the text below to your IT department.",
    );
  }
  if (here.missing.length > 0 && !here.phone && !here.old) {
    said.push(`This browser lacks: ${here.missing.join(", ")}. A current Chrome or Edge has it.`);
  }
  if (game?.is === "unsteady") {
    said.push(
      "It opened and then stopped. Test again; if that stays so, a proxy or a VPN cuts it off. Send the text below to your IT department.",
    );
  }
  if (game?.is === "works") {
    if (game.median > SLOW_MS) {
      said.push("Every step comes with a delay that players will feel. Try it without the VPN.");
    }
    if (!here.webrtc) {
      said.push(
        "This browser has no voice connections (WebRTC), or they are switched off. The game goes on without; a current Chrome or Edge has them.",
      );
    } else if (voice && voiceBlocked(voice)) {
      said.push(
        "Use your usual call beside the game, or send the text below to your IT department.",
      );
    } else if (voice?.is === "off") said.push("Voice chat is switched off on our side just now.");
    else if (voice?.is === "late") {
      said.push(
        "Voice chat did not start on our side in time. That says nothing about your network.",
      );
    }
  }
  if (game?.is === "silent") {
    said.push(
      "Our game server did not start, or it has stopped. That says nothing about your network. Try again later.",
    );
  } else if (game?.is === "unknown") {
    said.push(
      "We could not find out whether our game server is up, so we cannot say whether your network lets it through. Check your connection and test again.",
    );
  } else if (game?.is === "busy") {
    said.push("Our game server takes no more tests just now. Try again in a few minutes.");
  } else if (game?.is === "refused") {
    said.push(
      "Our game server did not accept the test. That is a fault on our side and says nothing about your network. Please tell us.",
    );
  } else if (game?.is === "old") {
    said.push("Our game server is still the one from before an update. Try again in an hour.");
  }
  if (here.noChip && !here.old && here.missing.length === 0 && here.art !== "blocked") {
    said.push(
      "The browser draws without the graphics chip, so the game may stutter. Switch on hardware acceleration in its settings, or ask your IT department to.",
    );
  }
  if (here.phone) {
    said.push(
      "Players need a computer with a keyboard. What was tested holds for the network this phone is in.",
    );
  }
  if (here.tablet) {
    said.push(
      "The game opens on a tablet, but to play well players need a computer with a keyboard.",
    );
  }
  if (game && ["works", "blocked", "unsteady"].includes(game.is)) {
    said.push("This holds for this computer in the network it is in now.");
  } else if (!game)
    said.push("Whether the network lets the game and voice through is not tested yet.");
  return said;
}

export const WAY_NAMES: Record<Way, string> = {
  udp: "Voice, direct",
  tcp: "Voice, second way",
  tls: "Voice, way for strict networks",
};

export interface Line {
  name: string;
  says: string;
  tone: Tone;
}

export function hereLines(here: Here): Line[] {
  const { chip, noChip, old, missing, loadSeconds, art, account } = here;
  const time =
    loadSeconds === undefined
      ? ""
      : loadSeconds < 90
        ? `the game loads in about ${Math.max(Math.round(loadSeconds), 1)} s`
        : `the game takes about ${Math.round(loadSeconds / 60)} minutes to load`;
  const pictures = {
    small: "arrive in the small form",
    large: "arrive in the large form, which works too",
    broken: "arrive damaged",
    blocked: "do not arrive",
    untried: "not tested",
  }[art];
  const arrives = art === "small" || art === "large";
  return [
    {
      name: "Browser",
      says: old
        ? `${here.browser}, too old`
        : missing.length > 0
          ? `${here.browser}, lacks ${missing.join(", ")}`
          : here.browser,
      tone: old || missing.length > 0 ? "bad" : "good",
    },
    {
      name: "Graphics",
      says: !chip ? "cannot draw the game" : noChip ? "works without the graphics chip" : "works",
      tone: !chip ? "bad" : noChip ? "part" : "good",
    },
    {
      name: "The game's pictures",
      says: pictures,
      tone: arrives ? "good" : art === "untried" ? "open" : "bad",
    },
    ...(time
      ? [
          {
            name: "Download",
            says: time,
            tone: loadSeconds! > LONG_LOAD_S ? "part" : "good",
          } as const,
        ]
      : []),
    ...(account === undefined
      ? []
      : [
          {
            name: "Account service",
            says: account
              ? "answers"
              : "does not answer; the account page needs it, and players who open their link early",
            tone: account ? "good" : "part",
          } as const,
        ]),
  ];
}

const GAME_SAYS: Record<Game["is"], [string, Tone]> = {
  works: ["", "good"],
  unsteady: ["opens, then breaks off", "bad"],
  blocked: ["does not get through", "bad"],
  silent: ["not tested: our server is not up", "open"],
  unknown: ["not tested", "open"],
  busy: ["not tested: too many tests at once", "open"],
  refused: ["not tested: a fault on our side", "open"],
  old: ["not tested: our server is not up to date", "open"],
};
export function gameLine(game: Game): Line {
  const name = "Game connection";
  if (game.is !== "works") {
    const [says, tone] = GAME_SAYS[game.is];
    return { name, says, tone };
  }
  const { median, worst } = game;
  const slow = median > SLOW_MS;
  return {
    name,
    says: `${slow ? "slow" : "works"}: ${Math.round(median)} ms there and back, ${Math.round(worst)} at most`,
    tone: slow ? "part" : "good",
  };
}

export function voiceLines(voice: Voice): Line[] {
  if (voice.is !== "tried") {
    const says = {
      off: "switched off on our side",
      late: "not tested: it did not start on our side",
      untried: "not tested",
    }[voice.is];
    return [{ name: "Voice", says, tone: "open" }];
  }
  const works = voiceWorks(voice);
  return WAYS.map((way) => {
    const got = voice.ways[way];
    return {
      name: WAY_NAMES[way],
      says:
        got === undefined
          ? "not tested"
          : got === "none"
            ? "not offered by our server now"
            : got
              ? "works"
              : works
                ? "does not get through; not needed, another way works"
                : "does not get through",
      tone: got === true ? "good" : got !== false ? "open" : works ? "part" : "bad",
    };
  });
}

const NO_WEBRTC: Line = {
  name: "Voice",
  says: "this browser has no voice connections (WebRTC); the game goes on without",
  tone: "part",
};

export const hasLines = (found: Found): Line[] => [
  ...hereLines(found.here),
  ...(found.game ? [gameLine(found.game)] : []),
  ...(!found.here.webrtc ? [NO_WEBRTC] : found.voice ? voiceLines(found.voice) : []),
];

/** The names of our servers, as this page uses them. */
export interface Hosts {
  site: string;
  game: string;
  /** Voice comes in at the first and, where only port 443 is open, at the second. */
  voice: string;
  relay: string;
  account: string;
}

const TLS_NOTE =
  "The connection to it is encrypted but no web page: a proxy that opens encrypted connections has to leave this name alone.";

/** To be forwarded as it stands. `frames`: what the page that measures the game has said, if it ran. */
export function itText(found: Found, hosts: Hosts, when: Date, frames = ""): string {
  const { site, game, voice, relay, account } = hosts;
  const verdict = answer(found).words;
  const lines = [
    "Wickwardens, a team game in the browser: connection test",
    `Result: ${verdict}.`,
    `Tested: ${when.toISOString().slice(0, 16).replace("T", " ")} UTC, ${found.here.browser}`,
    "",
    "What was found",
    ...hasLines(found).map(({ name, says }) => `- ${name}: ${says}`),
    ...(frames ? [`- ${frames}`] : []),
  ];
  if (found.here.chip) lines.push(`- Graphics chip: ${found.here.chip}`);
  if (found.game?.is === "blocked") {
    lines.push(
      found.game.web
        ? `- HTTPS to ${game} gets through, the WebSocket (HTTP Upgrade) does not.`
        : `- No connection to ${game} at all, while our own service reached it.`,
    );
  }
  lines.push(
    "",
    "What has to be open, from the players' computers outwards",
    `- ${site}, TCP 443: HTTPS, the website and the game's files`,
    `- ${game}, TCP 443: HTTPS and a secure WebSocket (wss) that stays open for hours, the game`,
    "For voice chat, one of these three is enough:",
    `- ${voice}, UDP 7882: the best sound`,
    `- ${voice}, TCP 7881`,
    `- ${relay}, TCP 443: TLS (TURN). ${TLS_NOTE}`,
    `Voice also needs ${voice}, TCP 443 (wss), to begin.`,
    "For the team lead's account, and for players' pages while the game server is off:",
    `- ${account}, TCP 443: HTTPS, booking, sign-in and when a session begins`,
    "",
    "Please allow the names, not the IP addresses: the address of the game server is a new one at every start, and the server is off while nobody plays. Nothing comes in from outside, there are no connections between players, and nothing is installed.",
  );
  return lines.join("\n");
}

/** Why the part with the game server cannot run now, and when it can. Undefined if it can. */
export function whyNot(state: CheckState | "signed-out" | "offline"): string | undefined {
  if (state === "signed-out") {
    return "The game and voice themselves can be tested by your team lead, signed in to the account page: the game server sleeps while nobody plays.";
  }
  if (state === "offline") {
    return "Your account could not be asked, so the game and voice are left out. Check your connection, then reload this page.";
  }
  if (state.why === "no-session") {
    return "The game and voice themselves can be tested once you have requested a session or a free trial: the game server sleeps while nobody plays.";
  }
  if (state.why === "checks-used") {
    const when = new Date(state.again ?? Date.now()).toLocaleString("en-GB", {
      ...{ weekday: "long", hour: "2-digit", minute: "2-digit" },
    });
    return `The tests of the game and voice for today are used up. The next one is possible from ${when}.`;
  }
  return undefined;
}
