import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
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
  const after = (publish: string, why = "", result = "failure") =>
    told({ check: passed, deploy: { result, outputs: { publish, why } } });

  it("passes on why it was held, with the run and the way to start it again", () => {
    const { title, body } = told(held);
    expect(title).toBe("v0.3.1 is not live");
    expect(body).toContain(BUSY);
    expect(body).toContain(RUN);
    expect(body).toContain("Run workflow");
    expect(body).toContain("Close this issue once a release is live.");
    // Held at the second question, after the preparations.
    expect(after("skipped", BUSY)).toEqual({ title, body });
  });

  it("tells a failed CI from a session, and that it may only have to run again", () => {
    const { title, body } = told({
      check: { result: "failure", outputs: { ci: "failure" } },
      deploy: { result: "skipped", outputs: {} },
    });
    expect(title).toBe("v0.3.1 is not live");
    expect(body).toContain("CI has not succeeded");
    expect(body).toContain("with the same tag");
  });

  it("does not say that a release is not live when it is", () => {
    const unfit = after("success", "The game server does not answer any more.");
    expect(unfit.title).toBe("v0.3.1 is live, but needs a look");
    expect(unfit.body).toContain("does not answer any more");
    expect(unfit.body).toContain("once the game opens and the run is green");
    expect(unfit.body).not.toContain("once a release is live");
    // The comparison after the upload reached the time limit.
    expect(after("success", "", "cancelled").title).toBe(unfit.title);
  });

  it("says that nothing was uploaded only where that is certain", () => {
    for (const needs of [
      { check: { result: "cancelled", outputs: {} }, deploy: { result: "skipped", outputs: {} } },
      { check: passed, deploy: { result: "failure", outputs: { publish: "skipped" } } },
    ]) {
      expect(told(needs).title).toBe("v0.3.1 is not live");
      expect(told(needs).body).toContain("before anything was uploaded");
    }
    const unsure = [after("failure"), after("cancelled", "", "cancelled"), after(""), told({})];
    for (const { title, body } of unsure) {
      expect(title).toBe("v0.3.1 may be live only in part");
      expect(body).not.toContain("before anything");
      // The whole way back.
      expect(body).toContain('tick "during_session"');
      expect(body).toContain("able to read the data");
    }
  });
});

describe("the workflow", () => {
  const workflow = readFileSync(
    fileURLToPath(new URL("../../.github/workflows/deploy-aws.yml", import.meta.url)),
    "utf8",
  );
  const job = (name: string): string =>
    new RegExp(`^  ${name}:\\n((?:    .*\\n|\\n|  #.*\\n)*)`, "m").exec(workflow)?.[1] ?? "";
  /** The job's outputs, each with what it is taken from. */
  const outputs = (name: string): Record<string, string> => {
    const block = /^ {4}outputs:\n((?: {6}.*\n)*)/m.exec(job(name))?.[1] ?? "";
    return Object.fromEntries(
      [...block.matchAll(/^ {6}(\w+): (.*)$/gm)].map(([, key, from]) => [key, from]),
    );
  };
  /** The step with this id. */
  const step = (name: string, id: string): string =>
    job(name)
      .split(/^ {6}- /m)
      .find((text) => new RegExp(`^ {8}id: ${id}$`, "m").test(text)) ?? "";

  it("hands on all that is read here", () => {
    const read = { check: new Set<string>(), deploy: new Set<string>() };
    const spy = (name: "check" | "deploy", values: Record<string, string>) =>
      new Proxy(values, {
        get: (target, key) => {
          read[name].add(String(key));
          return target[String(key)];
        },
      });
    for (const publish of ["success", "skipped", "failure"]) {
      const needs = {
        check: { result: "failure", outputs: spy("check", {}) },
        deploy: { result: "failure", outputs: spy("deploy", { publish }) },
      };
      note({ tag: TAG, run: RUN, needs });
    }
    expect([...read.check].sort()).toEqual(["ci", "why"]);
    expect([...read.deploy].sort()).toEqual(["publish", "why"]);
    expect(Object.keys(outputs("check"))).toEqual(expect.arrayContaining([...read.check]));
    expect(Object.keys(outputs("deploy"))).toEqual(expect.arrayContaining([...read.deploy]));
  });

  it("takes it from the steps that know it", () => {
    expect(outputs("check").ci).toBe("${{ steps.ci.outcome }}");
    expect(outputs("check").why).toBe("${{ steps.session.outputs.why }}");
    expect(outputs("deploy").publish).toBe("${{ steps.publish.outcome }}");
    expect(outputs("deploy").why).toBe("${{ steps.again.outputs.why || steps.fits.outputs.why }}");
    expect(step("check", "ci")).toContain("ci-gate.mjs");
    expect(step("check", "session")).toContain("release.mjs wait");
    expect(step("deploy", "again")).toContain("release.mjs again");
    expect(step("deploy", "publish")).toContain("publish.sh");
    expect(step("deploy", "fits")).toContain("release.mjs fits");
  });

  it("gives the last job all that stopped.mjs asks for, also after a time limit", () => {
    const tellJob = job("tell");
    for (const name of ["GH_TOKEN", "TAG", "REPOSITORY", "RUN_URL", "NEEDS"]) {
      expect(tellJob).toMatch(new RegExp(`^ {10}${name}: `, "m"));
    }
    expect(tellJob).toContain("needs: [check, deploy]");
    expect(tellJob).toContain("!cancelled()");
    expect(tellJob).toContain("contains(needs.*.result, 'failure')");
    expect(tellJob).toContain("contains(needs.*.result, 'cancelled')");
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
