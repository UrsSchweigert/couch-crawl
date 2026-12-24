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
  sessionFromAddress,
  takesPictures,
  waitForStart,
} from "./connect";
import { chooseIdentity } from "./identity";
import { hostKeyIn, playersLink } from "./link";
import { ClientNet } from "./netcode";
import { CHECK_MS, Rejoin } from "./rejoin";
import { PICTURES_TEXT } from "./pictures";
import { browser, nameIn, read, rememberName, tab, wishedColor, write } from "./profile";
import { mountMicCheck } from "./voiceView";

/** The host has a place of their own: the same browser may play as well. */
const tokenKey = (code: string, host?: string): string =>
  `cc.${host === undefined ? "token" : "host"}.${code}`;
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
    void navigator.locks.request(`cc.${token}`, { ifAvailable: true }, (lock) => {
      resolve(lock !== null);
      return lock ? new Promise<never>(() => {}) : undefined;
    });
  });
}

export async function joinFromAddress(): Promise<ClientNet> {
  const code = await sessionFromAddress();
  const host = hostKeyIn(window.location.href);
  // The host's link differs only after the "#": pasted into an open tab it would not load anew.
  window.addEventListener("hashchange", () => {
    if (hostKeyIn(window.location.href) !== host) window.location.reload();
  });
  const key = tokenKey(code, host);
  const open = await waitForStart(code);
  mountHostPanel(code);
  const own = read(tab, key);
  const stored = read(browser, key);
  // The tab's own name on a reload: another tab may have changed the browser's since.
  const { name, heroClass } =
    own === undefined && open === "join"
      ? await askPlayer(host !== undefined)
      : { name: nameIn(tab), heroClass: undefined };
  // After a removal another tab presents the removed token too, and is refused with it.
  const { token, takeover } =
    host === undefined && read(browser, removedKey(code))
      ? { token: own ?? stored, takeover: false }
      : await chooseIdentity(own, stored, claim);
  // A duplicated tab is a new player with this tab's storage: its microphone stays off.
  if (own !== undefined && token !== own) write(tab, MIC_STORE, "0");
  // A second player in this browser must not overwrite the first one's token.
  const secondPlayer = token === undefined && stored !== undefined;
  const now = (): number => performance.now();
  const net = new ClientNet(connection(code), now);
  net.onWelcome = (welcomed) => {
    if (welcomed !== token) void claim(welcomed);
    write(tab, key, welcomed);
    if (!secondPlayer) write(browser, key, welcomed);
  };
  if (host === undefined) net.onRemoved = () => write(browser, removedKey(code), "1");
  // Here and not on the welcome, which comes again: the name may have changed since.
  rememberName(tab, name);
  net.join(name, token, takeover, heroClass, wishedColor(), host);
  const rejoin = new Rejoin(net, {
    server: () => askServer(code),
    account: accountAsker(code),
    join: () => {
      net.reconnect(connection(code));
      // Once let in, the token is this tab's own: a connection still using it is the lost one.
      if (net.token === undefined) net.join(name, token, takeover, heroClass, wishedColor(), host);
      else net.join(nameIn(tab), net.token, true, net.heroClass, wishedColor(), host);
    },
    now,
  });
  // Not from the drawing loop: a hidden tab draws nothing.
  setInterval(() => rejoin.check(), CHECK_MS);
  window.addEventListener("online", () => rejoin.hurry());
  return net;
}

function askPlayer(
  host: boolean,
): Promise<{ name: string; heroClass: HeroClassValue | undefined }> {
  const form = document.querySelector<HTMLFormElement>("#join")!;
  const input = form.querySelector<HTMLInputElement>("input[name=name]")!;
  const link = form.querySelector<HTMLInputElement>("input[name=link]")!;
  input.maxLength = MAX_NAME_LENGTH;
  input.value = nameIn(browser);
  const chosen = mountClassChoice(form.querySelector<HTMLElement>(".classes")!);
  const microphone = micCheck(form.querySelector<HTMLElement>(".mic")!);
  const pictures = form.querySelector<HTMLElement>(".pictures")!;
  pictures.textContent = PICTURES_TEXT;
  pictures.hidden = !takesPictures;
  link.value = playersLink(window.location.href);
  link.onfocus = () => link.select();
  if (host) {
    form.querySelector("h1")!.textContent = "Join as the host";
    form.querySelector<HTMLElement>("fieldset")!.hidden = true;
    form.querySelector<HTMLElement>(".ghost")!.hidden = false;
  }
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
