import { describe, expect, it } from "vitest";
import { verdict, waitForCi } from "./ci-gate.mjs";

type Run = { status: string; conclusion: string | null };
const run = (status: string, conclusion: string | null = null): Run => ({ status, conclusion });
const MINUTE = 60_000;

/** CI as it looks after so many minutes; `undefined`: GitHub does not answer. */
async function gate(at: (minutes: number) => Run[] | undefined) {
  let now = 0;
  const said: string[] = [];
  const outcome = await waitForCi({
    runs: async () => {
      const runs = at(now / MINUTE);
      if (!runs) throw new Error("no answer");
      return runs;
    },
    sleep: async (ms: number) => void (now += ms),
    now: () => now,
    say: (line: string) => void said.push(line),
  }).then(
    () => "deploys",
    (error: Error) => error.message,
  );
  return { outcome, minutes: now / MINUTE, said };
}

describe("the gate before a deploy", () => {
  it("lets a commit through whose CI has succeeded", async () => {
    expect(await gate(() => [run("completed", "success")])).toMatchObject({
      outcome: "deploys",
      minutes: 0,
    });
  });

  it("waits for a CI that is queued or running, and says so once", async () => {
    const { outcome, minutes, said } = await gate((m) =>
      m < 2 ? [run("queued")] : m < 20 ? [run("in_progress")] : [run("completed", "success")],
    );
    expect(outcome).toBe("deploys");
    expect(minutes).toBe(20);
    expect(said).toHaveLength(2);
  });

  it.each(["failure", "cancelled", "timed_out", "skipped", "neutral", null])(
    "refuses a CI that ended with %s",
    async (conclusion) => {
      expect(verdict([run("completed", conclusion)])).toBe("failed");
      const { outcome, minutes } = await gate(() => [run("completed", conclusion)]);
      expect(outcome).toContain("CI ended with");
      expect(minutes).toBe(0);
    },
  );

  it("refuses when CI fails while it waits", async () => {
    const { outcome } = await gate((m) =>
      m < 3 ? [run("in_progress")] : [run("completed", "failure")],
    );
    expect(outcome).toContain("failure");
  });

  it("goes by the newest run", () => {
    expect(verdict([run("completed", "failure"), run("completed", "success")])).toBe("failed");
  });

  it("gives a CI that has not begun five minutes, one that hangs an hour", async () => {
    expect(await gate(() => [])).toMatchObject({
      outcome: "CI never ran for this commit.",
      minutes: 5,
    });
    expect((await gate(() => [run("in_progress")])).minutes).toBe(60);
  });

  it("does not take a silent GitHub for an answer", async () => {
    const back = await gate((m) => (m < 7 ? undefined : [run("completed", "success")]));
    expect(back.outcome).toBe("deploys");
    expect((await gate(() => undefined)).outcome).toContain("within an hour");
  });
});
