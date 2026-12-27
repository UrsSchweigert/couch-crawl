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

/**
 * What comes after the last control is the browser's business. Chromium in a test comes in at the top
 * with the next Tab; the test builds of Firefox and WebKit do not, so there the walk is put before
 * the first control. From there on Tab has to find the way by itself, as in Chromium.
 */
async function toTheTop(page: Page): Promise<void> {
  if (page.context().browser()?.browserType().name() === "chromium") return;
  await page.evaluate(() => {
    const top = document.createElement("span");
    top.tabIndex = -1;
    top.style.position = "fixed";
    document.body.prepend(top);
    top.focus();
    // Gone with the next Tab.
    top.addEventListener("blur", () => setTimeout(() => top.remove()), { once: true });
  });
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
  // Until Tab leaves the page. A field for a day or a time takes several.
  const walk = async (): Promise<void> => {
    for (let i = 0; i < controls * 4 + 20; i++) {
      await page.keyboard.press("Tab");
      const at = await page.evaluate(() => {
        const at = document.activeElement as HTMLElement | null;
        if (!at || at === document.body) return "out";
        const { toReach } = at.dataset;
        delete at.dataset.toReach;
        const { outlineStyle, outlineWidth } = getComputedStyle(at);
        const shown = outlineStyle !== "none" && parseFloat(outlineWidth) >= 1;
        return { name: toReach ?? at.tagName, shown };
      });
      if (at === "out") return;
      if (!at.shown) hidden.push(at.name);
    }
  };
  // It starts behind what was clicked last, so what stands before that comes in a second round.
  await walk();
  await toTheTop(page);
  await walk();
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
