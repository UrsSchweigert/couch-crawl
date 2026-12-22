/**
 * The join screen of the online mode: the invite link, the name and the class. A reload of the same tab
 * skips it. The token that restores a hero is kept per tab and per browser; see `identity.ts`.
 */
import { MAX_NAME_LENGTH, cleanName, type HeroClassValue } from "@couch-crawl/protocol";
import { mountClassChoice } from "./classPicker";
import { connect, mountHostPanel, sessionFromAddress } from "./connect";
import { chooseIdentity } from "./identity";
import type { ClientNet } from "./netcode";
import { browser, nameIn, read, rememberName, tab, wishedColor, write } from "./profile";

const tokenKey = (code: string): string => `cc.token.${code}`;
const removedKey = (code: string): string => `cc.removed.${code}`;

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
  mountHostPanel(code);
  const own = read(tab, tokenKey(code));
  const stored = read(browser, tokenKey(code));
  // The tab's own name on a reload: another tab may have changed the browser's since.
  const { name, heroClass } =
    own === undefined ? await askPlayer() : { name: nameIn(tab), heroClass: undefined };
  // After a removal another tab presents the removed token too, and is refused with it.
  const { token, takeover } = read(browser, removedKey(code))
    ? { token: own ?? stored, takeover: false }
    : await chooseIdentity(own, stored, claim);
  // A second player in this browser must not overwrite the first one's token.
  const secondPlayer = token === undefined && stored !== undefined;
  const net = connect(code);
  net.onWelcome = (welcomed) => {
    if (welcomed !== token) void claim(welcomed);
    write(tab, tokenKey(code), welcomed);
    if (!secondPlayer) write(browser, tokenKey(code), welcomed);
  };
  net.onRemoved = () => write(browser, removedKey(code), "1");
  // Here and not on the welcome, which comes again: the name may have changed since.
  rememberName(tab, name);
  net.join(name, token, takeover, heroClass, wishedColor());
  return net;
}

function askPlayer(): Promise<{ name: string; heroClass: HeroClassValue | undefined }> {
  const form = document.querySelector<HTMLFormElement>("#join")!;
  const input = form.querySelector<HTMLInputElement>("input[name=name]")!;
  const link = form.querySelector<HTMLInputElement>("input[name=link]")!;
  input.maxLength = MAX_NAME_LENGTH;
  input.value = nameIn(browser);
  const chosen = mountClassChoice(form.querySelector<HTMLElement>(".classes")!);
  link.value = window.location.href;
  link.onfocus = () => link.select();
  form.hidden = false;
  input.focus();
  return new Promise((resolve) => {
    form.onsubmit = (event) => {
      event.preventDefault();
      const name = cleanName(input.value);
      rememberName(browser, name);
      form.hidden = true;
      input.blur();
      resolve({ name, heroClass: chosen() });
    };
  });
}
