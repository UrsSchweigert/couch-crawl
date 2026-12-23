/** What the account page and the operator panel share: DOM helpers, sign-in and the second tap. */
import type { AccountApi } from "./api";

/** One sign-in for both pages. */
export const TOKEN_KEY = "cc.account.token";
export const storedToken = (): string | undefined => localStorage.getItem(TOKEN_KEY) ?? undefined;

const CONFIRM_MS = 4000;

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
    /** `id` says what would be done; another one does not count as the second tap. */
    twice(button: HTMLButtonElement, id: string, label: string, work: () => void): void {
      const asked = `Confirm: ${label.charAt(0).toLowerCase()}${label.slice(1)}`;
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
        timer = setTimeout(() => {
          armed = "";
          render();
        }, CONFIRM_MS);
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

/** Wires the forms `#ask-code` and `#enter-code`. */
export function wireSignIn({ api, show, act, enter, problem }: SignInPage): void {
  const askCode = byId<HTMLFormElement>("ask-code");
  const enterCode = byId<HTMLFormElement>("enter-code");
  const email = byId<HTMLInputElement>("email");
  const code = byId<HTMLInputElement>("code");
  askCode.onsubmit = (event) => {
    event.preventDefault();
    void act(askCode.querySelector("button"), async () => {
      await api.sendCode(email.value.trim());
      byId("sent-to").textContent = `We mailed a code to ${email.value.trim()}.`;
      code.value = "";
      show("enter-code");
      code.focus();
    });
  };
  enterCode.onsubmit = (event) => {
    event.preventDefault();
    void act(enterCode.querySelector("button"), async () => {
      const { token } = await api.signIn(email.value.trim(), code.value.trim());
      localStorage.setItem(TOKEN_KEY, token);
      await enter();
    });
  };
  byId("other-email").onclick = () => {
    problem.textContent = "";
    show("ask-code");
  };
}
