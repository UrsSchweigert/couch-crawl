/**
 * The operator's words for mails: a subject and a text with named placeholders such as `{link}`.
 * Shared by the account service and the mail program on the game server.
 */
export interface MailTemplate {
  subject: string;
  body: string;
}

export const MAX_SUBJECT = 150;
export const MAX_BODY = 2500;

const PLACEHOLDER = /\{([a-z_]+)\}/g;

export const placeholdersIn = (text: string): string[] =>
  [...text.matchAll(PLACEHOLDER)].map((found) => found[1]!);

/** Puts the values in; a line that only an empty value was on goes. */
export function fill(text: string, values: Record<string, string>): string {
  return text
    .replace(PLACEHOLDER, (all, name: string) => values[name] ?? all)
    .replace(/[ \t]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export interface TemplateRules {
  placeholders: readonly string[];
  required: readonly string[];
  maxBody?: number;
}

export type TemplateProblem = "bad-template" | "unknown-placeholder" | "missing-placeholder";

/** What is wrong with a template; a required placeholder has to be in the body. */
export function templateProblem(
  { subject, body }: MailTemplate,
  { placeholders, required, maxBody = MAX_BODY }: TemplateRules,
): TemplateProblem | undefined {
  // The subject is a header: one line.
  if (subject.length > MAX_SUBJECT || /[\r\n]/.test(subject)) return "bad-template";
  if (body.trim() === "" || body.length > maxBody) return "bad-template";
  const used = [...placeholdersIn(subject), ...placeholdersIn(body)];
  if (used.some((name) => !placeholders.includes(name))) return "unknown-placeholder";
  const inBody = placeholdersIn(body);
  if (required.some((name) => !inBody.includes(name))) return "missing-placeholder";
  return undefined;
}

/**
 * The invitation: the mail program keeps the sender and the link its own, so the text may bring
 * no address of its own.
 */
export const INVITATION_RULES: TemplateRules = {
  placeholders: ["name", "from", "link"],
  required: ["link"],
};

export function invitationProblem(template: MailTemplate): TemplateProblem | undefined {
  if (template.subject.trim() === "" || placeholdersIn(template.subject).length > 0) {
    return "bad-template";
  }
  if (/:\/\/|www\.|mailto:/i.test(template.subject + template.body)) return "bad-template";
  return templateProblem(template, INVITATION_RULES);
}
