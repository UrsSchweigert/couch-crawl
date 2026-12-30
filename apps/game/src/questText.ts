/**
 * What of the quests is of use to the own hero right now, and which words say it (questWords.ts);
 * the rules are in packages/sim/src/quests.ts. No DOM and no Phaser, so it is tested in Node.
 */
import type { QuestState } from "@couch-crawl/protocol";
import {
  FINAL_FLOOR,
  isHall,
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
import { fill } from "./language";
import { cageDeed, doorDeed, keyDeed, lazyDeed, type Deed } from "./questDeeds";
import { favours, questWords, type Favour } from "./questWords";

export const markName = (mark: number): string => questWords().marks[mark]!;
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
/** What else a step of the King's Staff does, by quest from `FIRST_STAFF` on. */
const EFFECTS: readonly (readonly {
  /** Then the attacks of the boss are drawn on the floor (questView.ts). */
  demo?: true;
  /** What is heard as it is done, close by. */
  sound?: StepSound;
}[])[] = [
  [{ sound: "page" }, { demo: true, sound: "softBell" }, {}],
  [{}, { demo: true }, {}],
  [{}, { demo: true }, {}],
  [{ sound: "page" }, { sound: "page" }, { sound: "page" }, { sound: "page" }],
];
/** The last step of the King's quest. */
const CARD = QUESTS[Quest.Card]!.nodes.length - 1;
const stepText = (quest: number, node: number): Favour["steps"][number] =>
  favours()[quest - FIRST_STAFF]!.steps[node]!;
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

const nextOn = (what: string, floor: number, level: number | undefined): string => {
  const { next, nextHere } = questWords();
  return fill(floor === level ? nextHere : next, { what, floor });
};

/** What comes after a step of the King's Staff, seen from this floor. */
function afterStep(state: QuestState, quest: number, level: number): string {
  const next = stepAhead(state, quest, level);
  const i = quest - FIRST_STAFF;
  const floor =
    next === undefined
      ? Math.min((i + 1) * FLOORS_PER_PLACE, FINAL_FLOOR)
      : QUESTS[quest]!.nodes[next]!.floor!;
  const favour = favours()[i]!;
  const what = next === undefined ? favour.boss : favour.steps[next]!.name;
  return nextOn(what, floor, level);
}

/** At the last stairs down: nobody comes back for the card. Empty if there is nothing to say. */
export const cardLine = (state: QuestState): string =>
  questOn(state, Quest.Card) &&
  !isDone(state, Quest.Card, CARD) &&
  stepOpen(QUESTS[Quest.Card]!.nodes[CARD]!, state.done[Quest.Card])
    ? questWords().cardOpen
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
  const { tracker } = questWords();
  if (questOn(quest, Quest.Fifty)) {
    const free = freed(quest.done[0]);
    const values = { free, all: PRISONERS, keys: quest.cageKeys };
    const text = fill(free < PRISONERS ? tracker.fiftyKeys : tracker.fifty, values);
    lines.push({ quest: Quest.Fifty, text });
  }
  if (questOn(quest, Quest.Doors)) {
    const open = doorsOpen(quest);
    const names = heldBy(quest, own?.slot).map((key) => {
      const door = doorFloor(Math.floor(key / KEYS_PER_PLACE));
      const mark = markName(keyMark(room, key));
      return door === room.level ? mark : fill(tracker.keyBelow, { mark, floor: door });
    });
    const keys = names.join(", ") || tracker.nothing;
    const hold = own ? fill(tracker.hold, { keys }) : "";
    const place = placeOf(room);
    const told = (quest.rubbed & (1 << place)) !== 0 && !isDone(quest, Quest.Doors, place);
    const wanted = (i: 0 | 1): string => markName(keyMark(room, place * KEYS_PER_PLACE + i));
    lines.push({
      quest: Quest.Doors,
      text:
        fill(tracker.doors, { open, all: DOORS }) +
        (open < DOORS ? hold : "") +
        (told ? fill(tracker.wanted, { one: wanted(0), other: wanted(1) }) : ""),
    });
  }
  // The favour for the boss ahead, and always the King's; in his hall only what was done.
  favours().forEach(({ name, finished, steps }, i) => {
    const staff = FIRST_STAFF + i;
    if (!questOn(quest, staff) || (staff === Quest.Card ? beaten > i : beaten !== i)) return;
    const next = stepAhead(quest, staff, room.level ?? 0);
    if (next !== undefined && isHall(room.level)) return;
    const done = steps.filter((_, node) => isDone(quest, staff, node)).length;
    const text =
      next === undefined
        ? `${name}: ${finished}`
        : fill(tracker.favour, {
            ...{ name, done, all: steps.length, what: steps[next]!.name },
            floor: QUESTS[staff]!.nodes[next]!.floor!,
          });
    lines.push({ quest: staff, text });
  });
  return lines;
}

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
  const { nothingHere, notFound, keyFirst, askOthers, otherDoor } = questWords();
  if (!own) return nothingHere;
  const spots = openSpots(sight).filter((s) => s.quest === quest);
  const nearest = (of: readonly QuestSpot[]): QuestSpot | undefined =>
    of
      .filter(found)
      .sort(
        (a, b) => Math.hypot(a.x - own.x, a.y - own.y) - Math.hypot(b.x - own.x, b.y - own.y),
      )[0];
  const lead = (of: readonly QuestSpot[]): Point | string =>
    nearest(of) ?? (of.length > 0 ? notFound : nothingHere);
  const isTurned = (s: QuestSpot, part: number): boolean =>
    sight.quest.turned.some(([q, n, p]) => q === s.quest && n === s.node && p === part);
  if (quest === Quest.Fifty || quest >= FIRST_STAFF) {
    if (quest === Quest.Fifty && spots.length > 0 && sight.quest.cageKeys === 0) return keyFirst;
    if (quest >= FIRST_STAFF) {
      const next = stepAhead(sight.quest, quest, room.level ?? 0);
      if (next === undefined || favourLate(quest, sight.beaten)) return nothingHere;
      const { floor } = QUESTS[quest]!.nodes[next]!;
      if (floor !== room.level) return nextOn(stepText(quest, next).name, floor!, room.level);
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
  if (isDone(sight.quest, Quest.Doors, placeOf(room))) return nothingHere;
  // With a key in hand, going to another one would only swap them, back and forth.
  const has = heldBy(sight.quest, own.slot).some((key) => inPlace(room, key));
  if (has && !alone(sight) && !(told && mine.length === 0 && wanted.length > 0)) {
    const door = doorFloor(placeOf(room));
    return door === room.level ? askOthers : fill(otherDoor, { floor: door });
  }
  const search = told ? wanted : lying;
  if (search.length > 0) return lead(search);
  // Nothing in hand: one can still read the locks to the others.
  return heldBy(sight.quest, own.slot).length === 0 ? lead(locks) : nothingHere;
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
  const { stepFirst, cage, lock } = questWords();
  if (at.quest >= FIRST_STAFF) {
    if (!stepOpen(nodeOf(at), quest.done[at.quest]!)) return say(stepFirst);
    const step = stepText(at.quest, at.node);
    const needed = partyNeeds(sight.able.length);
    const there = sight.places.filter(
      ({ x, y }) => Math.hypot(at.x - x, at.y - y) <= rangeOf(nodeOf(at)),
    );
    return say(
      fill((alone(sight) ? step.alone : undefined) ?? step.near, {
        ...{ n: Math.min(there.length, needed), needed },
      }),
    );
  }
  if (at.quest === Quest.Fifty) {
    if (quest.cageKeys === 0) return say(cage.locked);
    if (!isPair(nodeOf(at))) return say(cage.unlock);
    return say(alone(sight) ? cage.alone : cage.together);
  }
  const held = heldBy(quest, own.slot);
  if (held.includes(at.node * KEYS_PER_PLACE + at.part)) {
    if (!alone(sight)) return say(lock.together);
    const other = held.includes(at.node * KEYS_PER_PLACE + 1 - at.part);
    return say(other ? lock.turned : lock.otherKey);
  }
  const mark = markName(markOf(room, at));
  const here = held.filter((key) => inPlace(room, key));
  if (here.length === 1) return say(fill(lock.wrong, { mark: markName(keyMark(room, here[0]!)) }));
  return say(fill(alone(sight) ? lock.wants : lock.wantsTell, { mark }));
}

export const giftLine = (gold: number): string =>
  gold > 0 ? fill(questWords().gift, { gold }) : "";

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

/** Whoever stood at a thing so shortly before it was done has done it: the server tells it later. */
const JUST_MS = 1000;
/** And this much further off, as one may already be walking on. */
const LEEWAY = 24;

/** In the language of the moment it is read, not of the one it came in. */
export const newsOf = (
  kind: News["kind"],
  words: () => string,
  more: Omit<News, "kind" | "text"> = {},
): News => ({
  ...more,
  kind,
  get text() {
    return words();
  },
});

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
    const add = (kind: News["kind"], text: () => string): void =>
      void news.push(newsOf(kind, text));
    const words = (): ReturnType<typeof questWords>["news"] => questWords().news;
    const held = quest.active ? heldBy(quest, own?.slot) : [];
    // The same run can be started again: then everything done is gone.
    const old = this.before;
    const lost = old?.quest.done.some((mask, q) => (mask & ~quest.done[q]!) !== 0);
    const begins = run !== this.run || !old || lost || old.quest.active !== quest.active;
    if (begins) {
      this.explained.clear();
      this.noted.clear();
      questWords().starts.forEach((_, i) => {
        if (questOn(quest, i)) add("start", () => questWords().starts[i]!);
      });
      if (quest.active & STAFF) add("start", () => questWords().staffStart);
    } else if (quest.active) {
      if (quest.cageKeys > old.quest.cageKeys) {
        add("keys", () => fill(words().cageKey, { keys: quest.cageKeys }));
      }
      const tell = (kind: News["kind"], text: () => string, deed?: () => Deed): void =>
        void news.push(newsOf(kind, text, deed ? { deed: lazyDeed(deed) } : {}));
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
          () =>
            n === PRISONERS ? words().allFree : fill(words().free, { free: n, all: PRISONERS }),
          mine === undefined
            ? undefined
            : () => cageDeed(mine, QUESTS[Quest.Fifty]!.nodes[mine]!.prisoners, n, quest.cageKeys),
        );
      }
      for (const { node, mine } of fresh(Quest.Doors)) {
        const open = doorsOpen(quest);
        const shut = [0, 1, 2].filter((door) => !isDone(quest, Quest.Doors, door));
        // Further down first, so that nobody is sent back up without need.
        const next = shut.find((door) => door > node) ?? shut.at(-1);
        tell(
          "doors",
          () => (open === DOORS ? words().allDoors : words().door),
          mine
            ? () => doorDeed(node, open, next === undefined ? undefined : doorFloor(next))
            : undefined,
        );
      }
      favours().forEach(({ steps }, i) => {
        const q = FIRST_STAFF + i;
        for (const { node, mine } of fresh(q)) {
          const { demo, sound } = EFFECTS[i]![node]!;
          const step = (): Favour["steps"][number] => favours()[i]!.steps[node]!;
          const at = { quest: q, node };
          const last = node === steps.length - 1 ? q : undefined;
          const deed = (): Deed => {
            const { title, text } = step();
            return { title, text, next: afterStep(quest, q, level) };
          };
          news.push(
            newsOf("step", () => step().note, {
              ...(mine ? { deed: lazyDeed(deed, last) } : {}),
              ...(demo ? { demo: at } : {}),
              ...(sound ? { sound: { name: sound, ...at } } : {}),
            }),
          );
        }
      });
      const name = (key: number): string => markName(keyMark(room, key));
      const back = old.held.find((key) => quest.keyHolder[key] === KEY_LIES);
      if (back !== undefined) add("back", () => fill(words().back, { mark: name(back) }));
      const taken = held.filter((key) => !old.held.includes(key)).at(-1);
      if (taken !== undefined) {
        const solo = alone(sight);
        const door = doorFloor(Math.floor(taken / KEYS_PER_PLACE));
        tell(
          "own",
          () => fill(words().own, { mark: name(taken) }),
          this.explained.has(taken) ? undefined : () => keyDeed(name(taken), door, solo),
        );
        this.explained.add(taken);
      }
      quest.keyHolder.forEach((slot, key) => {
        const lay = old.quest.keyHolder[key] === KEY_LIES;
        if (!lay || slot < 0 || slot === own?.slot || this.noted.has(key)) return;
        this.noted.add(key);
        add("taken", () => words().taken);
      });
    }
    const door = questSpots(room).find((s) => nodeOf(s).kind === "door");
    if (
      (room.level !== this.level || run !== this.run) &&
      door &&
      openSpots({ room, quest, beaten }).includes(door)
    ) {
      add("floor", () => words().floor);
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
  private waiting: { news: News; age: number }[] = [];
  private shown: News | undefined;
  private left = 0;

  add(news: News): void {
    const same = this.waiting.findIndex(
      ({ news: { kind } }) => kind === news.kind && kind !== "start",
    );
    if (same >= 0) this.waiting.splice(same, 1);
    this.waiting.push({ news, age: 0 });
  }

  clear(): void {
    this.waiting = [];
    this.shown = undefined;
  }

  /** `ms`: since the last frame; 0 while something lies over the game. */
  now(ms: number): string {
    this.left -= ms;
    for (const each of this.waiting) each.age += ms;
    this.waiting = this.waiting.filter(({ news, age }) => patient(news) || age < STALE_MS);
    if (!this.shown || this.left <= 0) {
      const next = this.waiting.findIndex(({ news }) => !patient(news));
      this.shown = this.waiting.splice(Math.max(next, 0), 1)[0]?.news;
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
