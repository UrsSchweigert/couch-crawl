/** What the account page and the operator panel share: DOM helpers, sign-in and the second tap. */
import { ApiError, type AccountApi } from "./api";
import { keepProof, knownProofs } from "./known";

/** One sign-in for both pages. */
export const TOKEN_KEY = "cc.account.token";
export const storedToken = (): string | undefined => localStorage.getItem(TOKEN_KEY) ?? undefined;

const CONFIRM_MS = 4000;
/** Where the button says more than its name, that has to be read first. */
const READ_MS = 10_000;

export const byId = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

export function element<K extends keyof HTMLElementTagNameMap>(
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
 * Buttons that do their work only on the second tap. `render` draws the page again when one is
 * armed or lets go, and has to set those buttons up again.
 */
export function confirmer(render: () => void) {
  let armed = "";
  let timer: ReturnType<typeof setTimeout> | undefined;
  return {
    /** What waits for its second tap, or empty. */
    get armed(): string {
      return armed;
    },
    reset(): void {
      clearTimeout(timer);
      armed = "";
    },
    /**
     * `id` says what would be done; another one does not count as the second tap. `outcome`: what
     * will happen then, to be read before it.
     */
    twice(
      button: HTMLButtonElement,
      id: string,
      label: string,
      work: () => void,
      outcome = "",
    ): void {
      const asked = `Confirm: ${label.charAt(0).toLowerCase()}${label.slice(1)}${outcome && `, ${outcome}`}`;
      button.textContent = armed === id ? asked : label;
      button.onclick = () => {
        clearTimeout(timer);
        if (armed === id) {
          armed = "";
          button.textContent = label;
          work();
          return;
        }
        armed = id;
        render();
        timer = setTimeout(
          () => {
            armed = "";
            render();
          },
          outcome ? READ_MS : CONFIRM_MS,
        );
      };
    },
  };
}

export interface SignInPage {
  api: AccountApi;
  /** Shows the step: asking for the address, or for the code. */
  show(step: "ask-code" | "enter-code"): void;
  /** Runs one thing that was asked for, with its button off and its refusal on the page. */
  act(button: HTMLButtonElement | null, work: () => Promise<void>): Promise<void>;
  /** Once somebody is signed in. */
  enter(): Promise<void>;
  problem: HTMLElement;
}

/** The field always takes both: the six digits, or the long code of the last mail for a while. */
function askFor(what: "digits" | "long", code: HTMLInputElement): void {
  const long = what === "long";
  document.querySelector("label[for=code]")!.textContent = long
    ? "The long code from the newest mail"
    : "The 6 digits from the mail";
  code.inputMode = long ? "text" : "numeric";
  code.value = "";
}

/** Why there is no new code; the last mail may have a code for this, so it is not the end. */
const NO_NEW_CODE: Record<string, (address: string) => string> = {
  "codes-used": (address) =>
    `Many codes were asked for with ${address}, so we send no more for now. ` +
    "The newest mail from us has a long code: it signs you in here. " +
    "If you have used it already, try again later.",
  "too-many": () =>
    "We send no new code right now. If the newest mail from us has a code that you have not used, " +
    "enter it here. Otherwise wait a while and ask again.",
};

/** Wires the forms `#ask-code` and `#enter-code`. */
export function wireSignIn({ api, show, act, enter, problem }: SignInPage): void {
  const askCode = byId<HTMLFormElement>("ask-code");
  const enterCode = byId<HTMLFormElement>("enter-code");
  const email = byId<HTMLInputElement>("email");
  const code = byId<HTMLInputElement>("code");
  /** Which code this page waits for. */
  let ticket = "";
  askCode.onsubmit = (event) => {
    event.preventDefault();
    void act(askCode.querySelector("button"), async () => {
      const address = email.value.trim();
      try {
        ({ ticket } = await api.sendCode(address, knownProofs()));
        byId("sent-to").textContent = `We mailed a code to ${address}.`;
        askFor("digits", code);
      } catch (error) {
        const words = error instanceof ApiError ? NO_NEW_CODE[error.reason] : undefined;
        if (!words) throw error;
        byId("sent-to").textContent = words(address);
        askFor("long", code);
      }
      show("enter-code");
      code.focus();
    });
  };
  enterCode.onsubmit = (event) => {
    event.preventDefault();
    void act(enterCode.querySelector("button"), async () => {
      const { token, known } = await api.signIn(email.value.trim(), code.value.trim(), ticket);
      localStorage.setItem(TOKEN_KEY, token);
      keepProof(known);
      await enter();
    });
  };
  byId("other-email").onclick = () => {
    problem.textContent = "";
    show("ask-code");
  };
}
