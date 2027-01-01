/**
 * The camp and its cards in German; the English words are in ../boonCards.ts. The skills keep the
 * names that are on their buttons.
 */
import { Boon } from "@couch-crawl/sim";
import type { CAMP_WORDS } from "../boonCards";
import type { Words } from "../language";

export const CAMP_DE: Words<typeof CAMP_WORDS> = {
  title: "Ein ruhiger Moment. Was habt ihr gelernt?",
  pick: "Such dir eine Gabe aus",
  look: "Tipp eine der drei an",
  take: "Tipp noch einmal darauf, um sie zu nehmen",
  buy: "Kauft zusammen etwas oder drückt Fertig",
  buyAlone: "Tipp an, was du kaufen willst, dann auf Fertig",
  wait: "Die anderen sind noch nicht so weit",
  held: "Du hast: {boons}",
  learned: "Du hast gelernt: {boons}",
  cards: {
    [Boon.Hearty]: { name: "Kerngesund", text: "+8\u00a0% Gesundheit" },
    [Boon.Sharp]: { name: "Schneid", text: "+8\u00a0% Schaden und Heilung" },
    [Boon.Fleet]: { name: "Flinke Füße", text: "Du läufst 5\u00a0% schneller" },
    [Boon.HelpingHands]: {
      name: "Helfende Hände",
      text: "Du hilfst anderen 25\u00a0% schneller auf, und sie haben dann 15 mehr Gesundheit",
    },
    [Boon.WideSwing]: {
      name: "Weiter Schwung",
      text: "Dein Schwert reicht weiter, +5\u00a0% Schaden",
    },
    [Boon.IronShout]: {
      name: "Eiserner Ruf",
      text: "Taunt hält 1\u00a0s länger, und du nimmst dabei 15\u00a0% weniger Schaden",
    },
    [Boon.ThickSkin]: { name: "Dickes Fell", text: "Du nimmst 6\u00a0% weniger Schaden" },
    [Boon.WarmLight]: { name: "Warmes Licht", text: "Mend gibt sofort 12 mehr Gesundheit" },
    [Boon.BroadCircle]: {
      name: "Großer Kreis",
      text: "Dein Heilkreis ist größer und hält 1\u00a0s länger",
    },
    [Boon.BrightBolt]: {
      name: "Heller Blitz",
      text: "Deine Lichtblitze machen 3 mehr Schaden",
    },
    [Boon.FullQuiver]: { name: "Voller Köcher", text: "Volley schießt 2 Pfeile mehr" },
    [Boon.StrongNet]: {
      name: "Starkes Netz",
      text: "Dein Netz ist größer und hält 1\u00a0s länger",
    },
    [Boon.KeenArrows]: {
      name: "Scharfe Pfeile",
      text: "Jeder 4. Pfeil macht doppelten Schaden",
    },
    [Boon.HeavyOrb]: {
      name: "Schwere Kugel",
      text: "Deine Mondkugel macht 3 mehr Schaden und ringsum die Hälfte davon",
    },
    [Boon.WideMoon]: { name: "Weiter Mond", text: "Pillar und Moonrise treffen weiter herum" },
    [Boon.LongMark]: {
      name: "Langes Mal",
      text: "Mark gibt 3\u00a0% mehr Schaden und hält 1\u00a0s länger",
    },
    [Boon.LongLunge]: {
      name: "Langer Satz",
      text: "Lunge reicht weiter und macht 6 mehr Schaden",
    },
    [Boon.LongStumble]: {
      name: "Langes Stolpern",
      text: "Trip reicht weiter, und die Gegner stolpern länger",
    },
    [Boon.SoftSpot]: {
      name: "Wunder Punkt",
      text: "6\u00a0% mehr Schaden an Gegnern, die hinter anderen her sind",
    },
  },
  keener: ["Jeder 3. Pfeil macht doppelten Schaden", "Jeder 2. Pfeil macht doppelten Schaden"],
};
