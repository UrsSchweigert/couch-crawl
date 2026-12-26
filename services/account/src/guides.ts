/**
 * The how-to guides, PDFs made by `tools/guides`: two go with mails to a team lead, all four can be
 * downloaded in the operator panel. A guide that is missing or cannot be read stops nothing.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Attachment } from "./mail";
import type { TemplateId } from "./templates";

export const GUIDES = {
  lead: "Wickwardens-guide-team-lead.pdf",
  player: "Wickwardens-guide-players.pdf",
  host: "Wickwardens-guide-host.pdf",
  operator: "Wickwardens-guide-operator.pdf",
} as const;
export type GuideId = keyof typeof GUIDES;
export type Guides = Partial<Record<GuideId, Buffer>>;

export const isGuideId = (id: unknown): id is GuideId =>
  typeof id === "string" && Object.hasOwn(GUIDES, id);

/** The others are for the host and the operator: never for a team lead. */
const FOR_LEADS = ["lead", "player"] as const satisfies readonly GuideId[];

/**
 * The mails about a request and a confirmed booking: received, and the two that bring the link. Not
 * the one about paying, between them: files beside an amount look like an invoice.
 */
const WITH_GUIDES: ReadonlySet<TemplateId> = new Set(["received", "confirmed", "released"]);

export function loadGuides(folder?: string): Guides {
  const at = folder ?? join(dirname(fileURLToPath(import.meta.url)), "../guides");
  const guides: Guides = {};
  for (const id of Object.keys(GUIDES) as GuideId[]) {
    try {
      guides[id] = readFileSync(join(at, GUIDES[id]));
    } catch {
      console.error(`account: the guide "${id}" could not be read`);
    }
  }
  return guides;
}

/** What goes with that mail to a team lead. */
export const guidesWith = (id: TemplateId, guides: Guides): Attachment[] =>
  WITH_GUIDES.has(id)
    ? FOR_LEADS.flatMap((guide) => {
        const data = guides[guide];
        return data ? [{ name: GUIDES[guide], type: "application/pdf", data }] : [];
      })
    : [];

const NAMES: Record<string, string> = {
  [GUIDES.lead]: "a guide for you",
  [GUIDES.player]: "a guide for your players, to pass on",
};
/** The line under a mail that says what is attached. */
export const guidesNote = (attached: Attachment[]): string =>
  `Attached: ${attached.map(({ name }) => NAMES[name]).join(", and ")} (PDF).`;
