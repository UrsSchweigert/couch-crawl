/**
 * Hears of trouble before a customer does (#128, docs/operator-alerts.md). Whoever meets a failure
 * writes it down here (`note`); the timer looks at that, at the store and at the game server
 * (`look`), and mails the operators: once when something goes wrong and once when it is over.
 *
 * What it knows is an item of its own in the table, a few hundred bytes: it can still be written
 * when the store of the bookings is full, and it never makes a booking wait. It names nobody.
 *
 * If this service itself is down, or cannot mail, the timer's sign of life (`BEAT`) stays away; an
 * alarm outside of it watches for that (`infra/aws/setup_watch.py`).
 */
import type { MailTemplate } from "@couch-crawl/protocol";
import type { SessionNow } from "../../game/src/server";
import { toMail, whenText, type MailSender } from "./mail";

/** What the log says after each look at which all was well enough to be told. The alarm counts it. */
export const BEAT = "account: the timer has looked after everything";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export const TROUBLES = [
  ...["server-silent", "server-restarted", "service-failing"],
  ...["store-large", "store-full", "mails-refused", "stripe-unheard"],
] as const;
export type Trouble =
  | "server-silent"
  | "server-restarted"
  | "service-failing"
  | "store-large"
  | "store-full"
  | "mails-refused"
  | "stripe-unheard";

interface Kind {
  title: string;
  /** What has happened, for the mail. */
  what: string;
  /** What to do first. */
  first: string[];
  /** It is over once nothing more was seen of it for so long. */
  quiet: number;
  over: string;
}

/** The page `docs/operator-alerts.md` says the same; a test compares the titles. */
export const KINDS: Record<Trouble, Kind> = {
  "server-silent": {
    title: "The game server does not answer",
    what: "A booked session is due, and the game server does not answer. Players cannot join, or have lost their game.",
    first: [
      "Look in the operator panel which session it is.",
      "The service goes on trying to start the server every 5 minutes. Wait for the next try.",
      "If it is still away then: AWS console, EC2, Frankfurt, the machine crawl-game. Stop it, wait until it is stopped, and start it again; that takes about 3 minutes.",
      "Tell the team lead, and offer another time if it takes longer.",
    ],
    quiet: 9 * MINUTE,
    over: "The game server answers again, or no booked session needs it any more.",
  },
  "server-restarted": {
    title: "The game server restarted while people played",
    what: "The game server went down while people were connected, and has started again. In a booked session the party goes on from the start of its floor; the pages come back by themselves.",
    first: [
      "Look in the operator panel which session is running, and ask the team lead whether everybody is back. A reload of the page helps whoever is not.",
      "If this mail comes again soon, tell whoever looks after the program: the reason is in the log group /crawl/game.",
    ],
    quiet: 30 * MINUTE,
    over: "The game server has not restarted again for half an hour.",
  },
  "service-failing": {
    title: "The account service fails repeatedly",
    what: "Several calls of the account service have failed within a quarter of an hour. Team leads may be unable to sign in or book.",
    first: [
      "Open the account page and the operator panel and see whether they work.",
      'If a release went live just before, put the one before it live again (infra/aws/README.md, "Going back").',
      "Else tell whoever looks after the program: the reason is in the log group /crawl/account.",
    ],
    quiet: 30 * MINUTE,
    over: "Nothing has failed for half an hour.",
  },
  "store-large": {
    title: "The store of the bookings is getting full",
    what: "All accounts and bookings together take more than 300 KB. At 390 KB nothing more can be booked. The service already drops old kept mails to make room.",
    first: [
      "Nothing is broken yet, and there is no hurry of hours.",
      "Tell whoever looks after the program this week: the store needs more room.",
    ],
    quiet: HOUR,
    over: "The store has been below 300 KB for an hour.",
  },
  "store-full": {
    title: "The store of the bookings is full",
    what: "Something could not be saved because the store has reached 390 KB. New bookings, sign-ins and changes may be lost.",
    first: [
      "Tell whoever looks after the program at once: the store needs more room.",
      "Until then write down by hand what team leads ask for, and do not confirm anything in the panel without looking whether it was kept.",
    ],
    quiet: HOUR,
    over: "Everything could be saved again for an hour.",
  },
  "mails-refused": {
    title: "Mails are refused",
    what: "The mail service did not take a mail, or did not answer. A sign-in code, a confirmation or an invitation may be missing.",
    first: [
      "Look in the operator panel, column Mails, for one that is marked as not sent, and write to that team lead yourself.",
      "If it was a single mail, the address may be wrong. If there are many: AWS console, SES, Frankfurt, Account dashboard says whether sending is paused.",
    ],
    quiet: HOUR,
    over: "No mail has been refused for an hour.",
  },
  "stripe-unheard": {
    title: "A message from Stripe could not be handled",
    what: "Stripe has told us something, such as a payment, and the service could not deal with it. Stripe sends it again, and the service also asks Stripe by itself, so usually nothing is lost.",
    first: [
      'Press "Fetch again" beside "Payments through Stripe" in the operator panel, and compare with Stripe\'s dashboard whether every payment is there.',
      "If messages go on failing: Stripe's dashboard, Developers, Webhooks says why. After a change of keys run infra/aws/setup_stripe.py again, with --live if real payments are on.",
    ],
    quiet: 6 * HOUR,
    over: "No message has failed for six hours.",
  },
};

/** So many failures within so long are "repeatedly"; of everything else one is enough. */
const FAILURES = 3;
const FAILURES_MS = 15 * MINUTE;
/** A try to mail that has not ended after this never will: the function runs 30 seconds. */
const MAILING_MS = MINUTE;
/** The server is starting or stopping: so long it may be silent all the same. */
export const PATIENCE_MS = 9 * MINUTE;
/** It switches itself off after 30 minutes without players (`crawl-idle`). */
const IDLE_S = 29 * 60;
/** Longer ago says nothing about now: that was before another start. */
const IDLE_LONG_S = 45 * 60;
/** Writes of one copy of the program for one kind of trouble in a minute; the rest is added up. */
const WRITES = 3;
const MAX_NOTES = 20;
/**
 * One that comes back is mailed so many times in a day, and then only so long after the last time:
 * whatever a stranger finds to make something fail with, it is a few mails, and a real failure is
 * told after these hours at the latest. Until then it is in the panel. Of the game server, which no
 * stranger can stop, more is told at once.
 */
const FREELY = 2;
const FREELY_SERVER = 6;
const APART_MS = 6 * HOUR;
const TRIES = 6;

interface Open {
  since: number;
  /** When it was last seen. */
  last: number;
  /** The first mail has gone out. */
  told?: true;
  /** Somebody is at it. */
  mailing?: number;
}

/** What is kept. */
export interface Watched {
  open: Partial<Record<Trouble, Open>>;
  /** When and how often something was noted, until the timer has looked at it. */
  notes: Partial<Record<Trouble, [at: number, n: number][]>>;
  /** When the mails about a trouble that began went out, of the last day. */
  mailed?: Partial<Record<Trouble, number[]>>;
  /** The first look at which the game server did not answer. */
  silent?: number;
  /** The game server at the last look: when it had started, and what is known of that run. */
  server?: { began: number; idleSince: number; mailsFailed: number };
}

export interface WatchStore {
  load(): Promise<{ version: number; data: Watched } | undefined>;
  /** False if it is no longer at `seen` (0: not there yet). */
  save(data: Watched, seen: number): Promise<boolean>;
}

/** Everything is gone when the program ends. */
export class MemoryWatch implements WatchStore {
  private kept: { version: number; text: string } | undefined;
  load() {
    const { kept } = this;
    const data = kept && { version: kept.version, data: JSON.parse(kept.text) as Watched };
    return Promise.resolve(data);
  }
  save(data: Watched, seen: number) {
    if ((this.kept?.version ?? 0) !== seen) return Promise.resolve(false);
    this.kept = { version: seen + 1, text: JSON.stringify(data) };
    return Promise.resolve(true);
  }
}

/** What the game server says at `/health`. An older one says less. */
export interface ServerHealth {
  idleSeconds: number;
  players: number;
  upSeconds?: number;
  interrupted?: number;
  mailsFailed?: number;
  /** Only for who shows the ticket for it (`now.ts`). */
  sessions?: SessionNow[];
}

/** What the timer has found. */
export interface Findings {
  /** A booked session is on or about to start: the server has to answer. */
  due?: boolean;
  /** All of those were confirmed, paid or moved only just now: the server was woken no sooner. */
  sudden?: boolean;
  /** Undefined: nobody asked it; null: it did not answer. */
  server?: ServerHealth | null | undefined;
  /** What the start function says of the machine, if it was asked. */
  machine?: string | undefined;
  /** How large the store is. */
  bytes?: number | undefined;
}

/** From here on the store counts as large; `dynamo.ts` drops old mails from here on. */
export const LARGE_BYTES = 300_000;

/** What is known after a look. Without anything else, so that every case can be tried. */
export function afterLook(before: Watched, found: Findings, now: number): Watched {
  const next = structuredClone(before);
  const seen = (trouble: Trouble): void => {
    const open = next.open[trouble];
    if (open) open.last = now;
    else next.open[trouble] = { since: now, last: now };
  };

  const { server, machine } = found;
  if (server) {
    delete next.silent;
    const { idleSeconds, upSeconds, interrupted = 0, mailsFailed = 0 } = server;
    if (upSeconds !== undefined) {
      const began = now - upSeconds * 1000;
      const known = before.server;
      // The clocks and the way there differ by seconds.
      const same = known !== undefined && Math.abs(known.began - began) < 30_000;
      // One that has been up for long was started at a time nobody looked: that is no news.
      if (!same && interrupted > 0 && upSeconds < PATIENCE_MS / 1000 + 60) seen("server-restarted");
      if (mailsFailed > (same ? known.mailsFailed : 0)) seen("mails-refused");
      const idleSince = now - idleSeconds * 1000;
      next.server = { began: same ? known.began : began, idleSince, mailsFailed };
    }
  } else if (server === null && found.due) {
    next.silent ??= now;
    const idle = before.server ? (now - before.server.idleSince) / 1000 : 0;
    // Nobody came, or they were done early: it went to sleep and is woken again.
    const excused =
      (found.sudden && machine === "running") ||
      machine === "pending" ||
      machine === "stopping" ||
      (idle >= IDLE_S && idle < IDLE_LONG_S);
    if (!excused || now - next.silent >= PATIENCE_MS) seen("server-silent");
  }
  if (!found.due) delete next.silent;
  if ((found.bytes ?? 0) > LARGE_BYTES) seen("store-large");

  for (const trouble of TROUBLES as readonly Trouble[]) {
    const several = trouble === "service-failing" && !next.open[trouble];
    const notes = (next.notes[trouble] ?? []).filter(([at]) => !several || now - at < FAILURES_MS);
    const count = notes.reduce((sum, [, n]) => sum + n, 0);
    if (count >= (several ? FAILURES : 1)) {
      seen(trouble);
      // Seen when it happened, not when the timer came.
      next.open[trouble]!.last = Math.max(...notes.map(([at]) => at));
      if (next.open[trouble]!.since === now) next.open[trouble]!.since = notes[0]![0];
      delete next.notes[trouble];
    } else if (notes.length > 0) next.notes[trouble] = notes;
    else delete next.notes[trouble];
  }
  return next;
}

const mailedOf = (kept: Watched, trouble: Trouble, now: number): number[] =>
  (kept.mailed?.[trouble] ?? []).filter((at) => now - at < DAY);

/** It was told often enough lately. */
function isHeld(kept: Watched, trouble: Trouble, now: number): boolean {
  const mailed = mailedOf(kept, trouble, now);
  const freely = trouble.startsWith("server-") ? FREELY_SERVER : FREELY;
  return mailed.length >= freely && now - mailed.at(-1)! < APART_MS;
}

const isOver = (trouble: Trouble, { last }: Open, now: number): boolean =>
  now - last >= KINDS[trouble].quiet;

/** In the order of the mails to customers: why it comes, what it is, what to do, thanks. */
export function alertMail(
  trouble: Trouble,
  since: number,
  over: boolean,
  panel: string,
): MailTemplate {
  const { title, what, first, over: ending } = KINDS[trouble];
  const when = whenText(since, "Europe/Berlin");
  const looking = panel ? `\n\nThe operator panel: ${panel}` : "";
  const why = "You receive this mail because the account service of Wickwardens watches itself";
  const end = `${looking}\n\nThank you for looking after it.\n\nWickwardens team`;
  if (over) {
    return {
      subject: `Wickwardens, over: ${title}`,
      body:
        `Hello,\n\n${why}. The trouble that you got a mail about seems to be over.\n\n` +
        `${title}\nSince: ${when}\n\n${ending}\n\nYou do not need to do anything now.${end}`,
    };
  }
  return {
    subject: `Wickwardens, trouble: ${title}`,
    body:
      `Hello,\n\n${why} and the game server. Something is wrong.\n\n` +
      `${title}\nSince: ${when}\n\n${what}\n\nWhat to do first:\n` +
      `${first.map((step, i) => `${i + 1}. ${step}`).join("\n")}\n\n` +
      `You get no second mail about this trouble, and one when it is over.${end}`,
  };
}

const sampleMail = (panel: string): MailTemplate => ({
  subject: "Wickwardens, sample: this is how trouble is told",
  body:
    "Hello,\n\nYou receive this mail because somebody has pressed the test button in the operator " +
    "panel. It is a sample: nothing is wrong.\n\nA real one says what has happened, since when, and " +
    "what to do first.\n\nYou do not need to do anything now." +
    `${panel ? `\n\nThe operator panel: ${panel}` : ""}\n\n` +
    "Thank you for trying it.\n\nWickwardens team",
});

/** As the panel shows it. */
export interface AlertView {
  id: Trouble;
  title: string;
  what: string;
  first: string[];
  since: string;
  last: string;
  /** Whether the mail about it has gone out. */
  told: boolean;
  /** No mail for now: there were several about it lately. */
  held?: true;
}

export interface WatchOptions {
  store: WatchStore;
  /** The sender itself, not the one that `mails` makes of it. */
  mail: MailSender;
  operators: string[];
  now: () => number;
  /** The address of the operator panel, for the mails. */
  panel: string;
}

export class Watch {
  private readonly waiting = new Map<Trouble, { n: number; writes: number[] }>();

  constructor(private readonly options: WatchOptions) {}

  /** Runs `change` on what is there, again if somebody else was faster. */
  private async update(change: (kept: Watched) => Watched): Promise<Watched> {
    for (let attempt = 0; attempt < TRIES; attempt++) {
      const kept = await this.options.store.load();
      const before = kept?.data ?? { open: {}, notes: {} };
      const after = change(before);
      if (JSON.stringify(after) === JSON.stringify(before)) return after;
      if (await this.options.store.save(after, kept?.version ?? 0)) return after;
    }
    throw new Error("the watch was busy");
  }

  /** Something has failed. Never rejects, and writes only a few times a minute however much fails. */
  async note(trouble: Trouble, n = 1): Promise<void> {
    const now = this.options.now();
    const { waiting } = this;
    const mine = waiting.get(trouble) ?? { n: 0, writes: [] };
    waiting.set(trouble, mine);
    mine.n += n;
    mine.writes = mine.writes.filter((at) => now - at < MINUTE);
    if (mine.writes.length >= WRITES) return;
    mine.writes.push(now);
    const count = mine.n;
    mine.n = 0;
    try {
      await this.update((kept) => {
        const notes = [...(kept.notes[trouble] ?? []), [now, count] as [number, number]];
        return { ...kept, notes: { ...kept.notes, [trouble]: notes.slice(-MAX_NOTES) } };
      });
    } catch {
      mine.n += count;
      console.error("account: a failure could not be written down");
    }
  }

  /** The same sender, with an eye on what does not go out. */
  watched(mail: MailSender): MailSender {
    return {
      send: async (address, words) => {
        try {
          return await mail.send(address, words);
        } catch (error) {
          // A try with little time is followed by another one, which counts.
          if (words.within === undefined) await this.note("mails-refused");
          throw error;
        }
      },
    };
  }

  /** The timer. False if an operator who should know of something could not be told. */
  async look(found: Findings): Promise<boolean> {
    const now = this.options.now();
    let mine: [Trouble, Open][] = [];
    await this.update((kept) => {
      const next = afterLook(kept, found, now);
      mine = [];
      for (const [name, open] of Object.entries(next.open)) {
        const trouble = name as Trouble;
        if (open.mailing !== undefined && now - open.mailing < MAILING_MS) continue;
        if (open.told && !isOver(trouble, open, now)) continue;
        if (!open.told && isHeld(kept, trouble, now)) {
          // Nobody was told of it, so nobody waits to hear that it is over.
          if (isOver(trouble, open, now)) delete next.open[trouble];
          continue;
        }
        // Written down before the mail goes out: another copy of the program leaves it alone.
        open.mailing = now;
        mine.push([trouble, open]);
      }
      return next;
    });
    let all = true;
    for (const [trouble, { since, last, told }] of mine) {
      const over = isOver(trouble, { since, last }, now);
      const first = told || (await this.tell(alertMail(trouble, since, false, this.options.panel)));
      const done =
        first && over && (await this.tell(alertMail(trouble, since, true, this.options.panel)));
      if (!first || (over && !done)) all = false;
      await this.update((kept) => {
        const { [trouble]: open, ...others } = kept.open;
        if (!open || open.since !== since) return kept;
        if (first && !told) {
          const mailed = [...mailedOf(kept, trouble, now), now];
          kept = { ...kept, mailed: { ...kept.mailed, [trouble]: mailed } };
        }
        // It may have been seen once more in the meantime: then it stays, and is over later.
        if (done && open.last === last) return { ...kept, open: others };
        const stays: Open = { since, last: open.last, ...(first ? { told: true as const } : {}) };
        return { ...kept, open: { ...others, [trouble]: stays } };
      });
    }
    return all;
  }

  /** To every operator; true if at least one mail was taken. */
  private async tell(words: MailTemplate): Promise<boolean> {
    let taken = this.options.operators.length === 0;
    for (const operator of this.options.operators) {
      try {
        await this.options.mail.send(operator, toMail(words));
        taken = true;
      } catch {
        console.error("account: a mail about trouble did not go out");
      }
    }
    return taken;
  }

  /** The test button. */
  sample(): Promise<boolean> {
    return this.tell(sampleMail(this.options.panel));
  }

  /** What is going on now, the newest first. */
  async view(): Promise<AlertView[]> {
    const kept = await this.options.store.load();
    return Object.entries(kept?.data.open ?? {})
      .sort(([, a], [, b]) => b.since - a.since)
      .map(([name, { since, last, told }]) => {
        const id = name as Trouble;
        const { title, what, first } = KINDS[id];
        const times = { since: new Date(since).toISOString(), last: new Date(last).toISOString() };
        const held = !told && kept && isHeld(kept.data, id, this.options.now());
        const shown = { id, title, what, first, ...times, told: !!told };
        return held ? { ...shown, held } : shown;
      });
  }
}
