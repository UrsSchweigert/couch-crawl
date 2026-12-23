/**
 * Has pictures taken of the best scenes of one session (docs/specs/pictures.md): asks the browser
 * of a player who sees much for one, checks what comes back and hands it on. It keeps none itself.
 */
import { TICKET_MS, cleanJpeg, type Pictures } from "@couch-crawl/protocol";
import type { World } from "@couch-crawl/sim";
import { Fights, place, sceneScore, type Scene, type Taken } from "./scenes";

/** Between two requests of a session, and between two to the same player. */
export const ASK_AGAIN_MS = 20_000;
export const ASK_PLAYER_AGAIN_MS = 60_000;

export interface NewPicture {
  id: string;
  score: number;
  /** The one it takes the place of. */
  drop?: string;
  jpeg: Uint8Array;
}

/** Where the pictures of a session are kept: the account service. */
export interface PictureStore {
  /** False if it does not want them (any more): the team lead has switched them off. */
  keep(picture: NewPicture): Promise<boolean>;
  /** Off also deletes those there are. */
  switch(on: boolean): Promise<void>;
}

interface Asked extends Scene {
  ticket: string;
  drop?: string;
  until: number;
}

export type Received = "kept" | "no-ticket" | "no-picture" | "unwanted";

export class Photographer {
  private on = true;
  private kept: Taken[] = [];
  private readonly fights = new Fights();
  private asked: Asked | undefined;
  /** A picture is on its way to where it is kept. */
  private busy = false;
  private askedAt = -Infinity;
  /** By slot. */
  private readonly playersAskedAt = new Map<number, number>();
  /** Goes up with every switch: what began before it does not count any more. */
  private turn = 0;
  /** Switches the store has not been told of yet, in order: an "off" deletes. */
  private owed: boolean[] = [];
  private settling: Promise<void> | undefined;
  /** The team lead has changed it on the account page. */
  onSwitched: () => void = () => {};

  constructor(
    private readonly store: PictureStore,
    /** Secret and unguessable, 32 hexadecimal digits. */
    private readonly makeToken: () => string,
    private readonly now: () => number,
    on = true,
  ) {
    this.on = on;
  }

  get state(): Pictures {
    return this.on ? "on" : "off";
  }

  /** Looks at the world as the players in `slots` see it. Returns whom to ask, and with what. */
  look(world: World, slots: number[]): { slot: number; ticket: string } | undefined {
    if (!this.on || this.owed.length > 0) return undefined;
    const time = this.now();
    const views = slots
      .map((slot) => ({ slot, hero: world.heroes[slot] }))
      .map(({ slot, hero }) => ({ slot, score: hero ? sceneScore(world, hero) : 0 }))
      .sort((a, b) => b.score - a.score);
    const fight = this.fights.at(world, views[0]?.score ?? 0, time);
    if (this.asked && time >= this.asked.until) this.asked = undefined;
    if (this.asked || this.busy || time - this.askedAt < ASK_AGAIN_MS) return undefined;
    const rested = ({ slot }: { slot: number }): boolean =>
      time - (this.playersAskedAt.get(slot) ?? -Infinity) >= ASK_PLAYER_AGAIN_MS;
    const best = views.find(rested);
    const spot = best && place(this.kept, { fight, score: best.score });
    if (!best || !spot) return undefined;
    const ticket = this.makeToken();
    this.asked = { ticket, fight, score: best.score, ...spot, until: time + TICKET_MS };
    this.askedAt = time;
    this.playersAskedAt.set(best.slot, time);
    return { slot: best.slot, ticket };
  }

  /** Whether a picture may come with this ticket. Asked before anything of it is read. */
  expects(ticket: unknown): boolean {
    return !!this.asked && this.asked.ticket === ticket && this.now() < this.asked.until;
  }

  /** A ticket is good for one try. `bytes`: undefined if there were too many. */
  async receive(ticket: unknown, read: () => Promise<Uint8Array | undefined>): Promise<Received> {
    if (!this.expects(ticket)) return "no-ticket";
    const { fight, score, drop } = this.asked!;
    const { turn } = this;
    this.asked = undefined;
    this.busy = true;
    try {
      const bytes = await read();
      const jpeg = bytes && cleanJpeg(bytes);
      if (!jpeg) return "no-picture";
      if (turn !== this.turn) return "unwanted";
      const id = this.makeToken();
      const kept = await this.store.keep({ id, score, jpeg, ...(drop ? { drop } : {}) });
      // Switched off while it was on its way: the store deletes, or refuses, what comes after.
      if (!kept || turn !== this.turn) return "unwanted";
      this.kept = [...this.kept.filter((taken) => taken.id !== drop), { id, fight, score }];
      return "kept";
    } finally {
      this.busy = false;
    }
  }

  /** By the team lead, in the controls. */
  async switch(on: boolean): Promise<void> {
    if (on === this.on) return;
    this.set(on);
    this.owed = on ? [...this.owed, true] : [false];
    await this.settle();
  }

  private set(on: boolean): void {
    this.on = on;
    this.turn++;
    this.asked = undefined;
    if (!on) this.kept = [];
  }

  /** Whether there are pictures that the store has not been told to delete yet. */
  get owesOff(): boolean {
    return this.owed.includes(false);
  }

  /** Tells the store what it does not know yet, one after the other; what fails is tried again. */
  settle(): Promise<void> {
    this.settling ??= this.tell().finally(() => (this.settling = undefined));
    return this.settling;
  }

  private async tell(): Promise<void> {
    while (this.owed.length > 0) {
      const next = this.owed[0]!;
      try {
        await this.store.switch(next);
      } catch {
        console.error("pictures: the switch could not be handed on");
        return;
      }
      if (this.owed[0] === next) this.owed.shift();
    }
  }

  /**
   * Takes over what the account service says about the session: the team lead may have switched on
   * the account page. An answer that was asked for before the last switch here says nothing new.
   */
  async follow(told: () => Promise<Pictures | undefined>): Promise<void> {
    await this.settle();
    const { turn } = this;
    const state = await told();
    if (state === undefined || this.owed.length > 0 || turn !== this.turn) return;
    if ((state === "on") === this.on) return;
    this.set(state === "on");
    this.onSwitched();
  }
}
