import { describe, expect, it } from "vitest";
import { note, tell } from "./stopped.mjs";

const TAG = "v0.3.1";
const RUN = "https://github.com/someone/game/actions/runs/1";
const BUSY = "A session is running or due within two hours. Nothing is deployed.";
const passed = { result: "success", outputs: { ci: "success" } };
const held = {
  check: { result: "failure", outputs: { ci: "success", why: BUSY } },
  deploy: { result: "skipped", outputs: {} },
};

describe("what the owner is told of a release that stopped", () => {
  const told = (needs: object) => note({ tag: TAG, run: RUN, needs });

  it("passes on why it was held, with the run and the way to start it again", () => {
    const { title, body } = told(held);
    expect(title).toBe("v0.3.1 is not live");
    expect(body).toContain(BUSY);
    expect(body).toContain(RUN);
    expect(body).toContain("Run workflow");
    // Held at the second question, after the preparations.
    const late = told({ check: passed, deploy: { result: "failure", outputs: { why: BUSY } } });
    expect(late).toEqual({ title, body });
  });

  it("tells a failed CI from a session", () => {
    const { title, body } = told({ check: { result: "failure", outputs: { ci: "failure" } } });
    expect(title).toBe("v0.3.1 is not live");
    expect(body).toContain("CI has not succeeded");
  });

  it("does not call a release held that is live, or may be in part", () => {
    const after = (publish: string, why = "") =>
      told({ check: passed, deploy: { result: "failure", outputs: { publish, why } } });
    const unfit = after("success", "The game server does not answer any more.");
    expect(unfit.title).toBe("v0.3.1 is live, but needs a look");
    expect(unfit.body).toContain("does not answer any more");
    expect(after("failure").title).toBe("v0.3.1 may be live only in part");
  });

  it("has words for a stop that nobody explained", () => {
    expect(told({ check: { result: "failure", outputs: {} } }).body).toContain("before anything");
    expect(told({}).title).toBe("v0.3.1 is not live");
  });
});

describe("telling the owner", () => {
  async function run(answers: { latest?: string; open?: string[] }) {
    const made: Record<string, unknown>[] = [];
    const said: string[] = [];
    await tell({
      ...{ tag: TAG, run: RUN, needs: held, repository: "someone/game" },
      say: (line: string) => void said.push(line),
      github: async (path: string, body?: object) => {
        if (body) {
          expect(path).toBe("repos/someone/game/issues");
          made.push(body as Record<string, unknown>);
          return { html_url: "https://github.com/someone/game/issues/9" };
        }
        if (path.endsWith("/releases/latest")) {
          if (!answers.latest) throw new Error("no answer");
          return { tag_name: answers.latest };
        }
        if (!answers.open) throw new Error("no answer");
        return answers.open.map((title) => ({ title }));
      },
    });
    return { made, said: said.join("\n") };
  }

  it("opens an issue that GitHub mails to the owner", async () => {
    const { made } = await run({ latest: TAG, open: ["something else"] });
    expect(made).toHaveLength(1);
    expect(made[0]).toMatchObject({
      title: "v0.3.1 is not live",
      labels: ["needs-human"],
      assignees: ["someone"],
    });
  });

  it("does not repeat itself, and leaves it to a newer release", async () => {
    expect((await run({ latest: TAG, open: ["v0.3.1 is not live"] })).made).toHaveLength(0);
    const newer = await run({ latest: "v0.3.2", open: [] });
    expect(newer.made).toHaveLength(0);
    expect(newer.said).toContain("v0.3.2 is newer");
  });

  it("tells rather once too often when GitHub does not answer its questions", async () => {
    expect((await run({})).made).toHaveLength(1);
  });
});
