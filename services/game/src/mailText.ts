/** The words of an invitation. Names are checked before; HTML escapes them all the same. */
import { fill, invitationProblem, type Invitee, type MailTemplate } from "@couch-crawl/protocol";

export interface Mail {
  subject: string;
  text: string;
  html: string;
}

const ENTITIES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};
export const escapeHtml = (text: string): string => text.replace(/[&<>"']/g, (c) => ENTITIES[c]!);

/** The operator's words from the file's text; undefined unless they keep the rules. */
export function decodeInvitationText(text: string): MailTemplate | undefined {
  try {
    const { subject, body } = JSON.parse(text) as Record<string, unknown>;
    if (typeof subject !== "string" || typeof body !== "string") return undefined;
    return invitationProblem({ subject, body }) ? undefined : { subject, body };
  } catch {
    return undefined;
  }
}

/** The closing lines of every invitation; no operator text replaces them. */
const footerFor = (from: string): string =>
  `You get this mail because ${from} entered your name and address to invite you. ` +
  "The game does not keep them. Your link carries your name and a number that stands for your " +
  "seat: it is for you alone, so do not pass it on. Replies to this address are not read.";

const page = (subject: string, content: string): string => `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:24px;background:#ffffff;color:#222222;font:16px/1.5 Arial,Helvetica,sans-serif">
<div style="max-width:560px;margin:0 auto">
${content}
</div>
</body>
</html>
`;

const paragraph = (line: string): string =>
  `<p style="margin:0 0 16px">${escapeHtml(line).replace(/\n/g, "<br>")}</p>`;

const small = (line: string): string =>
  `<p style="margin:24px 0 0;padding-top:12px;border-top:1px solid #cccccc;font-size:13px;color:#555555">${escapeHtml(line)}</p>`;

/** The operator's words around the program's own link, sender and footer. */
function writtenMail(template: MailTemplate, from: string, name: string, link: string): Mail {
  const values = { from, name, link };
  const body = fill(template.body, values);
  const footer = footerFor(from);
  const href = escapeHtml(link);
  const anchor = `<a href="${href}" style="color:#6b3f10">${href}</a>`;
  const paragraphs = body.split("\n\n").map((part) => paragraph(part).split(href).join(anchor));
  return {
    subject: template.subject,
    text: `${body}\n\n--\n${footer}`,
    html: page(template.subject, [...paragraphs, small(footer)].join("\n")),
  };
}

export function invitationMail(
  from: string,
  { name }: Invitee,
  link: string,
  template?: MailTemplate,
): Mail {
  if (template) return writtenMail(template, from, name, link);
  // The subject has no names in it: it is a header.
  const subject = "You are invited to play Wickwardens with your team";
  const intro =
    `${from} invites you to a round of Wickwardens with your team. It is a game that you play ` +
    "together in the browser: nothing to install, no account, no experience with games needed.";
  const steps = [
    `Wait until ${from} tells you when to join. The link does not work at every hour, because ` +
      "the game server sleeps while nobody plays.",
    "Use a laptop or desktop computer with a mouse and a keyboard. Phones and tablets do not work.",
    "Open the link, check your name and pick a hero. The game shows you the rest.",
    "You can talk to each other in the game: a microphone is optional, and headphones are best.",
  ];
  const again =
    "If you open the link again, also on another computer, it brings you back to your hero.";
  const story =
    "Somebody has stolen every light in town and taken them down into the cellars. " +
    "Up to ten of you go after them together: you fight silly monsters, find better gear, " +
    "help each other up again and face the Lantern King at the bottom.";
  const trouble = `If the link does not find the game, ask ${from} for a new one.`;
  const thanks = "Thank you, and have fun.";
  const team = "Wickwardens team";
  const footer = footerFor(from);

  const text = [
    `Hello ${name},`,
    intro,
    story,
    `Your link: ${link}`,
    "How to join",
    steps.map((step, i) => `${i + 1}. ${step}`).join("\n"),
    again,
    trouble,
    thanks,
    team,
    `--\n${footer}`,
  ].join("\n\n");

  const href = escapeHtml(link);
  const html = page(
    subject,
    `${paragraph(`Hello ${name},`)}
${paragraph(intro)}
${paragraph(story)}
<p style="margin:0 0 16px"><a href="${href}" style="display:inline-block;padding:12px 20px;background:#6b3f10;color:#ffffff;text-decoration:none;border-radius:4px">Join the game</a></p>
<p style="margin:0 0 16px">Or copy this address into your browser:<br><a href="${href}" style="color:#6b3f10">${href}</a></p>
<h2 style="margin:24px 0 8px;font-size:18px">How to join</h2>
<ol style="margin:0 0 16px;padding-left:24px">
${steps.map((step) => `<li style="margin:0 0 8px">${escapeHtml(step)}</li>`).join("\n")}
</ol>
${paragraph(again)}
${paragraph(trouble)}
${paragraph(thanks)}
${paragraph(team)}
${small(footer)}`,
  );
  return { subject, text, html };
}
