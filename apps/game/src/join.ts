/**
 * The join screen of the online mode: the invite link, the name and the class. A reload of the same tab
 * skips it. The token that restores a hero is kept per tab and per browser; see `identity.ts`.
 */
import { MAX_NAME_LENGTH, cleanName, type HeroClassValue } from "@couch-crawl/protocol";
import { mountClassChoice } from "./classPicker";
import { gameServer } from "@couch-crawl/admin/config";
import {
  accountAsker,
  askServer,
  connection,
  mountHostPanel,
  personalOnly,
  sessionFromAddress,
  takesPictures,
  waitForStart,
} from "./connect";
import { failuresGoTo, reportFailure } from "./failures";
import { identityFor } from "./identity";
import { loading } from "./loadingScreen";
import { mountLanguageChoice } from "./languageChoice";
import { JOINING } from "./loadingWords";
import { hostKeyIn, playersLink, seatIn } from "./link";
import { ClientNet } from "./netcode";
import { CHECK_MS, Rejoin } from "./rejoin";
import { PICTURES_TEXT } from "./pictures";
import { browser, forget, nameIn, read, rememberName, tab, wishedColor, write } from "./profile";
import { mountMicCheck } from "./voiceView";

/** The host has a place of their own: the same browser may play as well. */
const tokenKey = (code: string, host?: string): string =>
  `cc.${host === undefined ? "token" : "host"}.${code}`;
/** The personal link this tab or browser has joined with. */
const seatKey = (code: string): string => `cc.seat.${code}`;
/** The token with which somebody was removed in this browser. */
const removedKey = (code: string): string => `cc.removed.${code}`;
/** "1" while this tab's player wants to be heard: a reload keeps it, a new tab does not. */
export const MIC_STORE = "cc.mic";

/** The check of the microphone, shown if the server has voice chat. */
function micCheck(section: HTMLElement): () => boolean {
  let wish = (): boolean => false;
  let over = false;
  section.hidden = true;
  fetch(`${gameServer().http}/voice`, { signal: AbortSignal.timeout(5000) })
    .then((response) => response.json() as Promise<{ voice?: boolean }>)
    .then(({ voice }) => {
      if (voice && !over) wish = mountMicCheck(section);
    })
    // No voice chat then.
    .catch(() => {});
  return () => {
    over = true;
    return wish();
  };
}

/** Holds the lock of a token until the tab closes. False if another tab holds it. */
function claim(token: string): Promise<boolean | undefined> {
  if (!navigator.locks) return Promise.resolve(undefined);
  return new Promise((resolve) => {
    navigator.locks
      .request(`cc.${token}`, { ifAvailable: true }, (lock) => {
        resolve(lock !== null);
        return lock ? new Promise<never>(() => {}) : undefined;
      })
      // Safari says so when the tab closes; a browser that allows no locks says so at once.
      .catch(() => resolve(undefined));
  });
}

export async function joinFromAddress(): Promise<ClientNet> {
  const code = await sessionFromAddress();
  const host = hostKeyIn(window.location.href);
  const personal = seatIn(window.location.href);
  const seat = personal?.seat;
  // These links differ only after the "#": pasted into an open tab they would not load anew.
  window.addEventListener("hashchange", () => {
    const { href } = window.location;
    if (hostKeyIn(href) !== host || seatIn(href)?.seat !== seat) window.location.reload();
  });
  const key = seat === undefined ? tokenKey(code, host) : seatKey(code);
  const open = await waitForStart(code);
  mountHostPanel(code);
  const own = read(tab, key);
  const stored = read(browser, key);
  const known = seat === undefined ? own !== undefined : own === seat;
  // The server says at once that this link is switched off: no name is typed for nothing.
  const shut = personalOnly && [host, seat, own, stored].every((way) => way === undefined);
  // No name is asked for behind the words that the game could not start.
  await loading.unlessFailed();
  const asked = !known && !shut && open === "join";
  // The name of the invitation, unless this browser has joined with it under another one.
  const invited = stored === seat ? undefined : personal?.name;
  // The tab's own name on a reload: another tab may have changed the browser's since.
  const { name, heroClass } = asked
    ? await askPlayer(host !== undefined, invited || nameIn(browser), seat !== undefined)
    : { name: nameIn(tab), heroClass: undefined };
  loading.say(JOINING);
  const removed = host === undefined ? read(browser, removedKey(code)) : undefined;
  const { token, takeover } = await identityFor({ seat, own, stored, removed }, claim);
  // A duplicated tab is a new player with this tab's storage: its microphone stays off.
  if (!asked && own !== undefined && token !== own) write(tab, MIC_STORE, "0");
  // A second player in this browser must not overwrite the first one's token.
  const secondPlayer = token === undefined && stored !== undefined;
  // Not `randomUUID`, which plain http on another host does not have.
  const page = [...crypto.getRandomValues(new Uint8Array(12))]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
  const now = (): number => performance.now();
  const net = new ClientNet(connection(code), now);
  net.onWelcome = (welcomed) => {
    if (welcomed !== token) void claim(welcomed);
    // The server was started again and knows of no removal.
    if (token !== undefined && token === removed) forget(browser, removedKey(code));
    write(tab, key, welcomed);
    failuresGoTo((failure) => net.tellFailure(failure));
    if (!secondPlayer) write(browser, key, welcomed);
  };
  if (host === undefined) {
    net.onRemoved = () => {
      const refused = net.token ?? token;
      if (refused !== undefined) write(browser, removedKey(code), refused);
    };
  }
  // Here and not on the welcome, which comes again: the name may have changed since.
  rememberName(tab, name);
  const enter = (again: boolean): void =>
    net.join(name, token, takeover, heroClass, wishedColor(), host, page, again);
  enter(false);
  const rejoin = new Rejoin(net, {
    server: () => askServer(code),
    account: accountAsker(code),
    join: () => {
      net.reconnect(connection(code));
      // Once let in, the token is this tab's own: a connection still using it is the lost one.
      if (net.token === undefined) enter(true);
      else net.join(nameIn(tab), net.token, true, net.heroClass, wishedColor(), host, page, true);
    },
    failed: () => reportFailure("out"),
    now,
  });
  // Not from the drawing loop: a hidden tab draws nothing.
  setInterval(() => rejoin.check(), CHECK_MS);
  window.addEventListener("online", () => rejoin.hurry());
  return net;
}

function askPlayer(
  host: boolean,
  name: string,
  /** They came by a link of their own: there is none to pass on. */
  personal: boolean,
): Promise<{ name: string; heroClass: HeroClassValue | undefined }> {
  const form = document.querySelector<HTMLFormElement>("#join")!;
  const input = form.querySelector<HTMLInputElement>("input[name=name]")!;
  const link = form.querySelector<HTMLInputElement>("input[name=link]")!;
  input.maxLength = MAX_NAME_LENGTH;
  input.value = name;
  const chosen = mountClassChoice(form.querySelector<HTMLElement>(".classes")!);
  mountLanguageChoice(form.querySelector<HTMLSelectElement>("select[name=language]")!);
  const microphone = micCheck(form.querySelector<HTMLElement>(".mic")!);
  const pictures = form.querySelector<HTMLElement>(".pictures")!;
  pictures.textContent = PICTURES_TEXT;
  pictures.hidden = !takesPictures;
  link.value = playersLink(window.location.href);
  link.onfocus = () => link.select();
  link.closest("label")!.hidden = personal;
  if (host) {
    form.querySelector("h1")!.textContent = "Join as the host";
    form.querySelector<HTMLElement>("fieldset")!.hidden = true;
    form.querySelector<HTMLElement>(".ghost")!.hidden = false;
  }
  loading.hide();
  form.hidden = false;
  input.focus();
  return new Promise((resolve) => {
    form.onsubmit = (event) => {
      event.preventDefault();
      const name = cleanName(input.value);
      rememberName(browser, name);
      write(tab, MIC_STORE, microphone() ? "1" : "0");
      form.hidden = true;
      input.blur();
      resolve({ name, heroClass: chosen() });
    };
  });
}
