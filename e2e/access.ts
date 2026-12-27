/// <reference types="node" />
/** What an automatic checker and a walk with the Tab key find on a page (docs/specs/access.md). */
import { AxeBuilder } from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

const RULES = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

/** Left as it is, and said in docs/specs/access.md: in a small window the sixteen colours are small. */
const NAMED = (found: { id: string; target: string }): boolean =>
  found.id === "target-size" && /^button\[title=/.test(found.target);

/** Labels, contrast and the like, by the rules of WCAG 2.2 up to AA that a program can check. */
export async function accessible(page: Page, name: string): Promise<void> {
  const { violations } = await new AxeBuilder({ page }).withTags(RULES).analyze();
  const found = violations.flatMap(({ id, help, nodes }) =>
    nodes.map(({ target, failureSummary }) => ({
      id,
      help,
      target: target.join(" "),
      failureSummary,
    })),
  );
  expect
    .soft(
      found.filter((one) => !NAMED(one)),
      name,
    )
    .toEqual([]);
}

/** Tab reaches every control that can be seen, and each shows that it has the focus. */
export async function reachable(page: Page, name: string): Promise<void> {
  const before = await page.evaluateHandle(() => document.activeElement as HTMLElement | null);
  await before.evaluate((e) => e?.blur());
  const controls = await page.evaluate(() => {
    const all = document.querySelectorAll<HTMLElement>(
      "a[href], button, input, select, textarea, summary",
    );
    const seen = [...all].filter(
      (e) =>
        e.checkVisibility({ visibilityProperty: true }) && !e.matches(":disabled, [tabindex='-1']"),
    );
    // Of several radio buttons Tab goes to one, and the arrows to the others.
    const steps = seen.filter((e) => !e.matches("input[type=radio]"));
    steps.forEach(
      (e) => (e.dataset.toReach = e.textContent!.trim().slice(0, 40) || e.id || e.tagName),
    );
    return seen.length;
  });
  const hidden: string[] = [];
  // Tab starts behind what was clicked last, leaves the page after its end and comes in at the top. A
  // field for a day or a time takes several.
  let left = 0;
  for (let i = 0; i < controls * 4 + 20; i++) {
    await page.keyboard.press("Tab");
    const at = await page.evaluate(() => {
      const at = document.activeElement as HTMLElement | null;
      if (!at || at === document.body) return "out";
      const { toReach } = at.dataset;
      delete at.dataset.toReach;
      const { outlineStyle, outlineWidth } = getComputedStyle(at);
      // Inside a field for a day or a time the browser marks the part itself.
      const part = !toReach && at.matches("[type=date], [type=time], [type=datetime-local]");
      const shown = part || (outlineStyle !== "none" && parseFloat(outlineWidth) >= 1);
      return { name: toReach ?? at.tagName, shown };
    });
    if (at === "out" && ++left === 2) break;
    if (at === "out") continue;
    if (!at.shown) hidden.push(at.name);
  }
  const missed = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>("[data-to-reach]")].map((e) => {
      const { toReach } = e.dataset;
      delete e.dataset.toReach;
      return toReach;
    }),
  );
  // The page goes on as it was.
  await before.evaluate((e) => (e && e !== document.body ? e.focus() : undefined));
  expect.soft({ hidden, missed }, `${name} with the Tab key`).toEqual({ hidden: [], missed: [] });
}
