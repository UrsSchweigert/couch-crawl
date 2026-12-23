/**
 * Every word about the quests, and what of them is of use to the own hero right now; the rules are
 * in packages/sim/src/quests.ts. No DOM and no Phaser, so it is tested in Node.
 */
import type { QuestState } from "@couch-crawl/protocol";
import {
  FIRST_KEY,
  KEYS_PER_PLACE,
  KEY_LIES,
  PARTNER_AWAY,
  PRISONERS,
  Quest,
  freed,
  keyMark,
  markOf,
  nodeOf,
  questSpots,
  type Point,
  type QuestSpot,
  type Room,
} from "@couch-crawl/sim";

/** By the number of the mark. */
export const MARKS = ["Moon", "Leaf", "Star", "Fish", "Bell", "Snail"] as const;
const DOORS = 3;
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
}

export const questOn = ({ active }: QuestState, quest: number): boolean =>
  (active & (1 << quest)) !== 0;
const isDone = (state: QuestState, quest: number, node: number): boolean =>
  (state.done[quest]! & (1 << node)) !== 0;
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
export function openSpots({ room, quest }: Pick<QuestSight, "room" | "quest">): QuestSpot[] {
  return questSpots(room).filter((spot) => {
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
export function trackerLines({ room, quest, own }: QuestSight): TrackerLine[] {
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
  return lines;
}

export const NOTHING_HERE = "Nothing to do here.";
export const ASK_OTHERS = "Your key may not fit. Ask the others what the locks show.";
export const KEY_FIRST = "First a key: the big fiends have them.";

/** Where a click on the tracker leads the own hero, or why nowhere. */
export function nextStep(sight: QuestSight, quest: number): Point | string {
  const { room, own } = sight;
  if (!own) return NOTHING_HERE;
  const spots = openSpots(sight).filter((s) => s.quest === quest);
  const nearest = (of: readonly QuestSpot[]): QuestSpot | undefined =>
    [...of].sort(
      (a, b) => Math.hypot(a.x - own.x, a.y - own.y) - Math.hypot(b.x - own.x, b.y - own.y),
    )[0];
  const isTurned = (s: QuestSpot, part: number): boolean =>
    sight.quest.turned.some(([q, n, p]) => q === s.quest && n === s.node && p === part);
  if (quest === Quest.Fifty) {
    if (spots.length > 0 && sight.quest.cageKeys === 0) return KEY_FIRST;
    // The cage itself, unless its winch is still to be turned.
    const useful = spots.filter((s) => {
      const up = nodeOf(s).partner === "none" || isTurned(s, 1);
      return up === (s.part === 0);
    });
    return nearest(useful) ?? NOTHING_HERE;
  }
  const mine = heldBy(sight.quest, own.slot).filter((key) => fits(room, key));
  const locks = spots.filter((s) => s.node < FIRST_KEY);
  const lying = spots.filter((s) => s.node >= FIRST_KEY);
  const told = (sight.quest.rubbed & (1 << placeOf(room))) !== 0;
  const wanted = lying.filter((s) => fits(room, s.node - FIRST_KEY));
  const mySide = locks.filter((s) => mine.some((key) => key % KEYS_PER_PLACE === s.part));
  // Alone one has to have both keys first.
  const ready = mySide.length > 0 && (!alone(sight) || mine.length === 2);
  if (ready) return nearest(mySide.filter((s) => !isTurned(s, s.part))) ?? nearest(mySide)!;
  if (isDone(sight.quest, Quest.Doors, placeOf(room))) return NOTHING_HERE;
  // With a key in hand, going to another one would only swap them, back and forth.
  const has = heldBy(sight.quest, own.slot).some((key) => inPlace(room, key));
  if (has && !alone(sight) && !(told && mine.length === 0 && wanted.length > 0)) {
    const door = doorFloor(placeOf(room));
    return door === room.level ? ASK_OTHERS : `The door for your key is on floor ${door}.`;
  }
  const search = told ? wanted : lying;
  if (search.length > 0) return nearest(search)!;
  // Nothing in hand: one can still read the locks to the others.
  return (heldBy(sight.quest, own.slot).length === 0 && nearest(locks)) || NOTHING_HERE;
}

/** What to do with the thing the own hero is near, and which it is. */
export function nearLine(sight: QuestSight): { at: QuestSpot; text: string } | undefined {
  const { room, quest, own } = sight;
  if (!own) return undefined;
  const away = (s: Point): number => Math.hypot(s.x - own.x, s.y - own.y);
  const [at] = openSpots(sight)
    .filter((s) => away(s) <= NEAR && nodeOf(s).kind !== "key")
    .sort((a, b) => away(a) - away(b));
  if (!at) return undefined;
  const say = (text: string): { at: QuestSpot; text: string } => ({ at, text });
  if (at.quest === Quest.Fifty) {
    if (quest.cageKeys === 0) return say("Locked. A big fiend has the key.");
    if (nodeOf(at).partner === "none") return say("Stand by the cage to unlock it.");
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
  kind: "start" | "floor" | "keys" | "cages" | "own" | "back" | "doors";
  text: string;
}

const STARTS = [
  "Free the Fifty: the King has locked up fifty townsfolk. Big fiends carry the keys.",
  "The Sealed Doors: three old doors, and keys lying about. Look at the marks.",
] as const;

/** Notices what has changed from one frame to the next. */
export class QuestNews {
  private run: number | undefined;
  /** By level, not by its walls: those change when a hollow one falls in. */
  private level: number | undefined;
  private before: { quest: QuestState; held: readonly number[] } | undefined;

  update({ room, quest, own }: QuestSight): News[] {
    const level = room.level ?? 0;
    const run = (room.seed ?? 0) - level;
    const news: News[] = [];
    const add = (kind: News["kind"], text: string): void => void news.push({ kind, text });
    const held = quest.active ? heldBy(quest, own?.slot) : [];
    // The same run can be started again: then everything done is gone.
    const old = this.before;
    const lost = old && [0, 1].some((q) => (old.quest.done[q]! & ~quest.done[q]!) !== 0);
    const begins = run !== this.run || !old || lost || old.quest.active !== quest.active;
    if (begins) {
      STARTS.forEach((text, i) => {
        if (questOn(quest, i)) add("start", text);
      });
    } else if (quest.active) {
      if (quest.cageKeys > old.quest.cageKeys) add("keys", `A key! You have ${quest.cageKeys}.`);
      const n = freed(quest.done[0]);
      if (n > freed(old.quest.done[0])) {
        add(
          "cages",
          n === PRISONERS
            ? "All fifty are home. Each of them brought you something."
            : `Thank you! ${n} of ${PRISONERS} are free.`,
        );
      }
      const opened = doorsOpen(quest) > doorsOpen(old.quest);
      if (opened) {
        add(
          "doors",
          doorsOpen(quest) === DOORS
            ? "All three doors are open. Nobody remembers who locked them."
            : "The door swings open. Somebody left presents.",
        );
      }
      const name = (key: number): string => MARKS[keyMark(room, key)]!;
      const back = old.held.find((key) => quest.keyHolder[key] === KEY_LIES);
      if (back !== undefined) add("back", `The ${name(back)} key is back where it lay.`);
      const taken = held.filter((key) => !old.held.includes(key)).at(-1);
      if (taken !== undefined) add("own", `You have the ${name(taken)} key.`);
    }
    const door = questSpots(room).find((s) => nodeOf(s).kind === "door");
    if (
      (room.level !== this.level || run !== this.run) &&
      door &&
      openSpots({ room, quest }).includes(door)
    ) {
      add("floor", "A sealed door is on this floor.");
    }
    this.run = run;
    this.level = room.level;
    this.before = { quest, held };
    return news;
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
