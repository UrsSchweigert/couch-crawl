/** The choice of a class on the join screen; heroPanel.ts has the one on the surface. */
import { HeroClass, isHeroClass, type HeroClassValue } from "@couch-crawl/protocol";
import { LOOKS } from "./hudState";

const ALL = Object.values(HeroClass);

/** Fills the join form with its choices. The first, chosen, leaves it to the server. */
export function mountClassChoice(field: HTMLElement): () => HeroClassValue | undefined {
  const option = (value: string, name: string, role: string): HTMLElement => {
    const label = document.createElement("label");
    const input = document.createElement("input");
    Object.assign(input, { type: "radio", name: "class", value, checked: value === "" });
    const title = document.createElement("b");
    title.textContent = name;
    const text = document.createElement("span");
    text.textContent = role;
    label.append(input, title, text);
    return label;
  };
  field.replaceChildren(
    option("", "Whatever the party needs", ""),
    ...ALL.map((c) => option(String(c), LOOKS[c].name, LOOKS[c].role)),
  );
  return () => {
    const value = field.querySelector<HTMLInputElement>("input:checked")?.value;
    const chosen = value ? Number(value) : undefined;
    return isHeroClass(chosen) ? chosen : undefined;
  };
}
