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
const SIGN_IN = "Sign in to see, change or cancel it:\n{account_page}";

export const DEFINITIONS = {
  signin: mail(
    "Sign-in code",
    ["code"],
    [],
    "Your Wickwardens sign-in code",
    "Your code: {code}",
    "It works once, for 10 minutes, on the page that asked for it. If you did not ask for it, " +
      "ignore this mail.",
  ),
  signin_last: mail(
    "Sign-in code, the last one for a while",
    ["code", "long_code"],
    [],
    "Your Wickwardens sign-in code",
    "Your code: {code}",
    "It works once, for 10 minutes, on the page that asked for it.",
    "Many codes were asked for with your address, so we send no more for now. If that was not " +
      "you, nothing has happened to your account. You can still sign in: ask for a code on the " +
      "page as usual, and enter this long code there. It works once, for a day.",
    "Your long code: {long_code}",
    "Give it to nobody.",
  ),
  received: mail(
    "Request received (to the team lead)",
    ["time"],
    ["what", "price_note", "cancel_note", "account_page"],
    "We have your Wickwardens request",
    SESSION + "\n{price_note}",
    "We confirm it or decline it by mail. Until then there is no link.",
    "{cancel_note}",
    SIGN_IN,
  ),
  operator_request: mail(
    "New request (to the operator)",
    ["email", "time"],
    ["what", "panel"],
    "Wickwardens: a session request",
    "{email}\n" + SESSION,
    "Confirm or decline it in the operator panel.\n{panel}",
  ),
  confirmed: mail(
    "Confirmed, nothing to pay (with the link)",
    ["link", "time"],
    ["what", "cancel_note", "account_page"],
    "Your Wickwardens session is confirmed",
    SESSION,
    "Link: {link}\nSend it to your team. It opens at the start time, without an account.",
    "{cancel_note}",
    SIGN_IN,
  ),
  payment: mail(
    "Confirmed, payment details",
    ["amount", "time"],
    ["what", "how_to_pay", "cancel_note", "account_page"],
    "Your Wickwardens request is confirmed: payment is next",
    SESSION,
    "To pay: {amount}.\n{how_to_pay}",
    "The link follows once it is paid. If it is not paid by the start time, the request lapses.",
    "{cancel_note}",
    SIGN_IN,
  ),
  released: mail(
    "Paid: the link",
    ["link", "time"],
    ["what", "cancel_note", "account_page"],
    "Your Wickwardens link",
    SESSION,
    "Link: {link}\nSend it to your team. It opens at the start time, without an account.",
    "{cancel_note}",
    SIGN_IN,
  ),
  declined: mail(
    "Declined",
    ["time"],
    ["what", "credit_note"],
    "Your Wickwardens request is declined",
    SESSION,
    "We cannot run this one.\n{credit_note}",
  ),
  moved: mail(
    "Moved by the operator",
    ["time"],
    ["what", "link_note", "cancel_note", "account_page"],
    "Your Wickwardens session has a new time",
    SESSION,
    "{link_note}",
    "{cancel_note}",
    SIGN_IN,
  ),
  changed: mail(
    "New time asked by the team lead",
    ["time"],
    ["what", "cancel_note", "account_page"],
    "Your new Wickwardens time waits for confirmation",
    SESSION,
    "We confirm it or decline it by mail. Until then the link does not work.",
    "{cancel_note}",
    SIGN_IN,
  ),
  cancelled: mail(
    "Cancelled",
    ["time"],
    ["what", "credit_note"],
    "Your Wickwardens session is cancelled",
    SESSION,
    "There is no link to this session any more.\n{credit_note}",
  ),
  lapsing: mail(
    "About to lapse (to the team lead)",
    ["time", "missing"],
    ["what", "cancel_note", "account_page"],
    "Your Wickwardens request is about to lapse",
    SESSION,
    "{missing}",
    "A request that is still open at its start lapses: there is no session then and it costs " +
      "nothing. You can choose a later time on your account page until the start.",
    "{cancel_note}",
    SIGN_IN,
  ),
  operator_lapsing: mail(
    "About to lapse (to the operator)",
    ["email", "time", "missing"],
    ["what", "panel"],
    "Wickwardens: a request is about to lapse",
    "{email}\n" + SESSION,
    "{missing}",
    "It lapses at its start.\n{panel}",
  ),
  lapsed: mail(
    "Lapsed",
    ["time"],
    ["what", "credit_note"],
    "Your Wickwardens request has lapsed",
    SESSION,
    "It was still open at its start.\n{credit_note}",
  ),
  invoice: mail(
    "Invoice mail",
    ["number"],
    ["company", "amount", "time", "due_date", "what"],
    "Wickwardens invoice {number}",
    "Hello,",
    "attached is invoice {number} for {company}: {amount} for the session on {time}.",
    "Due date: {due_date}. The invoice is in the attached PDF, which your accounting software " +
      "can also read (ZUGFeRD / Factur-X).",
    "Kind regards",
  ),
  storno: mail(
    "Cancellation invoice mail",
    ["number", "original"],
    ["company", "amount", "time", "what"],
    "Wickwardens cancellation invoice {number}",
    "Hello,",
    "attached is cancellation invoice {number}. It cancels invoice {original} for {company}.",
    "Kind regards",
  ),
  thanks: mail(
    "Thank you, with the pictures (sent by hand)",
    ["pictures"],
    ["time", "what", "delete_date"],
    "Thank you for playing Wickwardens",
    "Hello,",
    "thank you for playing Wickwardens with your team on {time}. Attached: {pictures} of your " +
      "session.",
    "If you have a minute, reply and tell us what your team liked and what it missed. If we may " +
      "quote you, please say so, and with which name. Without your written yes we quote nothing.",
    "The pictures show the game only. Our copies are deleted from {delete_date} on.",
    "Kind regards",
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
      "Your team is going to play Wickwardens",
      "Hello {name},",
      "{from} invites you to a round of Wickwardens with your team.",
      "Somebody has stolen every light in town and taken them down into the cellars. Up to ten " +
        "of you go after them together. You play in the browser and need no experience with " +
        "games. There is nothing to install and no account.",
      "Wait until {from} tells you when to join. The game server sleeps while nobody plays, so " +
        "the link does not work at every hour. Use a laptop or desktop computer with a mouse " +
        "and a keyboard. Open the link, check your name and pick a hero.",
      "You can talk to each other in the game: a microphone is optional, and headphones are best.",
      "Your link: {link}",
      "If the link does not find the game, ask {from} for a new one.",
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
 * The templates with `note` in the one of `id`, as a paragraph of its own at the end if the
 * operator's words are without it. Nothing changes for a mail that has no such note.
 */
export function insisting(templates: Templates, id: TemplateId, note: string): Templates {
  const own = templates[id];
  const { placeholders }: Definition = DEFINITIONS[id];
  if (!own || !(note in placeholders) || own.body.includes(`{${note}}`)) return templates;
  return { ...templates, [id]: { ...own, body: `${own.body}\n\n{${note}}` } };
}

/** What is added to the mail about a late cancellation if the operator's words do not say it. */
export const LATE_SAMPLE =
  "You cancelled it less than 24 hours before the start, so nothing comes back: the full price is " +
  "due as a cancellation fee, and an invoice for it stays valid. What we keep is a flat-rate " +
  "compensation. You may show that our loss was lower, or that we had none: we then keep only the " +
  "lower amount, or nothing.";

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
  how_to_pay: "Payment details follow from the organiser.",
  credit_note: "What was paid is back in your account as credit.",
  cancel_note:
    "What you get back if you cancel:\n" +
    "- until Sat, 2 January 2027, 10:00 CET (Europe/Berlin): everything you paid, as money or as credit\n" +
    "- until Sun, 3 January 2027, 10:00 CET (Europe/Berlin): 100% as credit, no money\n" +
    "- after that: nothing\n" +
    "You can ask for another time until Sat, 2 January 2027, 10:00 CET (Europe/Berlin), 48 hours " +
    "before the start.",
  missing: "It is not paid yet: 199.00 EUR.",
  link_note: "Your link stays the same: https://example.com/?code=ABCDEFGH",
  number: "CC-2027-0001",
  original: "CC-2027-0001",
  company: "Example GmbH",
  due_date: "2027-01-11",
  name: "Alex",
  from: "Sam",
  pictures: "3 pictures",
  delete_date: "2027-02-03",
};
