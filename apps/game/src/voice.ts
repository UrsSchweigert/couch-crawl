/**
 * The voice chat of one tab, without the media library and without the page: what is connected,
 * whether the microphone is on, who speaks. Nothing here may disturb the game, so every failure
 * ends here. The microphone is off until the player turns it on. No DOM, so it is tested in Node.
 */

/** One connection to the media server (`voiceLink.ts`). */
export interface VoiceLink {
  setMicrophone(on: boolean): Promise<void>;
  /** After a click, where the browser did not let the others be heard before. */
  startAudio(): Promise<void>;
  close(): void;
}

export interface LinkEvents {
  /** The slots of those who are speaking. */
  speaking(slots: ReadonlySet<number>): void;
  /** True while the browser holds the sound back until a click. */
  blocked(blocked: boolean): void;
  /** The media server has taken away the right to speak, and with it the microphone. */
  forbidden(): void;
  /** The connection is gone for good. */
  lost(): void;
}

export type Connect = (url: string, token: string, events: LinkEvents) => Promise<VoiceLink>;

/** Before the next try, longer each time, in milliseconds. */
export const RETRY_MS = [2000, 5000, 15_000, 30_000, 60_000];

export interface VoiceSettings {
  connect: Connect;
  /** Asks the game server for a fresh token. */
  request: () => void;
  /** Whether the player wants to be heard, from before. */
  wanted?: boolean;
  /** Told when that changes, to remember it. */
  remember?: (wanted: boolean) => void;
  later?: (run: () => void, ms: number) => unknown;
  cancel?: (timer: unknown) => void;
}

/** "muted": by the team lead. "failed": the microphone could not be opened. */
export type Microphone = "off" | "on" | "muted" | "failed";

export class Voice {
  /** The server has offered voice chat. */
  available = false;
  connected = false;
  /** The last try did not get through. */
  unreachable = false;
  blocked = false;
  speaking: ReadonlySet<number> = new Set();
  private wanted: boolean;
  private muted = false;
  private failed = false;
  private stopped = false;
  private link: VoiceLink | undefined;
  private connecting = false;
  /** What the link has been told about the microphone, and whether it is being told. */
  private open = false;
  private switching = false;
  private tries = 0;
  private timer: unknown;
  /** Which connection is the current one; what an older one says is ignored. */
  private attempt = 0;

  constructor(private readonly settings: VoiceSettings) {
    this.wanted = settings.wanted ?? false;
  }

  get microphone(): Microphone {
    if (this.muted) return "muted";
    if (this.failed) return "failed";
    return this.wanted ? "on" : "off";
  }

  /** A token from the game server. */
  offer(url: string, token: string): void {
    if (this.stopped) return;
    this.available = true;
    this.cancelRetry();
    if (this.link || this.connecting) return;
    this.connecting = true;
    const attempt = ++this.attempt;
    const current = (): boolean => attempt === this.attempt;
    const events: LinkEvents = {
      speaking: (slots) => current() && (this.speaking = slots),
      blocked: (blocked) => current() && (this.blocked = blocked),
      lost: () => current() && this.lost(),
      forbidden: () => {
        if (!current()) return;
        // Off, even if the game never heard of the mute: a tab in the background draws nothing.
        this.open = false;
        this.want(false);
      },
    };
    let connection: Promise<VoiceLink>;
    try {
      connection = this.settings.connect(url, token, events);
    } catch (error) {
      connection = Promise.reject(error);
    }
    connection.then(
      (link) => {
        if (!current()) return link.close();
        this.link = link;
        this.connecting = false;
        this.connected = true;
        this.unreachable = false;
        this.tries = 0;
        void this.apply();
      },
      () => current() && this.lost(),
    );
  }

  /** The key or the button. */
  toggle(): void {
    // Only while connected: the microphone never opens later without the button showing it.
    if (!this.connected || this.stopped || this.muted) return;
    this.want(this.failed || !this.wanted);
    void this.apply();
  }

  hear(): void {
    this.link?.startAudio().catch(() => {});
  }

  /** By the team lead. Afterwards the microphone stays off until the player turns it on. */
  setMuted(muted: boolean): void {
    if (muted === this.muted) return;
    this.muted = muted;
    if (muted) this.want(false);
    void this.apply();
  }

  /** Out of the session: for good. */
  stop(): void {
    if (this.stopped) return;
    this.stopped = true;
    this.pause();
  }

  /** Out of the game for now: silent until the server offers voice again. */
  pause(): void {
    this.cancelRetry();
    this.drop();
  }

  private want(wanted: boolean): void {
    this.failed = false;
    if (wanted === this.wanted) return;
    this.wanted = wanted;
    this.settings.remember?.(wanted);
  }

  private drop(): void {
    this.attempt++;
    this.link?.close();
    this.link = undefined;
    this.connecting = this.connected = this.open = this.blocked = this.switching = false;
    this.speaking = new Set();
  }

  private lost(): void {
    this.drop();
    this.unreachable = true;
    const wait = RETRY_MS[Math.min(this.tries++, RETRY_MS.length - 1)]!;
    const later = this.settings.later ?? ((run, ms) => setTimeout(run, ms));
    this.timer = later(() => this.settings.request(), wait);
  }

  private cancelRetry(): void {
    if (this.timer === undefined) return;
    const cancel =
      this.settings.cancel ?? ((timer) => clearTimeout(timer as ReturnType<typeof setTimeout>));
    cancel(this.timer);
    this.timer = undefined;
  }

  /** Brings the microphone to what is wanted, one step at a time. */
  private async apply(): Promise<void> {
    const { link, attempt } = this;
    const wanted = this.wanted && !this.muted;
    if (!link || this.switching || wanted === this.open) return;
    this.switching = true;
    try {
      await link.setMicrophone(wanted);
      if (attempt !== this.attempt) return;
      this.open = wanted;
    } catch {
      if (attempt !== this.attempt) return;
      // It may still be sending: only ending the connection is sure.
      if (!wanted) return this.lost();
      // Refused, or there is none: off, until they try again.
      this.want(false);
      this.failed = true;
    }
    this.switching = false;
    void this.apply();
  }
}
