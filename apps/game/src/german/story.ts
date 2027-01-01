/** The story in German; the English words and the rules are in ../storyText.ts. */
import type { Words } from "../language";
import type { STORY } from "../storyText";

export const STORY_DE: Words<typeof STORY> = {
  yard1: {
    text: "In der ganzen Stadt sind die Lampen aus. Der Lantern King hat alle Lichter mit nach unten genommen. Der Bürgermeister hat Freiwillige gesucht: euch.",
  },
  yard2: {
    text: "Unten warten ein alter Keller voller feuchter Dinge, ein Garten voller Moos und ein Eishaus. Und ganz am Ende ein sehr verstimmter König.",
  },
  late: {
    text: "Der Lantern King hat der Stadt alle Lichter genommen. Dein Team holt sie gerade zurück. Willkommen, du kommst genau richtig.",
  },
  placeCrypt: {
    text: "Der Keller der Stadt. Was niemand mehr brauchte, wurde hier heruntergetragen. Manches davon ist bis heute beleidigt.",
  },
  placeMoss: {
    text: "Das war einmal der Gemüsegarten der Stadt. Seit Jahren hat hier niemand mehr geerntet. Das Gemüse hat es gemerkt.",
  },
  placeIce: {
    text: "Das alte Eishaus. Hier gab es jedes Jahr das Winterfest, bis einmal niemand mehr kam. Einer läuft das Rennen noch immer.",
  },
  placeFoundry: {
    text: "Die alte Gießerei. Hier wurde jede Lampe der Stadt gegossen. Dann kaufte die Stadt ihre Lampen woanders, und niemand hat das Feuer gelöscht.",
  },
  camp2: {
    text: "Ein Zettel an der Wand: „Wer hier ständig meine Lampen anfasst: aufhören. Gezeichnet, der König.“",
  },
  camp3: {
    text: "Irgendwo weiter unten läutet eine Glocke zum Abendessen. Es gibt kein Abendessen.",
  },
  camp4: {
    text: "Die ersten Lampen sind auf dem Heimweg. Es riecht nach Moos und nach fremder Suppe.",
  },
  camp5: {
    text: "Noch ein Zettel: „Mein Personal ist mir sehr treu. Ich bezahle es in Kerzenstummeln.“",
  },
  camp6: {
    text: "Jemand hat den Tisch für zehn gedeckt. Die Pilze bestehen darauf, dass ihr zur Suppe bleibt.",
  },
  camp7: {
    text: "Es ist so kalt, dass man das eigene Gejammer sehen kann. Weitere Lampen sind auf dem Heimweg.",
  },
  camp8: {
    text: "Eine Seite aus einem Tagebuch: „Dreißig Jahre habe ich ihre Straße beleuchtet. Niemand hat je hochgeschaut.“",
  },
  camp9: { text: "Hufspuren im Schnee, sehr groß, meistens im Kreis." },
  camp10: {
    text: "Die letzte Tür. Dahinter: alle Lichter der Stadt und der Mann, der sich früher um sie gekümmert hat.",
  },
  camp11: {
    text: "Unter dem König wird es warm. Da unten hat jemand nie Feierabend gemacht.",
  },
  camp12: {
    text: "Ein Schild über den Gussformen: „Tage ohne Auftrag: 10.950.“ Irgendjemand hält die Zahl aktuell.",
  },
  camp13: {
    text: "Gelächter hinter der letzten Tür, und es riecht nach belegten Broten. Das Personal des Königs hat heute Betriebsausflug. Ihr auch.",
  },
  clapper: {
    speaker: "Old Clapper",
    text: "DONG. Abendessen ist um sechs. Ihr steht nicht auf der Liste. DONG.",
  },
  clapperSock: {
    speaker: "Old Clapper",
    text: "DONG. Abendessen ist um ... mmf. Ist das eine Socke? Für mich? Läuten muss ich trotzdem. Aber leise.",
  },
  clapperDown: {
    speaker: "Old Clapper",
    text: "Dong. Na gut. Sagt ihm, ich will meine Nachmittage zurück.",
  },
  morel: {
    speaker: "Mother Morel",
    text: "Seht euch nur an, nichts als Haut und Rüstung. Hinsetzen! Jetzt wird gegessen, sonst werdet ihr es bereuen.",
  },
  morelSoup: {
    speaker: "Mother Morel",
    text: "Ihr habt gegessen? Alles? Na so was. Dann ist das hier nur noch für die Verdauung.",
  },
  morelDown: {
    speaker: "Mother Morel",
    text: "Na schön, ab mit euch. Nehmt einen Schal mit. Der König isst auch nie etwas Richtiges.",
  },
  hog: {
    speaker: "Hoarfrost Hog",
    text: "(Wurde beim Winterfest Zweiter. Ist nie darüber hinweggekommen. Schaut euch an.)",
  },
  hogRibbon: {
    speaker: "Hoarfrost Hog",
    text: "(Liest die Schleife. Liest sie noch einmal. Möchte euch jetzt zeigen, wie er gewonnen hat.)",
  },
  hogRibbonDown: {
    speaker: "Hoarfrost Hog",
    text: "(Legt sich auf seine Schleife, damit sie ihm niemand mehr wegnehmen kann.)",
  },
  hogDown: {
    speaker: "Hoarfrost Hog",
    text: "(Sieht ein, dass ihr gewonnen habt, wenn auch knapp. Legt sich hin und schmollt.)",
  },
  king: {
    speaker: "Lantern King",
    text: "Besuch! Dreißig Jahre lang niemand, und JETZT kommt ihr mich besuchen?",
  },
  kingCard: {
    speaker: "Lantern King",
    text: "Eine Karte? Für mich? Unterschrieben von ... euch allen? Einen Moment. Ich habe da etwas im Auge. Verteidigt euch.",
  },
  won: {
    text: "Der König schnieft. „So weit seid ihr gekommen. Wegen der Lampen?“ Jemand sagt Danke. Er schweigt lange, dann fragt er nach seiner alten Stelle. Heute Abend schaut die ganze Stadt nach oben.",
  },
  wonCard: {
    text: "Die Karte hängt jetzt in der Lampenkammer, wo er sie von seinem Stuhl aus sehen kann.",
  },
  wiped: {
    text: "Der König schickt euch mit einem Zettel nach Hause: „Netter Versuch. Bringt nächstes Mal etwas zu knabbern mit.“ Die Lampen können noch eine Nacht warten.",
  },
  hands: {
    text: "Vier Bosse sitzen auf dem warmen Boden und schnaufen. „Der beste Ausflug seit dreißig Jahren“, sagt der König. Mother Morel hat belegte Brote dabei. Sie reichen für alle.",
  },
  foundryWiped: {
    text: "Der König kommt mit einer Lampe und einer Kanne Tee und sucht euch. „Vorsicht mit dem Boden“, sagt er. „Der ist auf die Stadt auch noch böse.“ Die Lampen in der Stadt brennen trotzdem.",
  },
  handsWiped: {
    text: "Mother Morel verteilt Decken, und Old Clapper lässt euch ausschlafen. „Nächstes Jahr um dieselbe Zeit?“, fragt der König. Die Lampen in der Stadt brennen trotzdem.",
  },
};
