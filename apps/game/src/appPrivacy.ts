/**
 * What the app for gamers says about data and who is behind it: its screen "Privacy and contact"
 * (titleView.ts). The website's pages for the app (apps/site/app-privacy.html and the German one) say
 * the same, word for word, and add what concerns the website; apps/solo/test/privacy.test.ts compares.
 * Legal texts: changed only with the owner.
 */
import { inLanguage } from "./language";

const IMPRINT = "https://derschweigert.de/impressum";
/** The owner's choice, 2027-01-01; also on the help pages of the website. */
const MAIL = "mailto:info@wickwardens.com";

export const appPrivacy = inLanguage(
  {
    says: [
      "This app collects no data about you. You do not register, there is no advertising, no analytics service and no tracking, and the app sends us nothing.",
      "Your saved run and your settings are kept on your device. They are gone when you delete the app. A backup of your device may hold a copy.",
      "The full game is sold through Apple, which takes the payment. From Apple the app only learns, on your device, the price and whether the full game is yours. We do not get your name, your address or your payment details.",
      "Apple shows us how often the app was downloaded and bought. If you share such data with app developers in the settings of your device, Apple also shows us how the app is used and when it crashes. None of this tells us who you are.",
      "If you write to us, we use your address and your message to answer you, and keep them for as long as that takes, and until 90 days after the last mail between us (Art. 6(1)(f) GDPR, our interest in answering you). Amazon Web Services receives your mail for us and checks it for spam and viruses.",
      "You may ask for access, correction, deletion, restriction or a copy of your data, object to its use, and complain to a supervisory authority. For us that is the Bavarian State Office for Data Protection Supervision (BayLDA).",
    ],
    controller:
      "Wickwardens is run by DerSchweigert, who is also the controller for your data. Operator, address and contact are in the imprint.",
    links: [
      { words: "Write to us: info@wickwardens.com", to: MAIL },
      { words: "Imprint and contact", to: IMPRINT },
      { words: "This text on the web", to: "https://wickwardens.com/app-privacy.html" },
    ],
  },
  {
    says: [
      "Diese App erhebt keine Daten über dich. Du meldest dich nirgends an, es gibt keine Werbung, keinen Analysedienst und kein Tracking, und die App sendet uns nichts.",
      "Dein gespeicherter Durchgang und deine Einstellungen liegen auf deinem Gerät. Sie sind weg, wenn du die App löschst. Eine Sicherung deines Geräts kann eine Kopie enthalten.",
      "Das ganze Spiel wird über Apple verkauft, und Apple nimmt die Zahlung entgegen. Von Apple erfährt die App nur, auf deinem Gerät, den Preis und ob dir das ganze Spiel gehört. Wir bekommen weder deinen Namen noch deine Anschrift oder deine Zahlungsdaten.",
      "Apple zeigt uns, wie oft die App geladen und gekauft wurde. Wenn du solche Daten in den Einstellungen deines Geräts mit App-Entwicklern teilst, zeigt Apple uns auch, wie die App benutzt wird und wann sie abstürzt. Nichts davon sagt uns, wer du bist.",
      "Wenn du uns schreibst, verwenden wir deine Adresse und deine Nachricht, um dir zu antworten, und bewahren sie so lange auf, wie das dauert, und bis 90 Tage nach der letzten E-Mail zwischen uns (Art. 6 Abs. 1 Buchst. f DSGVO, unser Interesse, dir zu antworten). Amazon Web Services nimmt deine E-Mail für uns entgegen und prüft sie auf Spam und Viren.",
      "Du kannst Auskunft, Berichtigung, Löschung, Einschränkung oder eine Kopie deiner Daten verlangen, der Verwendung widersprechen und dich bei einer Aufsichtsbehörde beschweren. Für uns ist das das Bayerische Landesamt für Datenschutzaufsicht (BayLDA).",
    ],
    controller:
      "DerSchweigert betreibt Wickwardens und ist auch für deine Daten verantwortlich. Betreiber, Anschrift und Kontakt stehen im Impressum.",
    links: [
      { words: "Schreib uns: info@wickwardens.com", to: MAIL },
      { words: "Impressum und Kontakt", to: IMPRINT },
      { words: "Dieser Text im Web", to: "https://wickwardens.com/de/app-privacy.html" },
    ],
  },
);

/** The owner's sentence, as in the game and on the website. */
export const FLASHES =
  "The game contains flashes of light; people with photosensitive epilepsy are advised to be cautious.";
