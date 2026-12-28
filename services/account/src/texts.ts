/** The operator's changes to the texts (`templates.ts`). */
import type { MailTemplate } from "@couch-crawl/protocol";
import type { Database } from "./database";
import { Refusal } from "./refusal";
import {
  DEFINITIONS,
  LATE_SAMPLE,
  LINKS_SAMPLE,
  SAMPLES,
  insisting,
  isTemplateId,
  problemWith,
  render,
  type Definition,
  type TemplateId,
  type Templates,
} from "./templates";

const OWN_INVOICE: TemplateId[] = ["invoice_intro", "invoice_payment", "invoice_footer"];
const ISSUED: TemplateId[] = ["invoice", "storno", "storno_intro"];

export interface TemplateView extends MailTemplate {
  id: TemplateId;
  title: string;
  hasSubject: boolean;
  /** Whether the operator has changed it. */
  custom: boolean;
  placeholders: { name: string; required: boolean }[];
}

/** Hands the invitation's words to the game server; undefined: back to its own. */
export type PublishInvitation = (template: MailTemplate | undefined) => Promise<void>;

export class Texts {
  constructor(
    private readonly database: Database,
    private readonly publish?: PublishInvitation,
    /** Invoices are Stripe's: the texts for our own are not offered. */
    private readonly stripe = false,
  ) {}

  list(): Promise<TemplateView[]> {
    return this.database.atomically((tx) => {
      const changed = tx.templates();
      const unused = new Set<string>(this.stripe ? OWN_INVOICE : []);
      // Invoices from before the switch can still be cancelled and sent again.
      if (this.stripe && tx.invoices().length === 0) for (const id of ISSUED) unused.add(id);
      const all = Object.entries(DEFINITIONS) as [TemplateId, Definition][];
      return all
        .filter(([id]) => !unused.has(id))
        .map(([id, fixed]) => ({
          id,
          title: fixed.title,
          hasSubject: fixed.hasSubject,
          custom: !!changed[id],
          subject: changed[id]?.subject ?? fixed.subject,
          body: changed[id]?.body ?? fixed.body,
          placeholders: Object.entries(fixed.placeholders).map(([name, need]) => ({
            name,
            required: need === "required",
          })),
        }));
    });
  }

  private checked(id: unknown, subject: unknown, body: unknown): [TemplateId, MailTemplate] {
    if (!isTemplateId(id) || typeof subject !== "string" || typeof body !== "string") {
      throw new Refusal(400, "bad-request");
    }
    const template = { subject: subject.trim(), body: body.replace(/\r\n/g, "\n").trim() };
    const problem = problemWith(id, template);
    if (problem) throw new Refusal(400, problem);
    return [id, template];
  }

  /** `reset`: back to the default. */
  async save(id: unknown, subject: unknown, body: unknown, reset: unknown): Promise<void> {
    let change: [TemplateId, MailTemplate | undefined];
    if (reset === true) {
      if (!isTemplateId(id)) throw new Refusal(400, "bad-request");
      change = [id, undefined];
    } else change = this.checked(id, subject, body);
    const [which, template] = change;
    if (which === "invitation") {
      try {
        await this.publish?.(template);
      } catch {
        console.error("account: the invitation's words could not be handed on");
        throw new Refusal(503, "not-published");
      }
    }
    await this.database.atomically((tx) => {
      const templates = tx.templates();
      if (template) templates[which] = template;
      else delete templates[which];
      tx.putTemplates(templates);
    });
  }

  preview(id: unknown, subject: unknown, body: unknown): MailTemplate {
    const [which, template] = this.checked(id, subject, body);
    const own = { [which]: template };
    // As it is mailed: with the sentence about cancelling that these words may lack.
    if (which !== "cancelled") {
      const notes = ["cancel_note", "next_step", "lead_note", "feedback_note"];
      const noted = notes.reduce<Templates>((all, note) => insisting(all, which, note), own);
      const waits = which === "received" || which === "changed";
      return render(noted, which, waits ? { ...SAMPLES, lead_note: LINKS_SAMPLE } : SAMPLES);
    }
    const lacks = insisting(own, which, "credit_note");
    const late = { ...SAMPLES, credit_note: LATE_SAMPLE };
    return render(lacks, which, lacks === own ? SAMPLES : late);
  }
}
