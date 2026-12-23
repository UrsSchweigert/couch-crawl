/** The words of every mail and of the invoice, changed by the operator. */
import { byId, confirmer, element } from "../account/ui";
import type { OperatorApi, Template } from "./api";
import type { Panel } from "./panel";

export function templatePanel(api: OperatorApi, panel: Panel) {
  const choice = byId<HTMLSelectElement>("template");
  const subject = byId<HTMLInputElement>("template-subject");
  const body = byId<HTMLTextAreaElement>("template-body");
  const note = byId("template-note");
  const reset = byId<HTMLButtonElement>("template-reset");
  const confirm = confirmer(() => resetButton());
  let templates: Template[] = [];

  const chosen = (): Template | undefined => templates.find((t) => t.id === choice.value);
  const written = () => ({ subject: subject.value, body: body.value });

  function resetButton(): void {
    reset.disabled = !chosen()?.custom;
    confirm.twice(reset, `reset:${choice.value}`, "Reset to default", () => {
      void panel.act(reset, async () => {
        await api.saveTemplate(choice.value, undefined);
        await load();
        note.textContent = "Back to the default.";
      });
    });
  }

  function show(): void {
    const template = chosen();
    if (!template) return;
    subject.value = template.subject;
    body.value = template.body;
    byId("template-subject-row").hidden = !template.hasSubject;
    byId("template-placeholders").textContent = template.placeholders.length
      ? `Placeholders: ${template.placeholders
          .map(({ name, required }) => `{${name}}${required ? " (required)" : ""}`)
          .join(", ")}`
      : "No placeholders.";
    byId("template-preview").hidden = true;
    note.textContent = "";
    confirm.reset();
    resetButton();
  }

  async function load(): Promise<void> {
    templates = await api.templates();
    const before = choice.value;
    choice.replaceChildren(
      ...templates.map((t) => new Option(`${t.title}${t.custom ? " (changed)" : ""}`, t.id)),
    );
    if (before) choice.value = before;
    show();
  }

  choice.onchange = show;
  byId("template-try").onclick = () => {
    note.textContent = "";
    void panel.act(null, async () => {
      const made = await api.previewTemplate(choice.value, written());
      const view = byId("template-preview");
      view.replaceChildren(
        ...(made.subject ? [element("h3", made.subject)] : []),
        element("pre", made.body),
      );
      view.hidden = false;
    });
  };
  byId<HTMLFormElement>("template-form").onsubmit = (event) => {
    event.preventDefault();
    note.textContent = "";
    void panel.act(byId<HTMLButtonElement>("template-save"), async () => {
      const id = choice.value;
      await api.saveTemplate(id, written());
      await load();
      note.textContent =
        id === "invitation" ? "Saved. The game server takes it at its next start." : "Saved.";
    });
  };

  return {
    load,
    forget: (): void => {
      templates = [];
      choice.replaceChildren();
      subject.value = body.value = note.textContent = "";
    },
  };
}
