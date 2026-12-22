/**
 * The team lead's side of the protocol: show the key, follow state and lobby, send commands.
 * Knows only the `Transport` interface; used by the admin page and the panel in the game.
 */
import {
  decodeServerMessage,
  encodeMessage,
  type AdminCommand,
  type Phase,
  type RosterEntry,
  type Transport,
} from "@couch-crawl/protocol";

export class AdminClient {
  status: "connecting" | "ready" | "denied" | "disconnected" = "connecting";
  phase: Phase = "lobby";
  locked = false;
  /** Whether floors have holiday surprises. */
  decorations = true;
  /** Which quests the next start has, one bit for each. */
  quests = 0;
  roster: RosterEntry[] = [];
  /** The special reward as the server has it; undefined until it has said. */
  reward: string | undefined;
  /** How often it has said. */
  rewardsTold = 0;
  /** When the session's time is up, as a `Date.now` time. */
  endsAt: number | undefined;
  onChange: () => void = () => {};

  constructor(
    private readonly transport: Transport,
    key: string,
  ) {
    transport.onReliable((text) => {
      const message = decodeServerMessage(text);
      if (message?.type === "state") {
        this.status = "ready";
        this.phase = message.phase;
        this.locked = message.locked;
        this.decorations = message.decorations;
        this.quests = message.quests;
      } else if (message?.type === "timeLeft") {
        this.endsAt = Date.now() + message.seconds * 1000;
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

  setReward(text: string): void {
    this.transport.sendReliable(encodeMessage({ type: "reward", text }));
  }

  setDecorations(on: boolean): void {
    this.transport.sendReliable(encodeMessage({ type: "decorations", on }));
  }

  setQuests(mask: number): void {
    this.transport.sendReliable(encodeMessage({ type: "quests", mask }));
  }

  send(command: AdminCommand, slot?: number): void {
    const message = { type: "admin", command, ...(slot === undefined ? {} : { slot }) } as const;
    this.transport.sendReliable(encodeMessage(message));
  }
}
