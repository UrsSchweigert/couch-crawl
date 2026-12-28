/**
 * Every text the service sends or prints: the default, what may stand in it and what must. The
 * operator changes them in the panel.
 */
import {
  fill,
  invitationProblem,
  templateProblem,
  type MailTemplate,
  type TemplateProblem,
} from "@couch-crawl/protocol";
import { whenText } from "./mail";

export interface Definition extends MailTemplate {
  title: string;
  /** Name and whether it must be there. */
  placeholders: Record<string, "required" | "optional">;
  /** An invoice text has no subject. */
  hasSubject: boolean;
  maxBody?: number;
}

const mail = (
  title: string,
  required: string[],
  optional: string[],
  subject: string,
  ...paragraphs: string[]
): Definition => ({
  title,
  placeholders: Object.fromEntries([
    ...required.map((name) => [name, "required" as const]),
    ...optional.map((name) => [name, "optional" as const]),
  ]),
  hasSubject: subject !== "",
  subject,
  body: paragraphs.join("\n\n"),
});

/** A text on the invoice: short, so that the page holds. */
const words = (title: string, optional: string[], max: number, text: string): Definition => ({
  ...mail(title, [], optional, "", text),
  maxBody: max,
});

const SESSION = "{what}\nStart: {time}";
const SIGN_IN = "See, change or cancel it on your account page:\n{account_page}";
const TEAM = "Wickwardens team";
/** What closes every mail to a customer: a word of thanks, and who we are. */
const bye = (thanks: string): string => `${thanks}\n\n${TEAM}`;
/**
 * Every mail to a customer: a greeting, why it comes and what it is, what it has to say, what to do
 * next, thanks and signature.
 */
const HELLO = "Hello,";
const WHY = "You receive this mail because";
const TEAM_LINK =
  "The link for your players: {link}\nIt opens at the start time, and nobody needs an account.";
const SEND_LINK = "Please send the link for your players to your team.";
const FAILED_ANSWER =
  "If you saw it differently, or want to tell us more, please answer this mail.";
const WAIT = "You do not need to do anything now: we will confirm or decline";

const GIFT_RULE =
  "It does not add up with other discounts: if there is more than one for an address, the largest counts.";
const GIFT_KEPT =
  "This is the only mail about it. We keep this address with the discount until 30 days after that day.";

/** In the thank-you mail: it asks, and says nothing of what may follow. */
export const feedbackNote = (accountPage: string | undefined): string =>
  accountPage
    ? "If you have a minute, tell us how it was: what your team liked and what it missed. If you " +
      "like, add a few words about the game that we may quote. Both are up to you:\n" +
      `${accountPage}#feedback\nWithout your written yes we quote nothing.`
    : "If you have a minute, reply and tell us what your team liked and what it missed. If we may " +
      "quote you, please say so, and with which name. Without your written yes we quote nothing.";

/** `text` with a paragraph more: before the thanks if the mail ends as ours do, else at its end. */
export function withParagraph(text: string, more: string): string {
  const parts = text.split("\n\n");
  if (parts.length > 2 && parts.at(-1) === TEAM) parts.splice(-2, 0, more);
  else parts.push(more);
  return parts.join("\n\n");
}

export const DEFINITIONS = {
  signin: mail(
    "Sign-in code",
    ["code"],
    [],
    "Your Wickwardens sign-in code",
    HELLO,
    `${WHY} somebody asked for a code to sign in to Wickwardens with this address.`,
    "Your code: {code}",
    "Enter it on the page that asked for it. It works once, for 10 minutes. If you did not ask for a code, ignore this mail.",
    bye("Thank you for using Wickwardens."),
  ),
  signin_last: mail(
    "Sign-in code, the last one for a while",
    ["code", "long_code"],
    [],
    "Your Wickwardens sign-in code",
    HELLO,
    `${WHY} somebody asked for a code to sign in to Wickwardens with this address. It is the last one for now, because many codes were asked for.`,
    "Your code: {code}\nIt works once, for 10 minutes, on the page that asked for it.",
    "Your long code: {long_code}\nIt works once, for a day. Please give it to nobody.",
    "Enter your code on the page that asked for it. Later you can still sign in: ask for a code on the page as usual, and enter the long code there.",
    "If you did not ask for a code, nothing has happened to your account, and you can ignore this mail.",
    bye("Thank you for using Wickwardens."),
  ),
  received: mail(
    "Request received (to the team lead)",
    ["time"],
    ["what", "price_note", "cancel_note", "lead_note", "account_page"],
    "We have your Wickwardens request",
    HELLO,
    `${WHY} you asked for a Wickwardens session. It tells you that your request has arrived.`,
    SESSION + "\n{price_note}",
    "{cancel_note}",
    `${WAIT} it by mail.`,
    "{lead_note}",
    SIGN_IN,
    bye("Thank you for your request."),
  ),
  operator_request: mail(
    "New request (to the operator)",
    ["email", "time"],
    ["what", "waits", "panel"],
    "Wickwardens: a session request",
    "{email}\n" + SESSION,
    "{waits}",
    "Confirm or decline it in the operator panel.\n{panel}",
  ),
  operator_confirmed: mail(
    "Confirmed automatically (to the operator)",
    ["email", "time"],
    ["what", "news", "pay_note", "panel"],
    "Wickwardens: a session was confirmed automatically",
    "{email}\n" + SESSION,
    "{news}",
    "{pay_note}",
    "You do not need to do anything. If it does not suit you, cancel or move it in the operator panel.\n{panel}",
  ),
  confirmed: mail(
    "Confirmed, nothing to pay (with the link)",
    ["link", "time"],
    ["what", "cancel_note", "lead_note", "account_page"],
    "Your Wickwardens session is confirmed",
    HELLO,
    `${WHY} your Wickwardens session is confirmed. It brings the link for your players, and your own.`,
    SESSION,
    TEAM_LINK,
    "{cancel_note}",
    SEND_LINK,
    "{lead_note}",
    SIGN_IN,
    bye("Thank you for choosing Wickwardens."),
  ),
  payment: mail(
    "Confirmed, payment details",
    ["amount", "time"],
    ["what", "how_to_pay", "pay_by", "cancel_note", "lead_note", "account_page"],
    "Your Wickwardens request is confirmed: payment is next",
    HELLO,
    `${WHY} we have confirmed your request for a Wickwardens session. It tells you what it costs and what comes next.`,
    SESSION,
    "To pay: {amount}.\n{how_to_pay}",
    "{cancel_note}",
    "{pay_by}",
    "{lead_note}",
    SIGN_IN,
    bye("Thank you for choosing Wickwardens."),
  ),
  released: mail(
    "Paid: the link",
    ["link", "time"],
    ["what", "cancel_note", "lead_note", "account_page"],
    "Your Wickwardens link",
    HELLO,
    `${WHY} your Wickwardens session is paid. It brings the link for your players, and your own.`,
    SESSION,
    TEAM_LINK,
    "{cancel_note}",
    SEND_LINK,
    "{lead_note}",
    SIGN_IN,
    bye("Thank you for your payment."),
  ),
  declined: mail(
    "Declined",
    ["time"],
    ["what", "credit_note", "account_page"],
    "Your Wickwardens request is declined",
    HELLO,
    `${WHY} you asked for a Wickwardens session. We are sorry, but we cannot run this one.`,
    SESSION,
    "{credit_note}",
    "You can ask for a new session on your account page:\n{account_page}",
    bye("Thank you for your request."),
  ),
  declined_change: mail(
    "Declined: a new time, so the whole session is cancelled",
    ["time"],
    ["what", "credit_note", "account_page"],
    "Your Wickwardens session is cancelled: we cannot offer the new time",
    HELLO,
    `${WHY} you asked for a new time for your Wickwardens session. We are sorry, but we cannot offer that time.`,
    "{what}\nThe new time: {time}",
    "This cancels the whole session. It does not go back to its earlier time, and a link you already have for your players no longer works.",
    "{credit_note}",
    "Please tell your team if they already have the time or the link. You can ask for a new session on your account page:\n{account_page}",
    bye("Thank you for your understanding."),
  ),
  moved: mail(
    "Moved by the operator",
    ["time"],
    ["what", "link_note", "cancel_note", "lead_note", "account_page"],
    "Your Wickwardens session has a new time",
    HELLO,
    `${WHY} we have moved your Wickwardens session. It tells you the new time.`,
    SESSION,
    "{link_note}",
    "{cancel_note}",
    "Please check that the new time suits you and your team.",
    "{lead_note}",
    SIGN_IN,
    bye("Thank you for your understanding."),
  ),
  changed: mail(
    "New time asked by the team lead",
    ["time"],
    ["what", "cancel_note", "lead_note", "account_page"],
    "We have your request for a new Wickwardens time",
    HELLO,
    `${WHY} you asked for a new time for your Wickwardens session. It tells you that your request has arrived.`,
    SESSION,
    "{cancel_note}",
    `${WAIT} the new time by mail. Until then the link does not work.`,
    "{lead_note}",
    SIGN_IN,
    bye("Thank you for telling us."),
  ),
  cancelled: mail(
    "Cancelled",
    ["time"],
    ["what", "credit_note", "account_page"],
    "Your Wickwardens session is cancelled",
    HELLO,
    `${WHY} your Wickwardens session is cancelled. It confirms that to you.`,
    SESSION,
    "{credit_note}",
    "If your team already has the link, please tell them that it no longer works.",
    "Your account page:\n{account_page}",
    bye("Thank you for your interest in Wickwardens."),
  ),
  lapsing: mail(
    "About to lapse (to the team lead)",
    ["time", "missing"],
    ["what", "cancel_note", "next_step", "lead_note", "account_page"],
    "Your Wickwardens request is about to lapse",
    HELLO,
    `${WHY} your request for a Wickwardens session is still open and the start is near. It is a reminder.`,
    SESSION,
    "{missing}",
    "A request that is still open at its start lapses: there is no session then and it costs nothing. You can choose a later time on your account page until the start.",
    "{cancel_note}",
    "{next_step}",
    "{lead_note}",
    SIGN_IN,
    bye("Thank you for your request."),
  ),
  operator_lapsing: mail(
    "About to lapse (to the operator)",
    ["email", "time", "missing"],
    ["what", "lapse_time", "panel"],
    "Wickwardens: a request is about to lapse",
    "{email}\n" + SESSION,
    "{missing}",
    "{lapse_time}\n{panel}",
  ),
  lapsing_unpaid: mail(
    "Confirmed automatically, about to lapse (to the team lead)",
    ["amount", "deadline", "time"],
    ["what", "how_to_pay", "back_note", "cancel_note", "lead_note", "account_page"],
    "Your Wickwardens session is not paid yet",
    HELLO,
    `${WHY} your Wickwardens session is confirmed, but not paid yet. It is a reminder.`,
    SESSION,
    "To pay: {amount}, by {deadline}.\n{how_to_pay}",
    "If it is not paid by then, the session lapses: its time is free for others again, and it costs nothing. {back_note}",
    "{cancel_note}",
    "If you have paid already, you do not need to do anything.",
    "{lead_note}",
    SIGN_IN,
    bye("Thank you for choosing Wickwardens."),
  ),
  lapsed_unpaid: mail(
    "Confirmed automatically, lapsed because it was not paid in time",
    ["deadline", "time"],
    ["what", "invoice_note", "credit_note", "account_page"],
    "Your Wickwardens session has lapsed: it was not paid in time",
    HELLO,
    `${WHY} your Wickwardens session was not paid by {deadline}. So it has lapsed, and its time is free for others again.`,
    SESSION,
    "{invoice_note}",
    "{credit_note}",
    "You can ask for a new session on your account page:\n{account_page}",
    bye("Thank you for your interest in Wickwardens."),
  ),
  operator_lapsed: mail(
    "Confirmed automatically, lapsed (to the operator)",
    ["email", "time"],
    ["what", "deadline", "panel"],
    "Wickwardens: an unpaid session has lapsed",
    "{email}\n" + SESSION,
    "It was confirmed automatically and not paid by {deadline}. Its time is free again. The invoice is cancelled at Stripe, and credits that were used came back.",
    "You do not need to do anything.\n{panel}",
  ),
  lapsed: mail(
    "Lapsed",
    ["time"],
    ["what", "credit_note", "account_page"],
    "Your Wickwardens request has lapsed",
    HELLO,
    `${WHY} your request for a Wickwardens session has lapsed. It was still open at its start, so there is no session.`,
    SESSION,
    "{credit_note}",
    "You can ask for a new session on your account page:\n{account_page}",
    bye("Thank you for your interest in Wickwardens."),
  ),
  failed: mail(
    "Failed through our fault",
    ["time"],
    ["what", "away_note", "credit_note", "account_page"],
    "We are sorry: your Wickwardens session failed",
    HELLO,
    `${WHY} your Wickwardens session could not be played as booked. The fault was on our side, and we are sorry for that.`,
    SESSION,
    "{away_note}",
    "{credit_note}",
    "If you and your team would like to try again, ask for a new session on your account page:\n{account_page}",
    FAILED_ANSWER,
    bye("Thank you for your patience."),
  ),
  failed_trial: mail(
    "Free trial failed through our fault",
    ["time"],
    ["what", "away_note", "account_page"],
    "We are sorry: your free trial of Wickwardens failed",
    HELLO,
    `${WHY} your free trial of Wickwardens could not be played as booked. The fault was on our side, and we are sorry for that.`,
    SESSION,
    "{away_note}",
    "We invite you to try again: ask for another free trial on your account page, for a time that suits you.\n{account_page}",
    FAILED_ANSWER,
    bye("Thank you for your patience."),
  ),
  invoice: mail(
    "Invoice mail",
    ["number"],
    ["company", "amount", "time", "due_date", "what"],
    "Wickwardens invoice {number}",
    HELLO,
    `${WHY} you booked a Wickwardens session. It brings you invoice {number} for {company}.`,
    "{amount} for the session on {time}.\nDue date: {due_date}.",
    "The invoice is attached as a PDF. Your accounting software can read it too (ZUGFeRD / Factur-X).",
    "Please pay what is still open by the due date, or pass the invoice on to whoever pays it.",
    bye("Thank you for your booking."),
  ),
  storno: mail(
    "Cancellation invoice mail",
    ["number", "original"],
    ["company", "amount", "time", "what"],
    "Wickwardens cancellation invoice {number}",
    HELLO,
    `${WHY} an invoice for your Wickwardens session is cancelled. It brings you cancellation invoice {number}.`,
    "It cancels invoice {original} for {company}, and is attached as a PDF.",
    "Please pass it on to whoever has the first invoice.",
    bye("Thank you for your interest in Wickwardens."),
  ),
  thanks: mail(
    "Thank you, with the pictures (sent by hand)",
    ["pictures"],
    ["time", "what", "delete_date", "feedback_note"],
    "Thank you for playing Wickwardens",
    HELLO,
    `${WHY} you played Wickwardens with your team on {time}. It brings you pictures of that.`,
    "Attached: {pictures} of your session.",
    "The pictures show the game only. Our copies are deleted from {delete_date} on.",
    "{feedback_note}",
    bye("Thank you for playing Wickwardens."),
  ),
  gift: mail(
    "Discount chosen on the account page (to the team lead's own address)",
    ["percent", "until"],
    ["account_page"],
    "Your Wickwardens discount",
    HELLO,
    `${WHY} you chose this address for a discount on Wickwardens.`,
    "You get {percent}% off every paid session, host included, that you request until {until}.",
    GIFT_RULE,
    "It counts by itself when you sign in with this address:\n{account_page}",
    GIFT_KEPT,
    bye("Thank you for telling us about your session."),
  ),
  gift_other: mail(
    "Discount chosen on the account page (to somebody else's address)",
    ["percent", "until", "from"],
    ["account_page"],
    "A Wickwardens discount for you",
    HELLO,
    `${WHY} {from} gave us your address, so that you get a discount on Wickwardens, an online game for teams.`,
    "You get {percent}% off every paid session, host included, that you request until {until}.",
    GIFT_RULE,
    "It counts by itself when you sign in with this address:\n{account_page}",
    `If you do not want it, you do not need to do anything. If we should delete your address now, answer this mail. ${GIFT_KEPT}`,
    bye("Thank you for reading."),
  ),
  invoice_intro: words(
    "Invoice: introduction",
    ["what", "time", "company"],
    250,
    "Thank you for your booking. We charge for the following session on {time}.",
  ),
  invoice_payment: words(
    "Invoice: payment note",
    ["number", "amount", "due_date"],
    300,
    "Please transfer {amount} by {due_date} with the reference {number}.",
  ),
  invoice_footer: words("Invoice: footer", [], 250, "Thank you for playing Wickwardens."),
  storno_intro: words(
    "Cancellation invoice: introduction",
    ["original", "what", "time", "company"],
    250,
    "This cancels invoice {original}. Nothing is to be paid on it.",
  ),
  invitation: {
    ...mail(
      "Invitation to a player (sent by the game server)",
      ["link"],
      ["name", "from"],
      "You are invited to play Wickwardens with your team",
      "Hello {name},",
      "{from} invites you to a round of Wickwardens with your team. It is a game that you play " +
        "together in the browser: nothing to install, no account, no experience with games needed.",
      "Somebody has stolen every light in town and taken them down into the cellars. Up to ten " +
        "of you go after them together.",
      "Your link: {link}",
      "Wait until {from} tells you when to join. The link does not work at every hour, because " +
        "the game server sleeps while nobody plays.",
      "Then open the link on a laptop or desktop computer with a mouse and a keyboard, check your " +
        "name and pick a hero.",
      "You can talk to each other in the game: a microphone is optional, and headphones are best.",
      "If the link does not find the game, ask {from} for a new one.",
      bye("Thank you, and have fun."),
    ),
  },
} satisfies Record<string, Definition>;

export type TemplateId = keyof typeof DEFINITIONS;
export type Templates = Partial<Record<TemplateId, MailTemplate>>;

export const isTemplateId = (id: unknown): id is TemplateId =>
  typeof id === "string" && Object.hasOwn(DEFINITIONS, id);

export function problemWith(id: TemplateId, template: MailTemplate): TemplateProblem | undefined {
  if (id === "invitation") return invitationProblem(template);
  const { placeholders, hasSubject, maxBody }: Definition = DEFINITIONS[id];
  if (hasSubject && template.subject.trim() === "") return "bad-template";
  // Line breaks cost room on the page.
  if (maxBody && template.body.split("\n").length > 4) return "bad-template";
  return templateProblem(template, {
    placeholders: Object.keys(placeholders),
    required: Object.keys(placeholders).filter((name) => placeholders[name] === "required"),
    ...(maxBody ? { maxBody } : {}),
  });
}

export function render(
  templates: Templates,
  id: TemplateId,
  values: Record<string, string>,
): MailTemplate {
  const { subject, body } = templates[id] ?? DEFINITIONS[id];
  return { subject: fill(subject, values), body: fill(body, values) };
}

/**
 * The templates with `note` in the one of `id`, as a paragraph of its own (`withParagraph`) if the
 * operator's words are without it. Nothing changes for a mail that has no such note.
 */
export function insisting(templates: Templates, id: TemplateId, note: string): Templates {
  const own = templates[id];
  const { placeholders }: Definition = DEFINITIONS[id];
  if (!own || !(note in placeholders) || own.body.includes(`{${note}}`)) return templates;
  return { ...templates, [id]: { ...own, body: withParagraph(own.body, `{${note}}`) } };
}

/** What is added to the mail about a late cancellation if the operator's words do not say it. */
export const LATE_SAMPLE =
  "You cancelled it less than 24 hours before the start, so nothing comes back: the full price is " +
  "due as a cancellation fee, and an invoice for it stays valid. What we keep is a flat-rate " +
  "compensation. You may show that our loss was lower, or that we had none: we then keep only the " +
  "lower amount, or nothing.";

/** In the mails about what is not confirmed yet, instead of the team lead's own link. */
export const LINKS_SAMPLE =
  "We mail you your own link, to run the session, when we confirm it, and the link for your " +
  "players once it is paid. Your account page then shows the link for your players too, and from " +
  'the start time the button "Open the session" there leads to the controls.';

/** Made-up values, for the preview. */
export const SAMPLES: Record<string, string> = {
  code: "123456",
  long_code: "ABCD-EFGH-JKLM-NPQR",
  what: "Play (4 hours, 8 to 10 players)",
  time: whenText(Date.parse("2027-01-04T09:00:00Z"), "Europe/Berlin"),
  account_page: "https://example.com/account",
  email: "lead@example.com",
  panel: "https://example.com/panel",
  link: "https://example.com/?code=ABCDEFGH",
  amount: "199.00 EUR",
  price_note: "Price: 199.00 EUR, to be paid once we have confirmed it.",
  how_to_pay: "We send you the payment details separately.",
  credit_note: "What was paid is back in your account as credit.",
  away_note: "Our game server could not be reached for at least 45 minutes of your booked time.",
  cancel_note:
    "What you get back if you cancel:\n" +
    "- until Sat, 2 January 2027, 10:00 CET (Europe/Berlin): everything you paid, as money or as credit\n" +
    "- until Sun, 3 January 2027, 10:00 CET (Europe/Berlin): 100% as credit, no money\n" +
    "- after that: nothing\n" +
    "You can ask for another time until Sat, 2 January 2027, 10:00 CET (Europe/Berlin), 48 hours " +
    "before the start.",
  pay_by:
    "Please pay before the start time. If it is not paid by the start time, the request lapses.",
  deadline: whenText(Date.parse("2026-12-30T09:00:00Z"), "Europe/Berlin"),
  pay_note:
    "To pay: 199.00 EUR, by Wed, 30 December 2026, 10:00 CET (Europe/Berlin). The link goes out " +
    "once it is paid. If it is not paid by then, the session lapses.",
  news: "It has no host, so it was confirmed automatically.",
  waits: "It was not confirmed automatically: this team lead has another trial that is still open.",
  back_note: "The credit that you used comes back.",
  invoice_note: "You do not need to pay the invoice any more.",
  lapse_time: "It lapses at its start.",
  missing: "It is not paid yet: 199.00 EUR.",
  next_step: "Please pay now.",
  lead_note:
    "Your link, to run the session (sign in first; do not send it to your players):\n" +
    "https://example.com/account?session=example\nThe controls open at the start time.",
  link_note: "The link for your players stays the same: https://example.com/?code=ABCDEFGH",
  number: "CC-2027-0001",
  original: "CC-2027-0001",
  company: "Example GmbH",
  due_date: "2027-01-11",
  name: "Alex",
  from: "Sam",
  pictures: "3 pictures",
  delete_date: "2027-02-03",
  feedback_note: feedbackNote("https://example.com/account"),
  percent: "20",
  until: "4 July 2027",
};
