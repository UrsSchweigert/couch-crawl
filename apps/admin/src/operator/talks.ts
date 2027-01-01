/**
 * Mails to the public address, and the operator's answers to them. What arrives is a stranger's: it
 * goes in as text, and nothing in it is a link, a picture or a file.
 */
import { reasonOf } from "../account/api";
import { byId, confirmer, element } from "../account/ui";
import { timeOfDay } from "../account/words";
import type { OperatorApi, TalkLine, TalkMail, TalksState } from "./api";
import { operatorProblem } from "./hours";
import type { Panel } from "./panel";
import { shortDay } from "./table";

export const MAILS = "#mails";
/** The conversation that the address of the page names. */
export const talkIn = (hash: string): string | undefined =>
  /^#mails\/([0-9a-f]{16})$/.exec(hash)?.[1];
export const inMails = (hash: string): boolean => hash === MAILS || talkIn(hash) !== undefined;

const whenText = (iso: string): string => `${shortDay(iso)}, ${timeOfDay(iso)}`;

/** What is not set up yet, and what to do about it; empty if all is. */
export function missingText({ address, receiving, answering }: TalksState): string {
  if (!receiving) {
    return (
      `Mails to ${address} do not arrive here yet. Run infra/aws/setup_replies.py once, then again ` +
      "with --contact, and with --answer to answer them here."
    );
  }
  if (answering) return "";
  return (
    "Answering from here is not set up yet. Run infra/aws/setup_replies.py --answer once. Until then " +
    "answer the copy in your own mailbox: that answer shows the address of your mailbox."
  );
}

/** That some are not there any more, though nobody deleted them; empty if none went. */
export function droppedText({ dropped }: Pick<TalksState, "dropped">): string {
  if (!dropped) return "";
  const { n, at } = dropped;
  return (
    `${n === 1 ? "1 conversation was" : `${n} conversations were`} deleted here for lack of room, ` +
    `the last about ${shortDay(at)}. The copies in your own mailbox are still there.`
  );
}

/** What has to be known about a mail before it is believed or answered. */
export function cautions(mail: TalkMail, first: TalkMail | undefined): string[] {
  const { ours, unsure, returned, why, auto, doubt, forwarded, files } = mail;
  if (ours && returned) {
    return [
      "This answer came back: it was not delivered.",
      ...(why ? [`The mail server says: ${why}`] : []),
    ];
  }
  if (ours) return unsure ? ["It is not known whether this answer went out."] : [];
  return [
    ...(auto ? ["An automatic answer."] : []),
    ...(mail.with ? [] : ["It came without a usable address, so it cannot be answered."]),
    ...(doubt === "fails" ? ["Careful: the checks speak against this sender."] : []),
    ...(doubt === "unproven" ? ["Nothing proves that it comes from this address."] : []),
    ...(first && mail.with !== first.with ? ["Not from the address that began this."] : []),
    ...(forwarded ? [] : ["The copy is not in your own mailbox yet."]),
    ...(files.length > 0
      ? [`Files: ${files.join(", ")}. Open them in the copy in your own mailbox.`]
      : []),
  ];
}

/** What goes out with an answer. Words of somebody who may not be the sender do not. */
export function fromText(address: string, doubt?: TalkMail["doubt"]): string {
  if (!doubt) return `It goes out from ${address}, as text, with the mail it answers quoted below.`;
  const why =
    doubt === "fails"
      ? "because the checks speak against its sender: it may have been written by somebody else"
      : "because nothing proves that it comes from this address";
  return `It goes out from ${address}, as text. The mail and its subject are left out, ${why}.`;
}

/** The mail that an answer goes to, if nobody has chosen one. */
export function newestOf(mails: readonly TalkMail[]): TalkMail | undefined {
  const theirs = mails.filter(({ ours }) => !ours);
  return theirs.filter(({ auto }) => !auto).at(-1) ?? theirs.at(-1);
}

const SEND = "Send the answer";

interface Draft {
  text: string;
  /** The mail that it answers: it stays that one when a newer one arrives. */
  mail?: string;
  /** The last try: the same text again is the same answer, and goes out once. */
  tried?: { id: string; text: string; mail: string };
}

export function talkPanel(api: OperatorApi, panel: Panel) {
  const button = byId("to-mails");
  const view = byId("mails-view");
  const list = byId("talk-list");
  const only = byId<HTMLInputElement>("only-waiting");
  const pane = byId("talk");
  const form = byId<HTMLFormElement>("talk-form");
  const field = byId<HTMLTextAreaElement>("talk-text");
  const send = byId<HTMLButtonElement>("talk-send");
  const settle = byId<HTMLButtonElement>("talk-settle");
  const remove = byId<HTMLButtonElement>("talk-delete");
  const confirm = confirmer(() => render());

  let state: TalksState | undefined;
  let talks: TalkLine[] = [];
  let chosen: string | undefined;
  /** What is shown of it. */
  let talk: { id: string; subject: string; mails: TalkMail[] } | undefined;
  const drafts = new Map<string, Draft>();
  let loads = 0;
  let sending = false;
  let drawn = "";

  const draftOf = (id: string): Draft => {
    const draft = drafts.get(id) ?? { text: "" };
    drafts.set(id, draft);
    return draft;
  };

  function line(talk: TalkLine): HTMLElement {
    const { id, subject, with: who, at, mails, waits, returned } = talk;
    const row = element("li");
    const link = element("a");
    link.href = `${MAILS}/${id}`;
    if (id === chosen) link.setAttribute("aria-current", "true");
    const title = element("b", subject || "(no subject)");
    title.dir = "auto";
    const head = element("span", "", "head");
    head.append(element("time", whenText(at)));
    if (waits) head.append(element("span", returned ? "Came back" : "Unanswered", "tag"));
    const from = `${who || "Unknown address"}${mails > 1 ? `, ${mails} mails` : ""}`;
    link.append(head, title, element("span", from, "who"));
    row.append(link);
    return row;
  }

  function item(mail: TalkMail, target: string | undefined, several: boolean): HTMLElement {
    const row = element("li", "", mail.ours ? "ours" : "");
    const head = element("p", "", "head");
    const who = mail.ours ? `Your answer to ${mail.with}` : mail.with || "Unknown address";
    head.append(element("b", who), element("time", whenText(mail.at)));
    const text = element("pre", mail.text ?? "The text is not there any more.");
    text.dir = "auto";
    row.append(head, ...cautions(mail, talk?.mails[0]).map((words) => element("p", words, "warn")));
    row.append(text);
    if (mail.quoted) {
      const more = element("details");
      const quoted = element("pre", mail.quoted);
      quoted.dir = "auto";
      more.append(element("summary", "Quoted below it"), quoted);
      row.append(more);
    }
    if (several && state?.answering && !mail.ours && mail.with && mail.id !== target) {
      const choose = element("button", "Answer this one");
      choose.type = "button";
      choose.onclick = () => {
        draftOf(talk!.id).mail = mail.id;
        render();
        field.focus();
      };
      row.append(choose);
    }
    return row;
  }

  const targetOf = (): TalkMail | undefined => {
    if (!talk) return undefined;
    const { mail } = draftOf(talk.id);
    return talk.mails.find(({ id }) => id === mail) ?? newestOf(talk.mails);
  };

  function render(): void {
    byId("mails-title").textContent = state ? `Mails to ${state.address}` : "Mails";
    byId("mails-missing").textContent = state ? missingText(state) : "";
    byId("mails-dropped").textContent = state ? droppedText(state) : "";
    view.classList.toggle("one", chosen !== undefined);
    const shown = only.checked ? talks.filter((t) => t.waits || t.id === chosen) : talks;
    byId("no-talk").textContent = !state
      ? "Loading…"
      : shown.length > 0
        ? ""
        : talks.length > 0
          ? "Every mail is answered."
          : "No mail yet.";
    const waits = talks.find(({ id }) => id === chosen)?.waits ?? false;
    byId("talk-none").hidden = chosen !== undefined;
    byId("talk-one").hidden = !talk;
    settle.hidden = !waits;
    confirm.twice(remove, `talk:${chosen}`, "Delete", () => void drop(), "with all its mails");
    const target = targetOf();
    form.hidden = !state?.answering || !target?.with;
    if (target) {
      byId("talk-to").textContent = `To ${target.with}, about the mail of ${whenText(target.at)}`;
    }
    if (state) byId("talk-from").textContent = fromText(state.address, target?.doubt);
    if (target?.doubt === "fails") {
      send.type = "button";
      const ask = "although the checks speak against the sender";
      confirm.twice(send, `answer:${target.id}`, SEND, () => form.requestSubmit(), ask);
    } else {
      send.type = "submit";
      send.onclick = null;
      send.textContent = SEND;
    }
    send.disabled = sending;
    // The lists only if they have changed: what is open or has the focus stays as it is.
    const now = JSON.stringify([shown, chosen, talk, target?.id, state]);
    if (now === drawn) return;
    drawn = now;
    const focused = (document.activeElement as HTMLAnchorElement | null)?.closest("#talk-list a");
    const href = focused?.getAttribute("href");
    list.replaceChildren(...shown.map(line));
    if (href) list.querySelector<HTMLElement>(`a[href="${href}"]`)?.focus({ preventScroll: true });
    if (!talk) return byId("talk-mails").replaceChildren();
    const subject = byId("talk-subject");
    subject.textContent = talk.subject || "(no subject)";
    const several = talk.mails.filter(({ ours }) => !ours).length > 1;
    byId("talk-mails").replaceChildren(...talk.mails.map((m) => item(m, target?.id, several)));
  }

  /** The list, and the conversation that is open. */
  async function load(): Promise<void> {
    const mine = ++loads;
    const id = chosen;
    const [found, one] = await Promise.all([
      api.talks(),
      id === undefined
        ? undefined
        : api.talk(id).catch((error: unknown) => {
            if (reasonOf(error) !== "no-talk") throw error;
            return undefined;
          }),
    ]);
    if (mine !== loads) return;
    const { talks: all, ...rest } = found;
    talks = all;
    state = rest;
    count(talks.filter(({ waits }) => waits).length);
    talk = one;
    if (id !== undefined && !one) {
      // Deleted elsewhere, or too old by now.
      drafts.delete(id);
      chosen = undefined;
      history.replaceState(null, "", MAILS);
      panel.say(operatorProblem("no-talk"));
    }
    render();
  }

  function count(waiting: number): void {
    button.textContent = waiting > 0 ? `Mails (${waiting})` : "Mails";
    button.classList.toggle("waits", waiting > 0);
    button.title = waiting > 0 ? `${waiting} not answered yet` : "";
  }

  async function drop(): Promise<void> {
    const id = chosen;
    if (!id) return;
    await panel.act(remove, async () => {
      const still = panel.still();
      await api.deleteTalk(id);
      if (!still()) return;
      drafts.delete(id);
      if (chosen === id) {
        chosen = talk = undefined;
        history.replaceState(null, "", MAILS);
      }
      await load();
      if (still()) panel.say("Deleted here. The copy in your own mailbox is still there.");
    });
  }

  field.oninput = () => {
    if (!talk) return;
    const draft = draftOf(talk.id);
    draft.text = field.value;
    // Fixed from the first letter on.
    const mail = targetOf()?.id;
    if (mail) draft.mail = mail;
  };
  only.onchange = () => render();
  settle.onclick = () => {
    const id = chosen;
    if (!id) return;
    void panel.act(settle, async () => {
      const still = panel.still();
      await api.settleTalk(id);
      if (still()) await load();
    });
  };
  form.onsubmit = (event) => {
    event.preventDefault();
    const target = targetOf();
    const id = talk?.id;
    if (!id || !target || sending) return;
    const draft = draftOf(id);
    const { text } = draft;
    if (draft.tried?.text !== text || draft.tried.mail !== target.id) {
      // Not `randomUUID`, which plain http on another host does not have.
      const bytes = [...crypto.getRandomValues(new Uint8Array(8))];
      const fresh = bytes.map((byte) => byte.toString(16).padStart(2, "0")).join("");
      draft.tried = { id: fresh, text, mail: target.id };
    }
    const { tried } = draft;
    sending = true;
    void panel.act(send, async () => {
      const still = panel.still();
      let failed: unknown;
      try {
        // Only a second tap gets here with such a sender.
        const sure = target.doubt === "fails" ? { sure: true as const } : {};
        await api.answerTalk({ talk: id, ...tried, ...sure });
      } catch (error) {
        failed = error;
      } finally {
        sending = false;
      }
      if (!still()) return;
      // Also after a failure: it says whether the answer is there all the same.
      const kept = await api.talk(id).then(
        ({ mails }) => mails.find((mail) => mail.id === tried.id),
        () => undefined,
      );
      if (!still()) return;
      if (!failed || kept) {
        drafts.delete(id);
        if (chosen === id) field.value = "";
      }
      if (failed && !kept) throw failed;
      await load();
      if (!still()) return;
      panel.say(kept?.unsure ? operatorProblem("mail-unknown") : `Sent to ${target.with}.`);
    });
  };

  return {
    /** How many wait comes with the bookings; missing from a service that knows of none. */
    show(found: { waiting: number } | undefined): void {
      button.hidden = !found;
      if (found) count(found.waiting);
      // Quietly: the bookings have just been loaded, and the next look tries again.
      if (found && !view.hidden && !sending) void load().catch(() => {});
    },
    /** Shows what the address names. */
    open(hash: string): void {
      const id = talkIn(hash);
      if (id !== chosen) {
        chosen = id;
        talk = undefined;
        confirm.reset();
        field.value = (id && drafts.get(id)?.text) || "";
        // On a narrow screen it takes the place of the list, which may be long.
        if (id && matchMedia("(max-width: 900px)").matches) scrollTo({ top: 0 });
      }
      render();
      void panel.act(null, load).then(() => {
        // For who hears the page.
        if (id && talk?.id === id && !pane.contains(document.activeElement)) {
          byId("talk-subject").focus({ preventScroll: true });
        }
      });
    },
    /** Somebody is about to tap a second time, or an answer is on its way. */
    get busy(): boolean {
      return !!confirm.armed || sending;
    },
    forget(): void {
      loads++;
      confirm.reset();
      state = talk = chosen = undefined;
      talks = [];
      drafts.clear();
      sending = false;
      field.value = "";
      only.checked = false;
      byId("talk-subject").textContent = byId("talk-to").textContent = "";
      count(0);
      render();
    },
  };
}
