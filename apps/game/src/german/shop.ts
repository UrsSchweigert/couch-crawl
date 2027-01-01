/**
 * The merchant and the gear in German; the English words are in ../shopText.ts and ../gearText.ts.
 * Its buttons are German too (owner, 2026-12-27), unlike all others in the game. The soft hyphens are for five narrow cards.
 */
import { Ware } from "@couch-crawl/sim";
import type { GEAR_WORDS } from "../gearText";
import type { Words } from "../language";
import type { SHOP_WORDS } from "../shopText";

export const GEAR_DE: Words<typeof GEAR_WORDS> = {
  slots: ["Waffe", "Rüstung", "Talisman"],
  rarities: ["fehlt", "einfach", "fein", "selten", "episch", "legendär"],
  fresh: ["Neue Waffe", "Neue Rüstung", "Neuer Talisman"],
  better: ["Bessere Waffe", "Bessere Rüstung", "Besserer Talisman"],
  gives: [
    "+{percent}\u00a0% Schaden und Heilung",
    "+{percent}\u00a0% Gesundheit",
    "Fähigkeiten {percent}\u00a0% früher bereit",
  ],
  was: ["(bisher +{percent}\u00a0%)", "(bisher +{percent}\u00a0%)", "(bisher {percent}\u00a0%)"],
};

export const SHOP_DE: Words<typeof SHOP_WORDS> = {
  barrow: "Der Karren von Mrs. Tallow",
  pot: "Kasse: {gold} Gold",
  greeting: "Mrs. Tallow: In der Tasche nützt Gold keinem, ihr Lieben. Nehmt etwas Suppe.",
  wares: {
    [Ware.Soup]: {
      name: "Karren\u00adsuppe",
      text: "Heiß, für alle. 20\u00a0% mehr Gesundheit, Schaden und Heilung bis zur nächsten Treppe.",
    },
    [Ware.Wick]: {
      name: "Ersatz\u00addocht",
      text: "Einer von euch steht ohne Hilfe wieder auf. Einmal.",
    },
    [Ware.Polish]: {
      name: "Flicken und Polieren",
      text: "Verbessert das schwächste Ausrüstungs\u00adstück eines Helden dauerhaft.",
    },
    [Ware.ChalkNote]: {
      name: "Kreide\u00adzettel",
      text: "Jemand hat hingekritzelt, wo das Geheimnis ist.",
    },
    [Ware.CageKey]: {
      name: "Käfig\u00adschlüssel",
      text: "Passt in einen Käfig. Fragt nicht, woher sie ihn hat.",
    },
    [Ware.DoorRubbing]: {
      name: "Tür\u00adabdruck",
      text: "Zeigt, welche Schlüssel die Tür haben will.",
    },
    [Ware.FloorMap]: {
      name: "Karte der Ebene",
      text: "Zeigt, was auf dieser Ebene noch ist.",
    },
    [Ware.NextMap]: {
      name: "Karte der nächsten Ebene",
      text: "Zeigt, was auf der nächsten Ebene wartet.",
    },
  },
  short: "Es fehlen noch {more} Gold",
  price: "{price} Gold",
  from: "Ab {price} Gold",
  becomes: "{name}: {piece} steigt auf „{rarity}“.",
  choice: "{piece} steigt auf „{rarity}“: {price} Gold",
  mine: "Dein Vorschlag für {whom}: {price} Gold",
  theirs: "Vorschlag von {name} für {whom}: {price} Gold",
  everybody: "alle",
  you: "dich",
  agreed: "Dein Ja: {votes} von {needed}",
  bought: "Gekauft",
  notToday: "Heute nicht",
  allOfOne: "Bei {name} ist schon alles legendär",
  allOfAll: "Bei euch ist schon alles legendär",
  allLegendary: "Alles legendär",
  whom: "Für wen?",
  thing: "{ware} für {whom}, {price} Gold",
  receipt: "Gekauft: {things}. Kasse: {gold}.",
  buttons: {
    propose: "Vorschlagen",
    buy: "Kaufen",
    yes: "Ja: {votes} von {needed}",
    takeBack: "Zurückziehen",
    somebodyElse: "Jemand anders",
    back: "Zurück",
    done: "Fertig (0)",
  },
};
