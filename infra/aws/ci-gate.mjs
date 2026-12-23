/**
 * Lets a commit through once its CI on `main` has succeeded: waits while CI runs, and refuses if it
 * failed, was cancelled or never ran. For the "Deploy to AWS" workflow and `npm run release`.
 *
 *   GITHUB_REPOSITORY=<owner>/<name> node infra/aws/ci-gate.mjs <commit>
 *
 * Asks GitHub through `gh`, which takes its sign-in from GH_TOKEN or `gh auth login`.
 */
import { execFile } from "node:child_process";
import console from "node:console";
import process from "node:process";
import { setTimeout } from "node:timers";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";

const ASK_AGAIN_MS = 20_000;
/** CI starts within seconds of a push. */
const NO_RUN_MS = 5 * 60_000;
/** CI itself ends after 30 minutes at the latest, but may have to queue. */
const WAIT_MS = 60 * 60_000;

/**
 * `runs`: the CI runs of the commit as GitHub lists them, newest first.
 * @param {{ status: string, conclusion: string | null, html_url?: string }[]} runs
 * @returns {"passed" | "running" | "none" | "failed"}
 */
export function verdict(runs) {
  const newest = runs[0];
  if (!newest) return "none";
  if (newest.status !== "completed") return "running";
  return newest.conclusion === "success" ? "passed" : "failed";
}

/**
 * Resolves once CI has succeeded, and rejects with what to do otherwise.
 * @param {{ runs: () => Promise<{ status: string, conclusion: string | null, html_url?: string }[]>,
 *   sleep: (ms: number) => Promise<unknown>, now: () => number, say: (line: string) => void }} options
 */
export async function waitForCi({ runs, sleep, now, say }) {
  const begun = now();
  let told = "";
  for (;;) {
    let found;
    try {
      found = await runs();
    } catch {
      // GitHub did not answer: that says nothing about the commit.
      found = undefined;
    }
    const state = found ? verdict(found) : "unknown";
    const url = found?.[0]?.html_url ?? "";
    if (state === "passed") return say(`CI has succeeded. ${url}`.trim());
    if (state === "failed") {
      throw new Error(`CI ended with "${found?.[0]?.conclusion}" for this commit. ${url}`.trim());
    }
    const waited = now() - begun;
    if (state === "none" && waited >= NO_RUN_MS) throw new Error("CI never ran for this commit.");
    if (waited >= WAIT_MS) throw new Error("CI did not finish within an hour.");
    if (state !== told) say(state === "running" ? `CI is running. ${url}` : "Waiting for CI.");
    told = state;
    await sleep(ASK_AGAIN_MS);
  }
}

/** The CI runs of pushes to `main`: a pull request may be tested merged with something else. */
export async function ciRuns(repository, commit) {
  const query = `head_sha=${commit}&event=push&branch=main&per_page=5`;
  const { stdout } = await promisify(execFile)("gh", [
    "api",
    `repos/${repository}/actions/workflows/ci.yml/runs?${query}`,
  ]);
  return JSON.parse(stdout).workflow_runs;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [commit = ""] = process.argv.slice(2);
  const repository = process.env.GITHUB_REPOSITORY;
  if (!repository || !/^[0-9a-f]{40}$/.test(commit)) {
    console.error("usage: GITHUB_REPOSITORY=<owner>/<name> ci-gate.mjs <full commit id>");
    process.exit(2);
  }
  await waitForCi({
    runs: () => ciRuns(repository, commit),
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    now: () => Date.now(),
    say: console.log,
  }).catch((error) => {
    console.error(`${error.message} Nothing is deployed.`);
    process.exit(1);
  });
}
