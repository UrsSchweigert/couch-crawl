/**
 * Every word of the story and of the guided first minute; docs/specs/onboarding.md has the rules. The
 * story is there in German too (german/story.ts), the guide in English only, as all of the help.
 */
import { HeroClass, type HeroClassValue } from "@couch-crawl/protocol";
import { STORY_DE } from "./german/story";
import { inLanguage } from "./language";

export interface Line {
  /** Who says it; absent: nobody in particular. */
  speaker?: string;
  text: string;
}

export const STORY = {
  yard1: {
    text: "Every lamp in town has gone out. The Lantern King took the lights downstairs. The mayor asked for volunteers: you.",
  },
  yard2: {
    text: "Below: an old cellar full of wet things, a garden of moss, an ice house. And at the bottom, one very cross King.",
  },
  late: {
    text: "The Lantern King has taken every light in town. Your team is getting them back. Welcome, you are just in time.",
  },
  placeCrypt: {
    text: "The town cellar. Whatever nobody needed any more was carried down here. Some of it is still cross about that.",
  },
  placeMoss: {
    text: "This was the town's kitchen garden. Nobody has picked anything for years. The vegetables have noticed.",
  },
  placeIce: {
    text: "The old ice house. They held the winter fair here, until one year nobody came. Someone is still racing.",
  },
  placeFoundry: {
    text: "The Old Foundry. Every lamp in town was cast here. Then the town bought its lamps elsewhere, and nobody put the fire out.",
  },
  camp2: {
    text: 'A note on the wall: "Whoever keeps touching my lamps: stop. Signed, the King."',
  },
  camp3: { text: "Somewhere below, a bell is ringing for supper. There is no supper." },
  camp4: {
    text: "The first lamps are on their way home. The air smells of moss and someone else's soup.",
  },
  camp5: { text: 'Another note: "My staff are very loyal. I pay them in candle ends."' },
  camp6: {
    text: "Somebody has set the table for ten. The mushrooms insist you stay for soup.",
  },
  camp7: { text: "It is cold enough to see your own complaints. More lamps are going home." },
  camp8: {
    text: 'A diary page: "Thirty years I lit their street. Not one of them looked up."',
  },
  camp9: { text: "Hoofprints in the snow, very large, mostly in circles." },
  camp10: {
    text: "The last door. Behind it: every light in town, and the man who used to look after them.",
  },
  camp11: {
    text: "Below the King it gets warm. Somebody down there never went home after work.",
  },
  camp12: {
    text: 'A sign over the moulds: "Days without an order: 10,950." Somebody still changes the number.',
  },
  camp13: {
    text: "Laughter behind the last door, and the smell of sandwiches. The King's staff are on their works outing. So are you.",
  },
  clapper: {
    speaker: "Old Clapper",
    text: "DONG. Supper is at six. You are not on the list. DONG.",
  },
  /** With his favour done, as others below: `questText.ts` has the words of the quest itself. */
  clapperSock: {
    speaker: "Old Clapper",
    text: "DONG. Supper is at... mmf. Is that a sock? For me? I still have to ring. But softly.",
  },
  clapperDown: { speaker: "Old Clapper", text: "Dong. Fine. Tell him I want my afternoons back." },
  morel: {
    speaker: "Mother Morel",
    text: "Look at you, all skin and armour. Sit down! You will eat or you will regret it.",
  },
  morelSoup: {
    speaker: "Mother Morel",
    text: "You ate? All of it? Well. Then this is only to help it settle.",
  },
  morelDown: {
    speaker: "Mother Morel",
    text: "All right, off you go. Take a scarf. He never eats properly either.",
  },
  hog: {
    speaker: "The Hoarfrost Hog",
    text: "(Came second at the winter fair. Has not got over it. Is looking at you.)",
  },
  hogRibbon: {
    speaker: "The Hoarfrost Hog",
    text: "(Reads the ribbon. Reads it again. Would now like to show you how he won it.)",
  },
  hogRibbonDown: {
    speaker: "The Hoarfrost Hog",
    text: "(Lies down on his ribbon, so that nobody can take it back.)",
  },
  hogDown: {
    speaker: "The Hoarfrost Hog",
    text: "(Accepts that you are, narrowly, the winners. Lies down in a sulk.)",
  },
  king: {
    speaker: "The Lantern King",
    text: "Visitors! Thirty years, and NOW people come to see me?",
  },
  kingCard: {
    speaker: "The Lantern King",
    text: "A card? For me? Signed by... all of you? One moment. I have something in my eye. Defend yourselves.",
  },
  won: {
    text: 'The King sniffs. "You came all this way. For the lamps?" Somebody says thank you. He is quiet for a long time, then asks for his old job back. Tonight the whole town looks up.',
  },
  /** After that, with the card signed. */
  wonCard: { text: "The card hangs in the lamp store now, where he can see it from his chair." },
  wiped: {
    text: 'The King sends you home with a note: "Nice try. Bring snacks next time." The lamps can wait one more night.',
  },
  /** Below him, with all four at once beaten. */
  hands: {
    text: 'Four bosses sit on the warm floor and catch their breath. "Best outing in thirty years," says the King. Mother Morel has brought sandwiches. There are enough for everybody.',
  },
  /** Fallen on the way to them. */
  foundryWiped: {
    text: 'The King comes to look for you, with a lamp and a pot of tea. "Mind the floor," he says. "It has not forgiven the town either." The lamps in town are lit all the same.',
  },
  handsWiped: {
    text: 'Mother Morel hands out blankets, and Old Clapper lets you sleep in. "Same time next year?" asks the King. The lamps in town are lit all the same.',
  },
} satisfies Record<string, Line>;
export type StoryKey = keyof typeof STORY;

const story = inLanguage(STORY, STORY_DE);
/** In the language of the player. */
export const storyLine = (key: StoryKey): Line => story()[key];

/** What is read in the camp on this floor. */
export function campLine(level: number): string {
  return (story() as Record<string, Line>)[`camp${level}`]?.text ?? "";
}

/** In braces the keys, put in by keymap.ts. */
export const STEP_TEXT = {
  walk: "Walk: click the ground, or use {walk}.",
  attack: "Attack: click a barrel, or stand by it and press {attack}.",
  dodge:
    "Dodge: press {dodge}. In the leap nothing can hurt you, but it takes 20 of your coloured bar.",
  stairs:
    "The stairs lead down. Walk to them. The party leaves together: click them or press {use} once everyone is near.",
  friends: "The coloured dots on the map are your team. Stay with them: nobody does this alone.",
  done: "That is it. {skill4} and {skill5} are strong skills for hard fights, {potion} drinks a potion, {help} shows all controls. Down you go.",
} as const;

/**
 * The same for thumbs, where the control that is meant glows; touch.ts changes the skills and the
 * tips. `{hand}`: the one at the stick. There is no yard, so no stairs.
 */
export const STEP_TOUCH = {
  walk: "Walk: put your {hand} thumb on the {hand} half of the screen and push the way you want to go.",
  attack: "Attack: hold the large button. It takes the nearest fiend by itself.",
  dodge:
    "Dodge: tap the boot. In the leap nothing can hurt you, but it takes 20 of your coloured bar.",
  friends:
    "Your healers follow you by themselves. Their faces at the upper left show how they are.",
  done: "That is it. The other two windows are for hard fights, and the flask heals you. The pause explains it all.",
} as const;

export const SKILL_TEXT: Record<HeroClassValue, readonly [string, string, string]> = {
  [HeroClass.Warrior]: [
    "Press {skill1}: you spin and hit everything around you.",
    "Press {skill2}: you shove fiends away.",
    "Press {skill3}: you shout, and fiends near you come for you instead of your friends.",
  ],
  [HeroClass.Cleric]: [
    "Press {skill1}: heal a hurt friend. If nobody is hurt, nothing happens.",
    "Press {skill2}: a healing circle, for when friends are hurt.",
    "Press {skill3}: a flash of light pushes fiends away.",
  ],
  [HeroClass.Ranger]: [
    "Press {skill1}: a fan of arrows.",
    "Press {skill2}: a net that slows fiends. It waits until there is one.",
    "Press {skill3}: fiends cannot see you, until you attack.",
  ],
  [HeroClass.Battlemage]: [
    "Press {skill1}: moonlight falls on a group.",
    "Press {skill2}: a wave pushes fiends away.",
    "Press {skill3}: a ray through everybody in a line.",
  ],
  [HeroClass.Rogue]: [
    "Press {skill1}: you leap at a fiend and back.",
    "Press {skill2}: fiends in front of you stumble.",
    "Press {skill3}: fiends cannot see you, and your next hit counts double.",
  ],
};
/** Small, under the first skill. */
export const RIGHT_CLICK = "A right click uses it too; Help can give it another.";
/** The same for thumbs, by what the skill is for (`useOf`); one all round the hero has nothing to slide. */
export const HOLD_TO = {
  way: "Held, it shows its reach. Slide to aim, let go to use it.",
  friend: "Or hold it, and slide to their face.",
  round: undefined,
} as const;
/** After the press of a skill, which may well have had no effect to be seen. */
export const GOOD = "Good.";

export const TIP_TEXT = {
  revive: "A friend is down. Stand next to them to help them up.",
  potion: "Hurt? Press {potion} to drink a potion.",
} as const;
export type TipKey = keyof typeof TIP_TEXT;
