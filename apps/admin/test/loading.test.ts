import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Backoff } from "../src/backoff";
import { Loading, type Wait } from "../src/loading";

const LOOKING: Wait = { title: "Looking", text: "..." };
const JOINING: Wait = { title: "Joining", text: "...", late: "Slow", patience: 1000, reload: true };

/** As much of an element as the loading screen uses. */
function part() {
  const classes = new Set<string>();
  const attributes = new Map<string, string>();
  return {
    ...{ textContent: "", hidden: false, style: { transform: "" }, onclick: undefined },
    classList: {
      add: (name: string) => void classes.add(name),
      remove: (name: string) => void classes.delete(name),
      contains: (name: string) => classes.has(name),
    },
    getAttribute: (name: string) => attributes.get(name) ?? null,
    setAttribute: (name: string, value: string) => void attributes.set(name, value),
    querySelector: () => part(),
  };
}
function screen(final: boolean) {
  const parts = new Map<string, ReturnType<typeof part>>();
  const root = {
    ...part(),
    querySelector: (selector: string) => {
      if (!parts.has(selector)) parts.set(selector, part());
      return parts.get(selector);
    },
  };
  const loading = new Loading(root as unknown as HTMLElement, final);
  return {
    loading,
    root,
    title: () => parts.get("h1, h2")!.textContent,
    late: () => parts.get(".late")!.textContent,
    button: () => !parts.get("button")!.hidden,
  };
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe("the loading screen", () => {
  it("keeps a final failure, whatever goes on behind it", async () => {
    const { loading, root, title, button } = screen(true);
    loading.say(LOOKING);
    loading.fail("Broken", "Reload.");
    loading.say(JOINING);
    loading.progress(0.5, JOINING);
    vi.advanceTimersByTime(5000);
    expect([title(), button(), loading.failed]).toEqual(["Broken", true, true]);
    loading.hide();
    expect([title(), root.hidden, loading.failed]).toEqual(["Broken", false, true]);

    let went = false;
    void loading.unlessFailed().then(() => (went = true));
    await Promise.resolve();
    expect(went).toBe(false);
    loading.recover();
    await Promise.resolve();
    // Behind it the screen had been taken away.
    expect([went, root.hidden, loading.failed]).toEqual([true, true, false]);
  });

  it("goes on with what came meanwhile once the failure is over", () => {
    const { loading, root, title, button } = screen(true);
    loading.say(LOOKING);
    loading.fail("Broken", "Reload.");
    loading.recover();
    expect([title(), button()]).toEqual(["Looking", false]);
    loading.fail("Broken", "Reload.");
    loading.say(JOINING);
    loading.recover();
    expect([title(), root.hidden]).toEqual(["Joining", false]);
  });

  it("lets a page that tries again replace its failure", () => {
    const { loading, root, title } = screen(false);
    loading.fail("Broken", "Reload.");
    loading.say(LOOKING);
    expect([title(), loading.failed]).toEqual(["Looking", false]);
    loading.fail("Broken", "Reload.");
    loading.hide();
    expect(root.hidden).toBe(true);
  });

  it("offers to reload when it takes too long, and saying it again does not start anew", () => {
    const { loading, late, button } = screen(true);
    loading.say(JOINING);
    vi.advanceTimersByTime(600);
    loading.say(JOINING);
    expect(button()).toBe(false);
    vi.advanceTimersByTime(600);
    expect([late(), button()]).toEqual(["Slow", true]);
  });
});

it("waits longer after each try, up to half a minute", () => {
  const backoff = new Backoff();
  expect([1, 2, 3, 4, 5].map(() => backoff.next())).toEqual([5000, 10_000, 20_000, 30_000, 30_000]);
  backoff.reset();
  expect(backoff.next()).toBe(5000);
});
