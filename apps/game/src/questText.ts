/**
 * Every word about the quests, and what of them is of use to the own hero right now; the rules are
 * in packages/sim/src/quests.ts. No DOM and no Phaser, so it is tested in Node.
 */
import type { QuestState } from "@couch-crawl/protocol";
import {
  FINAL_FLOOR,
  FIRST_KEY,
  FIRST_STAFF,
  KEYS_PER_PLACE,
  KEY_LIES,
  PARTNER_AWAY,
  PRISONERS,
  QUESTS,
  Quest,
  STAFF,
  favourDone,
  favourLate,
  freed,
  isPair,
  keyMark,
  markOf,
  nodeOf,
  partyNeeds,
  questSpots,
  rangeOf,
  stepOpen,
  type Point,
  type QuestSpot,
  type Room,
} from "@couch-crawl/sim";
import { KEY_NOTE, cageDeed, doorDeed, keyDeed, stepDeed, type Deed } from "./questDeeds";

/** By the number of the mark. */
export const MARKS = ["Moon", "Leaf", "Star", "Fish", "Bell", "Snail"] as const;
const DOORS = 3;
const FLOORS_PER_PLACE = 3;
/** A line about a thing shows this close to it. */
export const NEAR = 120;

/** What one player knows of the quests. */
export interface QuestSight {
  room: Room;
  quest: QuestState;
  /** Undefined for somebody who only looks on. */
  own: (Point & { slot: number }) | undefined;
  /** The slots of all who stand and are steered. */
  able: readonly number[];
  /** Where those are. */
  places: readonly Point[];
  /** How many bosses the party has beaten: it is too late for their favours. */
  beaten: number;
}

/** Made in code (soundSynth.ts). */
export type StepSound = "softBell" | "page";
/** A step of the King's Staff. The things of a pair: where the work is, and what is held for it. */
interface StepText {
  name: string;
  things: readonly [string] | readonly [work: string, hold: string];
  /** For the party: `{n}` of `{needed}` are there. */
  near: string;
  /** The same for a hero who is alone. */
  alone?: string;
  /** Then the attacks of the boss are drawn on the floor (questView.ts). */
  demo?: true;
  /** What is heard as it is done, close by. */
  sound?: StepSound;
}
/** By quest, from `FIRST_STAFF` on. */
const FAVOURS: readonly {
  name: string;
  /** Whom it is for. */
  boss: string;
  finished: string;
  steps: readonly StepText[];
}[] = [
  {
    name: "Afternoons Off",
    boss: "Old Clapper",
    finished: "done, he wears the sock",
    steps: [
      {
        name: "the duty roster",
        things: ["Duty roster"],
        near: "A duty roster. Stand here to read it.",
        sound: "page",
      },
      {
        name: "the practice bells",
        things: ["Little bells", "Big rope"],
        near: "One pulls the big rope, another the little ones.",
        alone: "Pull the big rope, then run to the little ones.",
        demo: true,
        sound: "softBell",
      },
      {
        name: "the great sock",
        things: ["Needles", "Wool"],
        near: "One holds the wool, another knits. It is a very large sock.",
        alone: "Hold the wool, then run to the needles. It is a very large sock.",
      },
    ],
  },
  {
    name: "A Place at the Table",
    boss: "Mother Morel",
    finished: "done, everybody has eaten up",
    steps: [
      {
        name: "the salt sack",
        things: ["Salt sack"],
        near: "Her salt. Stand here to fill the sack.",
      },
      {
        name: "the great onion",
        things: ["Great onion", "Winch"],
        near: "One pulls, another pushes.",
        alone: "Turn the winch, then run and push the onion.",
        demo: true,
      },
      {
        name: "the soup",
        things: ["Soup pot", "Tasting table"],
        near: "One stirs, another tastes.",
        alone: "Taste it, then run and stir.",
      },
    ],
  },
  {
    name: "Second Place",
    boss: "the Hoarfrost Hog",
    finished: "done, he has his ribbon",
    steps: [
      {
        name: "the scoreboard",
        things: ["Scoreboard"],
        near: "Something is under the snow. Stand here to dig.",
      },
      {
        name: "the old race",
        things: ["Starter's flag", "Starting line"],
        near: "One waves the flag, another stands at the line.",
        alone: "Stand at the line, then run and wave the flag.",
        demo: true,
      },
      {
        name: "the first prize",
        things: ["First prize", "Ribbon"],
        near: "One holds the ribbon, another ties the bow.",
        alone: "Hold the ribbon, then run and tie the bow.",
      },
    ],
  },
  {
    name: "The Thank-You Card",
    boss: "the Lantern King",
    finished: "done, signed by all of you",
    steps: [
      {
        name: "his first lamp",
        things: ["Old street lamp"],
        near: "An old street lamp, with a page tied to it. Stand here to light it.",
        sound: "page",
      },
      {
        name: "the garden lamp",
        things: ["Garden lamp", "Ladder"],
        near: "One holds the ladder, another lights the lamp.",
        alone: "Set up the ladder, then run and light the lamp.",
        sound: "page",
      },
      {
        name: "the snowed-in lamp",
        things: ["Snowed-in lamp"],
        near: "One more lamp, one more page.",
        sound: "page",
      },
      {
        name: "the card",
        things: ["A card"],
        near: "A card for the watchman. Everybody together: {n} of {needed} are here.",
        alone: "A card for the watchman. Stand here to sign it.",
        sound: "page",
      },
    ],
  },
];
/** Every line by a thing of these quests, for the tests. */
export const FAVOUR_TEXTS: readonly string[] = FAVOURS.flatMap(({ steps }) =>
  steps.flatMap(({ near, alone = near }) => [near, alone]),
);
/** The last step of the King's quest. */
const CARD = QUESTS[Quest.Card]!.nodes.length - 1;
const STEP_FIRST = "First one of the steps on the floors above.";
const stepText = (quest: number, node: number): StepText =>
  FAVOURS[quest - FIRST_STAFF]!.steps[node]!;
/** What is written over a thing of the King's Staff. */
export const thingName = ({ quest, node, part }: QuestSpot): string =>
  stepText(quest, node).things[part] ?? "";

/**
 * The step to do next, seen from this floor: one here or further down, so that nobody is sent back
 * up without need; else the nearest above. Undefined once the favour is done.
 */
function stepAhead(state: QuestState, quest: number, level: number): number | undefined {
  const done = state.done[quest]!;
  if (favourDone(quest, done)) return undefined;
  const { nodes } = QUESTS[quest]!;
  const open = nodes.flatMap((n, i) => ((done & (1 << i)) === 0 && stepOpen(n, done) ? [i] : []));
  return open.find((i) => nodes[i]!.floor! >= level) ?? open.at(-1);
}

/** Whether the boss of this floor has had its favour done. */
export function favoured(state: QuestState, level: number): boolean {
  const quest = FIRST_STAFF + Math.ceil(level / 3) - 1;
  const boss = level % 3 === 0 || level === FINAL_FLOOR;
  return boss && level > 0 && questOn(state, quest) && favourDone(quest, state.done[quest] ?? 0);
}

export const questOn = ({ active }: QuestState, quest: number): boolean =>
  (active & (1 << quest)) !== 0;
const isDone = (state: QuestState, quest: number, node: number): boolean =>
  (state.done[quest]! & (1 << node)) !== 0;
/** Whether its step is still to be done, also where it can no longer be. */
export const unfinished = (state: QuestState, { quest, node }: QuestSpot): boolean =>
  !isDone(state, quest, node);

/** What comes after a step of the King's Staff, seen from this floor. */
function afterStep(state: QuestState, quest: number, level: number): string {
  const next = stepAhead(state, quest, level);
  const i = quest - FIRST_STAFF;
  const floor =
    next === undefined
      ? Math.min((i + 1) * FLOORS_PER_PLACE, FINAL_FLOOR)
      : QUESTS[quest]!.nodes[next]!.floor!;
  const what = next === undefined ? FAVOURS[i]!.boss : FAVOURS[i]!.steps[next]!.name;
  return `Next: ${what}, on ${floor === level ? "this floor" : `floor ${floor}`}.`;
}

/** At the last stairs down: nobody comes back for the card. Empty if there is nothing to say. */
export const cardLine = (state: QuestState): string =>
  questOn(state, Quest.Card) &&
  !isDone(state, Quest.Card, CARD) &&
  stepOpen(QUESTS[Quest.Card]!.nodes[CARD]!, state.done[Quest.Card])
    ? "The card is not signed yet"
    : "";
const placeOf = (room: Room): number => Math.floor(((room.level ?? 1) - 1) / 3);
/** Each place's sealed door is on its second floor. */
const doorFloor = (place: number): number => place * 3 + 2;
const doorsOpen = (state: QuestState): number =>
  [0, 1, 2].filter((door) => isDone(state, Quest.Doors, door)).length;
const alone = ({ own, able }: QuestSight): boolean =>
  !!own && able.length === 1 && able[0] === own.slot;

/** The keys to the sealed doors somebody has. */
export const heldBy = (state: QuestState, slot: number | undefined): number[] =>
  state.keyHolder.flatMap((holder, key) => (holder === slot ? [key] : []));
const inPlace = (room: Room, key: number): boolean =>
  Math.floor(key / KEYS_PER_PLACE) === placeOf(room);
const fits = (room: Room, key: number): boolean => inPlace(room, key) && key % KEYS_PER_PLACE < 2;

/** What is still of use on this floor: closed cages with their winches, shut doors, lying keys. */
export function openSpots({
  room,
  quest,
  beaten,
}: Pick<QuestSight, "room" | "quest" | "beaten">): QuestSpot[] {
  return questSpots(room).filter((spot) => {
    if (favourLate(spot.quest, beaten)) return false;
    if (!questOn(quest, spot.quest) || isDone(quest, spot.quest, spot.node)) return false;
    return nodeOf(spot).kind !== "key" || quest.keyHolder[spot.node - FIRST_KEY] === KEY_LIES;
  });
}

/**
 * Whether the marks on the locks are to be seen: by those without a key to this door, so that one
 * reads and another turns, and by everybody if nobody is left to read or the merchant has told.
 */
export function readsLocks({ room, quest, own, able }: QuestSight): boolean {
  const has = (slot: number): boolean => heldBy(quest, slot).some((key) => inPlace(room, key));
  return !own || !has(own.slot) || able.every(has) || (quest.rubbed & (1 << placeOf(room))) !== 0;
}

export interface TrackerLine {
  quest: number;
  text: string;
}

/** Under the goal: how far each quest is. */
export function trackerLines({ room, quest, own, beaten }: QuestSight): TrackerLine[] {
  const lines: TrackerLine[] = [];
  if (questOn(quest, Quest.Fifty)) {
    const count = `${freed(quest.done[0])} of ${PRISONERS}`;
    lines.push({
      quest: Quest.Fifty,
      text: `Free the Fifty: ${count}${freed(quest.done[0]) < PRISONERS ? ` · keys ${quest.cageKeys}` : ""}`,
    });
  }
  if (questOn(quest, Quest.Doors)) {
    const open = doorsOpen(quest);
    const names = heldBy(quest, own?.slot).map((key) => {
      const door = doorFloor(Math.floor(key / KEYS_PER_PLACE));
      return MARKS[keyMark(room, key)]! + (door === room.level ? "" : ` (floor ${door})`);
    });
    const hold = own ? ` · you hold: ${names.join(", ") || "nothing"}` : "";
    const place = placeOf(room);
    const told = (quest.rubbed & (1 << place)) !== 0 && !isDone(quest, Quest.Doors, place);
    const wanted = [0, 1].map((i) => MARKS[keyMark(room, place * KEYS_PER_PLACE + i)]!);
    lines.push({
      quest: Quest.Doors,
      text:
        `Sealed Doors: ${open} of ${DOORS}` +
        (open < DOORS ? hold : "") +
        (told ? ` · wanted: ${wanted.join(" and ")}` : ""),
    });
  }
  // The favour for the boss ahead, and always the King's; in his hall only what was done.
  FAVOURS.forEach(({ name, finished, steps }, i) => {
    const staff = FIRST_STAFF + i;
    if (!questOn(quest, staff) || (staff === Quest.Card ? beaten > i : beaten !== i)) return;
    const next = stepAhead(quest, staff, room.level ?? 0);
    if (next !== undefined && room.level === FINAL_FLOOR) return;
    const count = steps.filter((_, node) => isDone(quest, staff, node)).length;
    const way =
      next === undefined
        ? finished
        : `${count} of ${steps.length} · next: ${steps[next]!.name}, floor ${QUESTS[staff]!.nodes[next]!.floor}`;
    lines.push({ quest: staff, text: `${name}: ${way}` });
  });
  return lines;
}

export const NOTHING_HERE = "Nothing to do here.";
export const NOT_FOUND = "Not found yet: explore the floor.";
export const ASK_OTHERS = "Your key may not fit. Ask the others what the locks show.";
export const KEY_FIRST = "First a key: the big fiends have them.";

/**
 * Where a click on the tracker leads the own hero, or why nowhere. `found` says which places it may
 * lead to: a click must not show the way to what the map still keeps to itself.
 */
export function nextStep(
  sight: QuestSight,
  quest: number,
  found: (at: Point) => boolean = () => true,
): Point | string {
  const { room, own } = sight;
  if (!own) return NOTHING_HERE;
  const spots = openSpots(sight).filter((s) => s.quest === quest);
  const nearest = (of: readonly QuestSpot[]): QuestSpot | undefined =>
    of
      .filter(found)
      .sort(
        (a, b) => Math.hypot(a.x - own.x, a.y - own.y) - Math.hypot(b.x - own.x, b.y - own.y),
      )[0];
  const lead = (of: readonly QuestSpot[]): Point | string =>
    nearest(of) ?? (of.length > 0 ? NOT_FOUND : NOTHING_HERE);
  const isTurned = (s: QuestSpot, part: number): boolean =>
    sight.quest.turned.some(([q, n, p]) => q === s.quest && n === s.node && p === part);
  if (quest === Quest.Fifty || quest >= FIRST_STAFF) {
    if (quest === Quest.Fifty && spots.length > 0 && sight.quest.cageKeys === 0) return KEY_FIRST;
    if (quest >= FIRST_STAFF) {
      const next = stepAhead(sight.quest, quest, room.level ?? 0);
      if (next === undefined || favourLate(quest, sight.beaten)) return NOTHING_HERE;
      const { floor } = QUESTS[quest]!.nodes[next]!;
      if (floor !== room.level) return `Next: ${stepText(quest, next).name}, on floor ${floor}.`;
    }
    // The cage or the work itself, unless its winch or its other half is still to be held.
    const useful = spots.filter((s) => {
      const up = !isPair(nodeOf(s)) || isTurned(s, 1);
      return up === (s.part === 0);
    });
    return lead(useful);
  }
  const mine = heldBy(sight.quest, own.slot).filter((key) => fits(room, key));
  const locks = spots.filter((s) => s.node < FIRST_KEY);
  const lying = spots.filter((s) => s.node >= FIRST_KEY);
  const told = (sight.quest.rubbed & (1 << placeOf(room))) !== 0;
  const wanted = lying.filter((s) => fits(room, s.node - FIRST_KEY));
  const mySide = locks.filter((s) => mine.some((key) => key % KEYS_PER_PLACE === s.part));
  // Alone one has to have both keys first.
  const ready = mySide.length > 0 && (!alone(sight) || mine.length === 2);
  if (ready) {
    const unturned = mySide.filter((s) => !isTurned(s, s.part));
    return lead(unturned.length > 0 ? unturned : mySide);
  }
  if (isDone(sight.quest, Quest.Doors, placeOf(room))) return NOTHING_HERE;
  // With a key in hand, going to another one would only swap them, back and forth.
  const has = heldBy(sight.quest, own.slot).some((key) => inPlace(room, key));
  if (has && !alone(sight) && !(told && mine.length === 0 && wanted.length > 0)) {
    const door = doorFloor(placeOf(room));
    return door === room.level ? ASK_OTHERS : `The door for your key is on floor ${door}.`;
  }
  const search = told ? wanted : lying;
  if (search.length > 0) return lead(search);
  // Nothing in hand: one can still read the locks to the others.
  return heldBy(sight.quest, own.slot).length === 0 ? lead(locks) : NOTHING_HERE;
}

/** What to do with the thing the own hero is near, and which it is. */
export function nearLine(sight: QuestSight): { at: QuestSpot; text: string } | undefined {
  const { room, quest, own } = sight;
  if (!own) return undefined;
  const away = (s: Point): number => Math.hypot(s.x - own.x, s.y - own.y);
  const [at] = openSpots(sight)
    .filter((s) => away(s) <= Math.max(NEAR, rangeOf(nodeOf(s))) && nodeOf(s).kind !== "key")
    .sort((a, b) => away(a) - away(b));
  if (!at) return undefined;
  const say = (text: string): { at: QuestSpot; text: string } => ({ at, text });
  if (at.quest >= FIRST_STAFF) {
    if (!stepOpen(nodeOf(at), quest.done[at.quest]!)) return say(STEP_FIRST);
    const step = stepText(at.quest, at.node);
    const needed = partyNeeds(sight.able.length);
    const there = sight.places.filter(
      ({ x, y }) => Math.hypot(at.x - x, at.y - y) <= rangeOf(nodeOf(at)),
    );
    return say(
      ((alone(sight) ? step.alone : undefined) ?? step.near)
        .replace("{n}", String(Math.min(there.length, needed)))
        .replace("{needed}", String(needed)),
    );
  }
  if (at.quest === Quest.Fifty) {
    if (quest.cageKeys === 0) return say("Locked. A big fiend has the key.");
    if (!isPair(nodeOf(at))) return say("Stand by the cage to unlock it.");
    return say(
      alone(sight)
        ? "Turn the winch, then run to the cage."
        : "One holds the winch, another opens the cage.",
    );
  }
  const held = heldBy(quest, own.slot);
  if (held.includes(at.node * KEYS_PER_PLACE + at.part)) {
    if (!alone(sight)) return say("It fits! Now both locks at once.");
    return say(
      held.includes(at.node * KEYS_PER_PLACE + 1 - at.part)
        ? "It fits! It stays turned for ten seconds: now the other lock."
        : "It fits! Now find the key for the other lock.",
    );
  }
  const mark = MARKS[markOf(room, at)]!;
  const here = held.filter((key) => inPlace(room, key));
  if (here.length === 1)
    return say(`Your ${MARKS[keyMark(room, here[0]!)]!} key does not fit this lock.`);
  return say(`This lock wants the ${mark} key.${alone(sight) ? "" : " Tell the others!"}`);
}

export const giftLine = (gold: number): string =>
  gold > 0 ? `Freed friends left ${gold} gold by the fire.` : "";

/** What a piece of news is about: a later one of the same kind takes its place. */
export interface News {
  kind: "start" | "floor" | "keys" | "cages" | "own" | "back" | "taken" | "doors" | "step";
  text: string;
  /** For whoever did it: said in the box instead of the line. */
  deed?: Deed;
  /** The step of the King's Staff that ends with a demonstration. */
  demo?: { quest: number; node: number };
  /** What is heard at that step, for those who are near. */
  sound?: { name: StepSound; quest: number; node: number };
}

const STARTS = [
  "Free the Fifty: the King has locked up fifty townsfolk. Big fiends carry the keys.",
  "The Sealed Doors: three old doors, and keys lying about. Look at the marks.",
] as const;
const STAFF_START =
  "The King's Staff: they are not bad, only forgotten. Do each of them a favour on the way.";

/** Whoever stood at a thing so shortly before it was done has done it: the server tells it later. */
const JUST_MS = 1000;
/** And this much further off, as one may already be walking on. */
const LEEWAY = 24;

/** Notices what has changed from one frame to the next. */
export class QuestNews {
  private run: number | undefined;
  /** By level, not by its walls: those change when a hollow one falls in. */
  private level: number | undefined;
  private before: { quest: QuestState; held: readonly number[] } | undefined;
  /** Milliseconds since the own hero was last at a thing of this floor, by quest and node. */
  private stood = new Map<string, number>();
  /** The keys to the sealed doors that have been explained: they are often swapped. */
  private readonly explained = new Set<number>();
  /** Those of which the others have been told. */
  private readonly noted = new Set<number>();

  /** No floor is seen for a while: where one stood before that is long ago. */
  reset(): void {
    this.stood.clear();
  }

  /** `ms`: all of the time since the last frame, also what a hidden tab has slept. */
  update(sight: QuestSight, ms = 0): News[] {
    const { room, quest, own, beaten } = sight;
    const level = room.level ?? 0;
    const run = (room.seed ?? 0) - level;
    if (level !== this.level || run !== this.run) this.stood.clear();
    this.stand(sight, ms);
    const news: News[] = [];
    const add = (kind: News["kind"], text: string): void => void news.push({ kind, text });
    const held = quest.active ? heldBy(quest, own?.slot) : [];
    // The same run can be started again: then everything done is gone.
    const old = this.before;
    const lost = old?.quest.done.some((mask, q) => (mask & ~quest.done[q]!) !== 0);
    const begins = run !== this.run || !old || lost || old.quest.active !== quest.active;
    if (begins) {
      this.explained.clear();
      this.noted.clear();
      STARTS.forEach((text, i) => {
        if (questOn(quest, i)) add("start", text);
      });
      if (quest.active & STAFF) add("start", STAFF_START);
    } else if (quest.active) {
      if (quest.cageKeys > old.quest.cageKeys) {
        add("keys", `A cage key! You have ${quest.cageKeys}. Each opens one cage.`);
      }
      const tell = (kind: News["kind"], text: string, deed: Deed | undefined): void =>
        void news.push({ kind, text, ...(deed ? { deed } : {}) });
      /** Those done since the last frame, and whether the own hero had a hand in it. */
      const fresh = (q: number): { node: number; mine: boolean }[] =>
        QUESTS[q]!.nodes.flatMap((_, node) =>
          isDone(quest, q, node) && !isDone(old.quest, q, node)
            ? [{ node, mine: this.stood.has(`${q}/${node}`) }]
            : [],
        );
      const cages = fresh(Quest.Fifty);
      if (cages.length > 0) {
        const n = freed(quest.done[0]);
        const mine = cages.find((cage) => cage.mine)?.node;
        tell(
          "cages",
          n === PRISONERS
            ? "All fifty are home. Each of them brought you something."
            : `Thank you! ${n} of ${PRISONERS} are free. They leave gold at the next camp.`,
          mine === undefined
            ? undefined
            : cageDeed(mine, QUESTS[Quest.Fifty]!.nodes[mine]!.prisoners, n, quest.cageKeys),
        );
      }
      for (const { node, mine } of fresh(Quest.Doors)) {
        const open = doorsOpen(quest);
        const shut = [0, 1, 2].filter((door) => !isDone(quest, Quest.Doors, door));
        // Further down first, so that nobody is sent back up without need.
        const next = shut.find((door) => door > node) ?? shut.at(-1);
        tell(
          "doors",
          open === DOORS
            ? "All three doors are open. Nobody remembers who locked them."
            : "The door swings open. Somebody left presents.",
          mine ? doorDeed(node, open, next === undefined ? undefined : doorFloor(next)) : undefined,
        );
      }
      FAVOURS.forEach(({ steps }, i) => {
        const q = FIRST_STAFF + i;
        for (const { node, mine } of fresh(q)) {
          const { demo, sound } = steps[node]!;
          const { title, text, note } = stepDeed(q, node);
          const at = { quest: q, node };
          const last = node === steps.length - 1 ? { favour: q } : {};
          news.push({
            ...{ kind: "step", text: note },
            ...(mine ? { deed: { title, text, next: afterStep(quest, q, level), ...last } } : {}),
            ...(demo ? { demo: at } : {}),
            ...(sound ? { sound: { name: sound, ...at } } : {}),
          });
        }
      });
      const name = (key: number): string => MARKS[keyMark(room, key)]!;
      const back = old.held.find((key) => quest.keyHolder[key] === KEY_LIES);
      if (back !== undefined) add("back", `The ${name(back)} key is back where it lay.`);
      const taken = held.filter((key) => !old.held.includes(key)).at(-1);
      if (taken !== undefined) {
        const door = doorFloor(Math.floor(taken / KEYS_PER_PLACE));
        tell(
          "own",
          `You have the ${name(taken)} key.`,
          this.explained.has(taken) ? undefined : keyDeed(name(taken), door, alone(sight)),
        );
        this.explained.add(taken);
      }
      quest.keyHolder.forEach((slot, key) => {
        const lay = old.quest.keyHolder[key] === KEY_LIES;
        if (!lay || slot < 0 || slot === own?.slot || this.noted.has(key)) return;
        this.noted.add(key);
        add("taken", KEY_NOTE);
      });
    }
    const door = questSpots(room).find((s) => nodeOf(s).kind === "door");
    if (
      (room.level !== this.level || run !== this.run) &&
      door &&
      openSpots({ room, quest, beaten }).includes(door)
    ) {
      add("floor", "A sealed door is on this floor.");
    }
    this.run = run;
    this.level = room.level;
    this.before = { quest, held };
    return news;
  }

  private stand({ room, own, able }: QuestSight, ms: number): void {
    for (const [key, ago] of this.stood) {
      if (ago + ms > JUST_MS) this.stood.delete(key);
      else this.stood.set(key, ago + ms);
    }
    // Whoever is down, or steered by nobody, does nothing.
    if (!own || !able.includes(own.slot)) return;
    for (const spot of questSpots(room)) {
      const away = Math.hypot(spot.x - own.x, spot.y - own.y);
      if (away <= rangeOf(nodeOf(spot)) + LEEWAY) this.stood.set(`${spot.quest}/${spot.node}`, 0);
    }
  }
}

/** What has been unlocked since the last frame, once each: the first of the two spots of a pair. */
export class Unlocked {
  private before: { floor: string; quest: QuestState } | undefined;
  /** The last frame was of another floor. */
  moved = false;

  /** The last state before a reset: online it is still there until the server tells the new one. */
  private stale: QuestState | undefined;

  /** Nothing is seen for a while: whoever comes back has just come. */
  reset(): void {
    this.stale = this.before?.quest ?? this.stale;
    this.before = undefined;
  }

  update({ room, quest }: QuestSight): QuestSpot[] {
    if (quest === this.stale) return [];
    const floor = `${room.seed}/${room.level}`;
    const old = this.before;
    this.before = { floor, quest };
    this.moved = old?.floor !== floor;
    // Whoever has just come sees nothing of what was done before.
    if (!old || this.moved || old.quest.active !== quest.active || old.quest === quest) return [];
    return questSpots(room).filter(
      ({ quest: q, node, part }) =>
        part === 0 && isDone(quest, q, node) && !isDone(old.quest, q, node),
    );
  }
}

/** At least so long a line stands; a long one longer, or nobody could read it. */
const LINE_MS = 3000;
const LETTER_MS = 60;
/** What has just happened is no news any more after this long; what a quest is can wait. */
const STALE_MS = 8000;
const patient = ({ kind }: News): boolean => kind === "start" || kind === "floor";

/** One line at a time, each for a while; what happens goes before what the quests are about. */
export class NewsQueue {
  private waiting: (News & { age: number })[] = [];
  private shown: News | undefined;
  private left = 0;

  add(news: News): void {
    const same = this.waiting.findIndex((n) => n.kind === news.kind && n.kind !== "start");
    if (same >= 0) this.waiting.splice(same, 1);
    this.waiting.push({ ...news, age: 0 });
  }

  clear(): void {
    this.waiting = [];
    this.shown = undefined;
  }

  /** `ms`: since the last frame; 0 while something lies over the game. */
  now(ms: number): string {
    this.left -= ms;
    for (const news of this.waiting) news.age += ms;
    this.waiting = this.waiting.filter((news) => patient(news) || news.age < STALE_MS);
    if (!this.shown || this.left <= 0) {
      const next = this.waiting.findIndex((news) => !patient(news));
      this.shown = this.waiting.splice(Math.max(next, 0), 1)[0];
      if (this.shown) this.left = Math.max(LINE_MS, this.shown.text.length * LETTER_MS);
    }
    return this.shown?.text ?? "";
  }
}

/** The arch stands between its locks. */
export const archAt = (lock: Point): Point => ({ x: lock.x + PARTNER_AWAY / 2, y: lock.y });

/** For the minimap: what can be done here, and where the keys to the cages are. */
export function questPlaces(sight: QuestSight): (Point & { elite?: true })[] {
  const { room, quest } = sight;
  const told = (quest.rubbed & (1 << placeOf(room))) !== 0;
  const spots = openSpots(sight).filter(
    // After the rubbing only the keys that fit are of interest.
    (s) => !told || nodeOf(s).kind !== "key" || fits(room, s.node - FIRST_KEY),
  );
  const elites = quest.elitesAhead.flatMap((i) => {
    const pack = room.packs[i];
    return pack ? [{ x: pack.x, y: pack.y, elite: true as const }] : [];
  });
  return [...spots.map(({ x, y }) => ({ x, y })), ...elites];
}
