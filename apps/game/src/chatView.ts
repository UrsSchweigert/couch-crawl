/**
 * The chat with the others of the session: in the column on the right, or over the game behind a
 * button where there is no such column. Names and messages go in as text, never as HTML.
 */
import {
  HOST_SLOT,
  MAX_CHAT_LENGTH,
  PLAYER_COLORS,
  cleanChat,
  type ChatRefusal,
  type RosterEntry,
} from "@couch-crawl/protocol";
import { colorOf, cssColor } from "./playerColors";

/** "alone": local play. "waiting": not in the session yet. "closed": not in it any more. */
export type ChatState = "alone" | "waiting" | "open" | "muted" | "closed";

const ABOUT: Partial<Record<ChatState, string>> = {
  alone: "You play alone here. In a session you can write to the others.",
  waiting: "Opens when you have joined.",
};
const NOTES: Partial<Record<ChatState, string>> = {
  muted: "The team lead has muted you. You can still read.",
  closed: "You are no longer connected.",
};
const REFUSED: Record<ChatRefusal, string> = {
  fast: "Not sent: too many messages at once. Wait a moment.",
  muted: "Not sent: the team lead has muted you.",
};
/** Older lines go. */
const MAX_LINES = 100;
/** Someone who has scrolled up further than this is reading, and is left there. */
const AT_END = 30;

export class ChatView {
  private readonly panel = document.querySelector<HTMLElement>("#chat")!;
  private readonly opener = document.querySelector<HTMLButtonElement>("#chat-open")!;
  private readonly about = this.panel.querySelector<HTMLElement>(".about")!;
  private readonly log = this.panel.querySelector<HTMLElement>(".log")!;
  private readonly form = this.panel.querySelector("form")!;
  private readonly input = this.panel.querySelector("input")!;
  private readonly note = this.panel.querySelector<HTMLElement>(".note")!;
  private state: ChatState | undefined;
  private unread = 0;

  constructor(send: (text: string) => void) {
    this.input.maxLength = MAX_CHAT_LENGTH;
    this.form.onsubmit = (event) => {
      event.preventDefault();
      this.leave();
      // What cannot be sent now stays in the field.
      if (this.state !== "open") return;
      const text = cleanChat(this.input.value);
      this.input.value = "";
      if (text) send(text);
    };
    this.input.oninput = () => this.explain("");
    this.panel.onkeydown = (event) => {
      if (event.key === "Escape" && !event.isComposing) this.close();
    };
    // Open as long as somebody types, whatever becomes of the window.
    this.panel.addEventListener("focusin", () => this.toggle(true));
    this.panel.addEventListener("focusout", () => {
      if (document.body.dataset.around === "both") this.toggle(false);
    });
    this.panel.querySelector<HTMLButtonElement>(".close")!.onclick = () => this.close();
    this.opener.onclick = () => {
      this.opener.blur();
      const open = !this.visible;
      // In a column of its own it is there until it is turned off.
      this.panel.classList.toggle("off", !open);
      this.toggle(open);
      // On a phone the keyboard would hide what there is to read.
      if (open && !window.matchMedia("(pointer: coarse)").matches) this.input.focus();
    };
    // A larger window may have a column for it.
    window.addEventListener("resize", () => {
      if (this.visible) this.count(0);
      this.reflect();
    });
    // What the keyboard of a phone leaves of the page.
    const seen = window.visualViewport;
    const measure = (): void =>
      document.documentElement.style.setProperty("--seen", `${seen!.height}px`);
    seen?.addEventListener("resize", measure);
    if (seen) measure();
  }

  /** The next keys are a message. */
  write(): void {
    if (this.state !== "open") return;
    this.panel.classList.remove("off");
    this.toggle(true);
    this.input.focus();
  }

  /** Off the game; in its column it stays. */
  close(): void {
    if (this.panel.contains(document.activeElement)) this.leave();
    this.toggle(false);
  }

  get open(): boolean {
    return this.panel.classList.contains("open");
  }

  /** Once per drawn frame. */
  show(state: ChatState): void {
    // The page can be laid out anew at any time, and with that the chat gains or loses its column.
    this.reflect();
    if (state === this.state) return;
    this.state = state;
    const talking = ABOUT[state] === undefined;
    this.about.textContent = ABOUT[state] ?? "";
    this.about.hidden = talking;
    this.form.hidden = this.opener.hidden = !talking;
    // Not disabled: that would take the focus, and the rest of a word would steer the hero.
    this.input.readOnly = state !== "open";
    this.explain("");
    this.reflect();
  }

  add({ slot, name, color }: RosterEntry, text: string, own: boolean): void {
    const { scrollHeight, scrollTop, clientHeight } = this.log;
    const atEnd = scrollHeight - scrollTop - clientHeight < AT_END;
    const line = document.createElement("p");
    const [flag, who, what] = (["i", "b", "span"] as const).map((tag) =>
      document.createElement(tag),
    ) as [HTMLElement, HTMLElement, HTMLElement];
    flag.style.background = cssColor(
      slot === HOST_SLOT ? colorOf(slot) : (PLAYER_COLORS[color] ?? 0xffffff),
    );
    who.textContent = name;
    what.textContent = text;
    // Each in its own direction of writing.
    who.dir = what.dir = "auto";
    line.append(flag, who, " ", what);
    this.log.append(line);
    if (this.log.childElementCount > MAX_LINES) this.log.firstElementChild!.remove();
    if (atEnd || own) this.log.scrollTop = this.log.scrollHeight;
    if (own) this.explain("");
    else if (!this.visible) this.count(this.unread + 1);
  }

  /** An own line has not been passed on: it goes back into the field. */
  refused(reason: ChatRefusal, text: string): void {
    if (!this.input.value) this.input.value = text;
    this.explain(REFUSED[reason]);
  }

  private explain(text: string): void {
    this.note.textContent = text || (NOTES[this.state!] ?? "");
  }

  /** The keys belong to the game again. */
  private leave(): void {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }

  /** Over the game, where there is no column for it. */
  private toggle(open: boolean): void {
    const was = this.visible;
    this.panel.classList.toggle("open", open);
    this.reflect();
    if (!open || was) return;
    this.count(0);
    this.log.scrollTop = this.log.scrollHeight;
  }

  /** The button is pressed while the chat is to be seen. */
  private reflect(): void {
    const pressed = String(this.visible);
    if (this.opener.ariaPressed === pressed) return;
    this.opener.ariaPressed = pressed;
    if (pressed === "true") this.count(0);
  }

  private get visible(): boolean {
    return this.panel.getClientRects().length > 0;
  }

  private count(unread: number): void {
    this.unread = unread;
    this.opener.textContent = unread > 0 ? `Chat (${unread} new)` : "Chat";
  }
}
