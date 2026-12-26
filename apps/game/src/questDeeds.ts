/**
 * What the box says to whoever has just done a step of a quest: what it was, why it matters in the
 * story and what comes next; and the shorter note for the others. Every step has a text here. No
 * DOM, so it is tested in Node. When it is due is decided by `QuestNews` in questText.ts.
 */
import { FIRST_STAFF, PRISONERS, favourLate } from "@couch-crawl/sim";
import { CALM_MS, MAX_FRAME_MS } from "./story";

export interface Deed {
  /** What was done. */
  title: string;
  /** Why it matters. */
  text: string;
  /** What comes next. */
  next: string;
  /** The quest whose last step it was: of no use once the boss has fallen. */
  favour?: number;
}

interface StepDeed {
  title: string;
  text: string;
  /** For those who were not there. */
  note: string;
}

/** By quest, from `FIRST_STAFF` on, then by step. */
const STEPS: readonly (readonly StepDeed[])[] = [
  [
    {
      title: "You read the duty roster.",
      text: '"Mornings: ring. Afternoons: ring. Evenings: ring." It was written by Old Clapper, the town\'s supper bell, who waits on floor 3. He is not angry, only tired. Help him to some rest and he will be easier to fight.',
      note: "Your team read the duty roster: Old Clapper, the bell on floor 3, never gets an afternoon off.",
    },
    {
      title: "You rang the practice bells.",
      text: "Now you know how Old Clapper fights on floor 3. When you hear his big DONG, step back from him. When the little bells go ding, ding, keep walking.",
      note: "Your team rang the practice bells. On floor 3: at the big DONG step back, at the little bells keep walking.",
    },
    {
      title: "You finished the great sock.",
      text: "It goes over Old Clapper, the walking bell. With the sock on, his big DONG does not reach as far, so you can stand closer and still be safe. And at last he gets a little quiet.",
      note: "Your team knitted a sock for Old Clapper. It muffles him: his big DONG does not reach as far now.",
    },
  ],
  [
    {
      title: "You filled the salt sack.",
      text: "It belongs to Mother Morel, who looked after this garden and cooked for the town. She still cooks for ten, and only one ever comes. She waits on floor 6, and all she wants is somebody who eats up.",
      note: "Your team filled Mother Morel's salt sack. She waits on floor 6 and still cooks for ten. Only one ever comes.",
    },
    {
      title: "You pulled up the great onion.",
      text: "It is for Mother Morel's soup. It came out in a straight line, and she charges in a straight line too. When she bows her hat on floor 6, step to the side.",
      note: "Your team pulled up the great onion. On floor 6: when Mother Morel bows her hat, step to the side.",
    },
    {
      title: "You cooked the soup and ate it all.",
      text: "Clean plates are all Mother Morel ever wanted. In return she makes less of a mess in the fight: her falling spores still hurt, but they no longer leave patches that slow you down.",
      note: "Your team ate up Mother Morel's soup. In return her spores no longer leave patches that slow you down.",
    },
  ],
  [
    {
      title: "You dug out the scoreboard.",
      text: "It is from the town's old winter fair. First: the goose. Second: the Hog. The same for eleven years, until the fair was cancelled. Nobody told the Hog. He is still training on floor 9, and wants to win just once.",
      note: "Your team dug out the scoreboard of the old winter fair: the Hog on floor 9 came second eleven times.",
    },
    {
      title: "You started the old race.",
      text: "The Hog fights the way he ran it: three charges, each at somebody else. Step out of his lane. After the third he is out of breath, and that is your moment to hit him.",
      note: "Your team started the old race. On floor 9: the Hog charges three times, then he is out of breath. Hit him then.",
    },
    {
      title: "You made a first prize.",
      text: "After eleven second places the Hog finally gets a ribbon. He will stop to look at it after his third charge, so you have more time to hit him. The goose need not know.",
      note: "Your team made the Hog a first prize. He will stop to look at it after his third charge: hit him then.",
    },
  ],
  [
    {
      title: "You lit an old street lamp.",
      text: "The page on it is from the Lantern King's diary: \"Night 1: lit every lamp in town. Nobody looked up.\" He was the town's watchman for thirty years, and nobody ever thanked him. That is why he took the lights.",
      note: "Your team lit one of the Lantern King's old lamps. He was the town's watchman, and nobody ever thanked him.",
    },
    {
      title: "You lit the garden lamp.",
      text: 'Another page of the King\'s diary: "Year 12: a pot of soup by the garden gate. I hope it was for me." It was: Mother Morel put it there. He is lonely, not wicked, and a thank-you would mean a lot to him.',
      note: "Your team lit the garden lamp. The King's diary says he is lonely, not wicked. A thank-you may help.",
    },
    {
      title: "You lit the snowed-in lamp.",
      text: 'A late page of the King\'s diary: "Year 30: my own lamp went out. I waited to see whether anybody would notice." Nobody did, so he took every light in town. Now somebody has noticed: you.',
      note: "Your team lit the snowed-in lamp. When the King's own lamp went out, nobody noticed. So he took them all.",
    },
    {
      title: "You signed the thank-you card.",
      text: "It is the first thank-you the Lantern King ever gets. Only while his shield is down can you hurt him, and it opens when you solve the plates on his floor. With the card it stays open longer each time.",
      note: "The thank-you card is signed. Each time you break the Lantern King's shield, it will stay open longer.",
    },
  ],
];

/** Who was in each cage, in the order of the cages: on every floor the plain one, then the other. */
const FREED = [
  "The baker and his apprentice.",
  "Three sisters from Candle Street.",
  "The postman and his mother.",
  "Three bell-ringers, out of work since the town bought a clock.",
  "The teacher and the school cook.",
  "Three traders from the market.",
  "The gardener and his wife, who are shocked by the state of the beds.",
  "Three mushroom pickers, picked themselves.",
  "The chemist and the barber.",
  "Three singers from the town choir.",
  "The innkeeper and her best guest.",
  "Three fishermen, a long way from the river.",
  "The ice seller and his brother.",
  "Three judges of the old winter fair.",
  "The doctor and the tailor.",
  "Three musicians from the fair's band.",
  "The mayor's clerk, and the clerk's clerk.",
  "The whole town council, all eight, still in the same meeting.",
] as const;

/** What lay behind each sealed door. */
const BEHIND = [
  "Behind it the town had put away its best things, and then forgotten where.",
  "Behind it was the garden's tool shed, locked since the last harvest.",
  "Behind it were the prizes of the winter fair, which nobody ever came to collect.",
] as const;

export const stepDeed = (quest: number, node: number): StepDeed =>
  STEPS[quest - FIRST_STAFF]![node]!;

/** `free`: how many are free by now; `keys`: how many the party has left. */
export function cageDeed(node: number, prisoners: number, free: number, keys: number): Deed {
  const who = FREED[node]!;
  if (free === PRISONERS) {
    return {
      title: "You opened the last cage: all fifty are free.",
      text: `${who} Everybody the Lantern King had locked up can go home now. To say thank you, they have a present for each of you.`,
      next: "Next: wait a moment, your present comes to you.",
    };
  }
  return {
    title: `You opened a cage: ${prisoners} people are free.`,
    text: `${who} They followed their stolen lamps down here and the Lantern King locked them up. ${free} of ${PRISONERS} are free now. They will leave gold for your team at the next camp.`,
    next:
      keys > 0
        ? `Next: another cage. Your team has ${keys} more ${keys === 1 ? "key" : "keys"}.`
        : "Next: beat a big fiend. They carry the keys to the other cages.",
  };
}

/** `open`: how many are open by now; `next`: the floor of one that is not. */
export function doorDeed(node: number, open: number, next: number | undefined): Deed {
  return {
    title: "You opened a sealed door.",
    text: `${BEHIND[node]!} There is a piece of gear for each of you, and gold for the team. Doors open: ${open} of ${BEHIND.length}.`,
    next:
      next === undefined
        ? "That was the last one. Nobody remembers who locked them."
        : `Next: the sealed door on floor ${next}. It needs two other keys.`,
  };
}

export function keyDeed(mark: string, door: number, alone: boolean): Deed {
  return {
    title: `You have the ${mark} key.`,
    text: `Four keys lie on these floors, and two of them open the sealed door on floor ${door}. Behind it are presents for the whole team.`,
    next: alone
      ? "Next: find the door and look at the marks on its two locks."
      : "Next: ask somebody without a key which marks the two locks show. You may not see them.",
  };
}
/** The others are not told which: they have to ask. */
export const KEY_NOTE = "Somebody has picked up a key to a sealed door. Ask which mark is on it.";

/** Long enough for somebody who reads slowly, in a language that is not their own. */
export const deedMs = ({ title, text, next }: Deed): number =>
  Math.min(4000 + 60 * (title.length + text.length + next.length), 25_000);
/** Held up for so long by a fight, it is no longer about what somebody has "just" done. */
export const LATE_MS = 120_000;

/** So long after a box was last seen the X key is still meant for it, not for the practice. */
export const X_MS = 1000;

export interface DeedScene {
  /** Nothing can be read now: camp, help, the introduction of a boss. */
  covered: boolean;
  /** Fiends are at the own hero, or something more urgent stands in its place. */
  busy: boolean;
  /** On another floor "this floor" and "next" would no longer be true. */
  level: number;
  /** How many bosses the party has beaten. */
  beaten: number;
}

interface Waiting {
  kind: string;
  deed: Deed;
  left: number;
  waited: number;
  /** `frame` has returned it: it is being read, or was when a fight began. */
  seen: boolean;
}

/** One box at a time. In a fight it is away and its time stands still. */
export class DeedBox {
  private queue: Waiting[] = [];
  private calm = CALM_MS;
  private level: number | undefined;
  /** Milliseconds since a box was last seen. */
  private gone = Infinity;

  /**
   * Of one kind only the latest waits, but each step of the King's Staff has its own story. False
   * if it cannot be seen at once: then the short line has to tell of it meanwhile.
   */
  add(kind: string, deed: Deed, scene: DeedScene): boolean {
    this.enter(scene);
    this.queue = this.queue.filter((d) => d.seen || kind === "step" || d.kind !== kind);
    const first = this.queue.length === 0;
    this.queue.push({ kind, deed, left: deedMs(deed), waited: 0, seen: false });
    return first && !scene.covered && !scene.busy && this.calm >= CALM_MS;
  }

  /**
   * Once per drawn frame, with all the time since the last one: what is to be seen now. Without a
   * scene there is no floor, and nothing is kept for the next.
   */
  frame(scene: DeedScene | undefined, ms: number): Deed | undefined {
    this.gone += ms;
    if (!scene) this.clear();
    else this.enter(scene);
    if (!scene || scene.covered) return undefined;
    const passed = Math.min(ms, MAX_FRAME_MS);
    this.calm = scene.busy ? 0 : this.calm + passed;
    const hidden = this.calm < CALM_MS;
    this.queue.forEach((d, i) => {
      if (hidden || i > 0) d.waited += passed;
      else d.left -= passed;
    });
    this.queue = this.queue.filter((d) => d.left > 0 && d.waited < LATE_MS);
    const [first] = this.queue;
    if (hidden || !first) return undefined;
    first.seen = true;
    this.gone = 0;
    return first.deed;
  }

  /** The reader is done with it, also if it has just gone. False: that was not meant for a box. */
  close(): boolean {
    if (this.gone >= X_MS) return false;
    if (this.queue[0]?.seen) this.queue.shift();
    return true;
  }

  clear(): void {
    this.queue = [];
  }

  /** Away with what is no longer true. */
  private enter({ level, beaten }: DeedScene): void {
    if (level !== this.level) this.clear();
    this.level = level;
    this.queue = this.queue.filter(
      ({ deed: { favour } }) => favour === undefined || !favourLate(favour, beaten),
    );
  }
}
