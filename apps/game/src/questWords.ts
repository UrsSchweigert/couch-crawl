/**
 * Every word about the quests in English; german/quests.ts has the same in German. In braces what the
 * game puts in: nobody says a sentence that is glued together from parts, as other languages have
 * another order of words.
 */
import { QUESTS_DE } from "./german/quests";
import { inLanguage } from "./language";

export const QUEST_WORDS = {
  /** By the number of the mark. */
  marks: ["Moon", "Leaf", "Star", "Fish", "Bell", "Snail"],
  /** By quest, from `FIRST_STAFF` on. `boss`: whom it is for, as in "Next: the Lantern King". */
  favours: [
    {
      name: "Afternoons Off",
      boss: "Old Clapper",
      finished: "done, he wears the sock",
      steps: [
        {
          name: "the duty roster",
          things: ["Duty roster"],
          near: "A duty roster. Stand here to read it.",
          title: "You read the duty roster.",
          text: '"Mornings: ring. Afternoons: ring. Evenings: ring." It was written by Old Clapper, the town\'s supper bell, who waits on floor 3. He is not angry, only tired. Help him to some rest and he will be easier to fight.',
          note: "Your team read the duty roster: Old Clapper, the bell on floor 3, never gets an afternoon off.",
        },
        {
          name: "the practice bells",
          things: ["Little bells", "Big rope"],
          near: "One pulls the big rope, another the little ones.",
          alone: "Pull the big rope, then run to the little ones.",
          title: "You rang the practice bells.",
          text: "Now you know how Old Clapper fights on floor 3. When you hear his big DONG, step back from him. When the little bells go ding, ding, keep walking.",
          note: "Your team rang the practice bells. On floor 3: at the big DONG step back, at the little bells keep walking.",
        },
        {
          name: "the great sock",
          things: ["Needles", "Wool"],
          near: "One holds the wool, another knits. It is a very large sock.",
          alone: "Hold the wool, then run to the needles. It is a very large sock.",
          title: "You finished the great sock.",
          text: "It goes over Old Clapper, the walking bell. With the sock on, his big DONG does not reach as far, so you can stand closer and still be safe. And at last he gets a little quiet.",
          note: "Your team knitted a sock for Old Clapper. It muffles him: his big DONG does not reach as far now.",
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
          title: "You filled the salt sack.",
          text: "It belongs to Mother Morel, who looked after this garden and cooked for the town. She still cooks for ten, and only one ever comes. She waits on floor 6, and all she wants is somebody who eats up.",
          note: "Your team filled Mother Morel's salt sack. She waits on floor 6 and still cooks for ten. Only one ever comes.",
        },
        {
          name: "the great onion",
          things: ["Great onion", "Winch"],
          near: "One pulls, another pushes.",
          alone: "Turn the winch, then run and push the onion.",
          title: "You pulled up the great onion.",
          text: "It is for Mother Morel's soup. It came out in a straight line, and she charges in a straight line too. When she bows her hat on floor 6, step to the side.",
          note: "Your team pulled up the great onion. On floor 6: when Mother Morel bows her hat, step to the side.",
        },
        {
          name: "the soup",
          things: ["Soup pot", "Tasting table"],
          near: "One stirs, another tastes.",
          alone: "Taste it, then run and stir.",
          title: "You cooked the soup and ate it all.",
          text: "Clean plates are all Mother Morel ever wanted. In return she makes less of a mess in the fight: her falling spores still hurt, but they no longer leave patches that slow you down.",
          note: "Your team ate up Mother Morel's soup. In return her spores no longer leave patches that slow you down.",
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
          title: "You dug out the scoreboard.",
          text: "It is from the town's old winter fair. First: the goose. Second: the Hog. The same for eleven years, until the fair was cancelled. Nobody told the Hog. He is still training on floor 9, and wants to win just once.",
          note: "Your team dug out the scoreboard of the old winter fair: the Hog on floor 9 came second eleven times.",
        },
        {
          name: "the old race",
          things: ["Starter's flag", "Starting line"],
          near: "One waves the flag, another stands at the line.",
          alone: "Stand at the line, then run and wave the flag.",
          title: "You started the old race.",
          text: "The Hog fights the way he ran it: three charges, each at somebody else. Step out of his lane. After the third he is out of breath, and that is your moment to hit him.",
          note: "Your team started the old race. On floor 9: the Hog charges three times, then he is out of breath. Hit him then.",
        },
        {
          name: "the first prize",
          things: ["First prize", "Ribbon"],
          near: "One holds the ribbon, another ties the bow.",
          alone: "Hold the ribbon, then run and tie the bow.",
          title: "You made a first prize.",
          text: "After eleven second places the Hog finally gets a ribbon. He will stop to look at it after his third charge, so you have more time to hit him. The goose need not know.",
          note: "Your team made the Hog a first prize. He will stop to look at it after his third charge: hit him then.",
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
          title: "You lit an old street lamp.",
          text: "The page on it is from the Lantern King's diary: \"Night 1: lit every lamp in town. Nobody looked up.\" He was the town's watchman for thirty years, and nobody ever thanked him. That is why he took the lights.",
          note: "Your team lit one of the Lantern King's old lamps. He was the town's watchman, and nobody ever thanked him.",
        },
        {
          name: "the garden lamp",
          things: ["Garden lamp", "Ladder"],
          near: "One holds the ladder, another lights the lamp.",
          alone: "Set up the ladder, then run and light the lamp.",
          title: "You lit the garden lamp.",
          text: 'Another page of the King\'s diary: "Year 12: a pot of soup by the garden gate. I hope it was for me." It was: Mother Morel put it there. He is lonely, not wicked, and a thank-you would mean a lot to him.',
          note: "Your team lit the garden lamp. The King's diary says he is lonely, not wicked. A thank-you may help.",
        },
        {
          name: "the snowed-in lamp",
          things: ["Snowed-in lamp"],
          near: "One more lamp, one more page.",
          title: "You lit the snowed-in lamp.",
          text: 'A late page of the King\'s diary: "Year 30: my own lamp went out. I waited to see whether anybody would notice." Nobody did, so he took every light in town. Now somebody has noticed: you.',
          note: "Your team lit the snowed-in lamp. When the King's own lamp went out, nobody noticed. So he took them all.",
        },
        {
          name: "the card",
          things: ["A card"],
          near: "A card for the watchman. Everybody together: {n} of {needed} are here.",
          alone: "A card for the watchman. Stand here to sign it.",
          title: "You signed the thank-you card.",
          text: "It is the first thank-you the Lantern King ever gets. Only while his shield is down can you hurt him, and it opens when you solve the plates on his floor. With the card it stays open longer each time.",
          note: "The thank-you card is signed. Each time you break the Lantern King's shield, it will stay open longer.",
        },
      ],
    },
  ],
  stepFirst: "First one of the steps on the floors above.",
  next: "Next: {what}, on floor {floor}.",
  nextHere: "Next: {what}, on this floor.",
  cardOpen: "The card is not signed yet",
  tracker: {
    fifty: "Free the Fifty: {free} of {all}",
    fiftyKeys: "Free the Fifty: {free} of {all} · keys {keys}",
    doors: "Sealed Doors: {open} of {all}",
    hold: " · you hold: {keys}",
    nothing: "nothing",
    keyBelow: "{mark} (floor {floor})",
    wanted: " · wanted: {one} and {other}",
    favour: "{name}: {done} of {all} · next: {what}, floor {floor}",
  },
  nothingHere: "Nothing to do here.",
  notFound: "Not found yet: explore the floor.",
  askOthers: "Your key may not fit. Ask the others what the locks show.",
  keyFirst: "First a key: the big fiends have them.",
  otherDoor: "The door for your key is on floor {floor}.",
  cage: {
    locked: "Locked. A big fiend has the key.",
    unlock: "Stand by the cage to unlock it.",
    alone: "Turn the winch, then run to the cage.",
    together: "One holds the winch, another opens the cage.",
  },
  lock: {
    together: "It fits! Now both locks at once.",
    turned: "It fits! It stays turned for ten seconds: now the other lock.",
    otherKey: "It fits! Now find the key for the other lock.",
    wrong: "Your {mark} key does not fit this lock.",
    wants: "This lock wants the {mark} key.",
    wantsTell: "This lock wants the {mark} key. Tell the others!",
  },
  gift: "Freed friends left {gold} gold by the fire.",
  starts: [
    "Free the Fifty: the King has locked up fifty townsfolk. Big fiends carry the keys.",
    "The Sealed Doors: three old doors, and keys lying about. Look at the marks.",
  ],
  staffStart:
    "The King's Staff: they are not bad, only forgotten. Do each of them a favour on the way.",
  news: {
    cageKey: "A cage key! You have {keys}. Each opens one cage.",
    allFree: "All fifty are home. Each of them brought you something.",
    free: "Thank you! {free} of {all} are free. They leave gold at the next camp.",
    allDoors: "All three doors are open. Nobody remembers who locked them.",
    door: "The door swings open. Somebody left presents.",
    back: "The {mark} key is back where it lay.",
    own: "You have the {mark} key.",
    /** The others are not told which: they have to ask. */
    taken: "Somebody has picked up a key to a sealed door. Ask which mark is on it.",
    floor: "A sealed door is on this floor.",
  },
  /** In the box, for whoever has just done it; `freed` and `behind` begin its text. */
  cageDeed: {
    title: "You opened a cage: {people} people are free.",
    text: "{who} They followed their stolen lamps down here and the Lantern King locked them up. {free} of {all} are free now. They will leave gold for your team at the next camp.",
    nextOne: "Next: another cage. Your team has 1 more key.",
    nextMore: "Next: another cage. Your team has {keys} more keys.",
    nextNone: "Next: beat a big fiend. They carry the keys to the other cages.",
  },
  lastCage: {
    title: "You opened the last cage: all fifty are free.",
    text: "{who} Everybody the Lantern King had locked up can go home now. To say thank you, they have a present for each of you.",
    next: "Next: wait a moment, your present comes to you.",
  },
  doorDeed: {
    title: "You opened a sealed door.",
    text: "{behind} There is a piece of gear for each of you, and gold for the team. Doors open: {open} of {all}.",
    next: "Next: the sealed door on floor {floor}. It needs two other keys.",
    nextNone: "That was the last one. Nobody remembers who locked them.",
  },
  keyDeed: {
    title: "You have the {mark} key.",
    text: "Four keys lie on these floors, and two of them open the sealed door on floor {floor}. Behind it are presents for the whole team.",
    nextAlone: "Next: find the door and look at the marks on its two locks.",
    next: "Next: ask somebody without a key which marks the two locks show. You may not see them.",
  },
  /** Who was in each cage, in the order of the cages: on every floor the plain one, then the other. */
  freed: [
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
  ],
  /** What lay behind each sealed door. */
  behind: [
    "Behind it the town had put away its best things, and then forgotten where.",
    "Behind it was the garden's tool shed, locked since the last harvest.",
    "Behind it were the prizes of the winter fair, which nobody ever came to collect.",
  ],
} as const;

export const questWords = inLanguage(QUEST_WORDS, QUESTS_DE);

interface Step {
  name: string;
  /** The things of a pair: where the work is, and what is held for it. */
  things: readonly string[];
  /** For the party: `{n}` of `{needed}` are there. */
  near: string;
  /** The same for a hero who is alone. */
  alone?: string;
  /** In the box, for whoever did it: what was done and why it matters. */
  title: string;
  text: string;
  /** For those who were not there. */
  note: string;
}
export interface Favour {
  name: string;
  boss: string;
  finished: string;
  steps: readonly Step[];
}
/** The favours for the King's Staff. */
export const favours = (): readonly Favour[] => questWords().favours;
