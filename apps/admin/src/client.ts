/**
 * The team lead's side of the protocol: show the key, follow state and lobby, send commands.
 * Knows only the `Transport` interface; used by the admin page and the panel in the game.
 */
import {
  ALL_QUESTS,
  CASTING_HALL,
  decodeServerMessage,
  encodeMessage,
  type AdminCommand,
  type LeadState,
  type Phase,
  type Pictures,
  type ProgressState,
  type RosterEntry,
  type Transport,
} from "@couch-crawl/protocol";
import { ALL_BOSSES, bossName } from "./progress";

const NOTE_MS = 8000;
/** Whoever looks at the phone a little later has to find out why the run is not where it was. */
const RESUMED_MS = 60_000;

export class AdminClient {
  status: "connecting" | "ready" | "denied" | "disconnected" = "connecting";
  phase: Phase = "lobby";
  /** The booked start, as ISO time, while it lies ahead: the run cannot start before. */
  begins: string | undefined;
  locked = false;
  /** Whether the shared link lets new players in. */
  shared = true;
  /** Whether floors have holiday surprises. */
  decorations = true;
  /** Whether the players' end screen names the website; undefined: the server has no switch for it. */
  website: boolean | undefined;
  /** Which quests the next start has, one bit for each. */
  quests = ALL_QUESTS;
  /** Whether pictures of the best fights are taken; "none": they cannot be kept here. */
  pictures: Pictures = "none";
  roster: RosterEntry[] = [];
  /** The special reward as the server has it; undefined until it has said. */
  reward: string | undefined;
  /** How often it has said. */
  rewardsTold = 0;
  /** When the session's time is up, as a `Date.now` time. */
  endsAt: number | undefined;
  /** How the run goes; `at`: when that was said, as a `Date.now` time. */
  progress: (ProgressState & { at: number }) | undefined;
  /** How the party does right now; undefined with a server from before it was told. */
  lead: LeadState | undefined;
  /** What became of the last thing done to the run, to be read by the lead. */
  note = "";
  private forget: ReturnType<typeof setTimeout> | undefined;
  onChange: () => void = () => {};
  /** How the party does is news every second: apart from the rest, for a page that does not show it. */
  onLead: () => void = () => {};

  constructor(
    private readonly transport: Transport,
    key: string,
  ) {
    transport.onReliable((text) => {
      const message = decodeServerMessage(text);
      if (message?.type === "state") {
        this.status = "ready";
        this.phase = message.phase;
        this.begins = message.begins;
        this.locked = message.locked;
        this.shared = message.shared;
        this.decorations = message.decorations;
        this.website = message.website;
        this.quests = message.quests;
        this.pictures = message.pictures;
      } else if (message?.type === "timeLeft") {
        this.endsAt = Date.now() + message.seconds * 1000;
      } else if (message?.type === "progress") {
        this.progress = { ...message, at: Date.now() };
      } else if (message?.type === "lead") {
        this.lead = message;
        this.onLead();
        return;
      } else if (message?.type === "brought") {
        const who = this.roster.find((p) => p.slot === message.slot)?.name ?? "The player";
        this.say(
          message.ok
            ? `${who} was brought to the party.`
            : `${who} was not moved: nobody else is on their feet.`,
        );
      } else if (message?.type === "intervention") {
        const are = message.boss === ALL_BOSSES ? "are" : "is";
        this.say(`Done: ${bossName(message.boss)} ${are} weakened.`);
      } else if (message?.type === "resumed") {
        const from =
          message.floor === 0
            ? "the surface"
            : message.floor === CASTING_HALL
              ? "the way into the Casting Hall"
              : `the start of floor ${message.floor}`;
        this.say(`The game server was restarted. The run goes on from ${from}.`, RESUMED_MS);
      } else if (message?.type === "roster") this.roster = message.players;
      else if (message?.type === "reward") {
        this.reward = message.text;
        this.rewardsTold++;
      } else if (message?.type === "denied") this.status = "denied";
      else return;
      this.onChange();
    });
    transport.onPeerDisconnected(() => {
      if (this.status !== "denied") this.status = "disconnected";
      this.onChange();
    });
    transport.sendReliable(encodeMessage({ type: "auth", key }));
  }

  /** Read and gone: later it would be about something else. */
  private say(note: string, ms = NOTE_MS): void {
    this.note = note;
    clearTimeout(this.forget);
    this.forget = setTimeout(() => {
      this.note = "";
      this.onChange();
    }, ms);
  }

  setReward(text: string): void {
    this.transport.sendReliable(encodeMessage({ type: "reward", text }));
  }

  setDecorations(on: boolean): void {
    this.transport.sendReliable(encodeMessage({ type: "decorations", on }));
  }

  setWebsite(on: boolean): void {
    this.transport.sendReliable(encodeMessage({ type: "website", on }));
  }

  /** Off also deletes those of this session. */
  setPictures(on: boolean): void {
    this.transport.sendReliable(encodeMessage({ type: "pictures", on }));
  }

  setQuests(mask: number): void {
    this.transport.sendReliable(encodeMessage({ type: "quests", mask }));
  }

  send(command: AdminCommand, slot?: number): void {
    const message = { type: "admin", command, ...(slot === undefined ? {} : { slot }) } as const;
    this.transport.sendReliable(encodeMessage(message));
  }
}
