/**
 * Tells the owner that a release did not go live (#130), as an issue with the label `needs-human`.
 * For the "Deploy to AWS" workflow: GitHub starts it itself for a release (release.yml), and mails
 * nobody when such a run fails.
 *
 *   TAG=v0.3.1 REPOSITORY=<owner>/<name> RUN_URL=<link> NEEDS='{"check": ..., "deploy": ...}' \
 *     node infra/aws/stopped.mjs
 *
 * NEEDS is what GitHub knows of the two jobs before. Asks GitHub through `gh`, with GH_TOKEN. The
 * issue is public, like the run: it holds no more than what release.mjs says.
 */
import { execFile } from "node:child_process";
import console from "node:console";
import process from "node:process";
import { pathToFileURL } from "node:url";
import { GO_BACK } from "./release.mjs";

/**
 * `outputs.ci`, `outputs.publish`: how those steps ended: "success", "failure", "cancelled" (also at
 * the time limit) or "skipped". `outputs.why`: what release.mjs said when it stopped the run.
 * @typedef {{ result?: string, outputs?: Record<string, string> }} Job
 * @typedef {{ tag: string, run: string, needs: { check?: Job, deploy?: Job } }} Stop
 * @typedef {(path: string, body?: object) => Promise<any>} Github
 */

/** @param {Stop} stop */
export function note({ tag, run, needs }) {
  const { check, deploy } = needs;
  const why = deploy?.outputs?.why || check?.outputs?.why;
  const publish = deploy?.outputs?.publish;
  let title = `${tag} may be live only in part`;
  let text = `The deploy stopped while it built or uploaded the release, or does not say how far it came. Run the workflow again with this tag. ${GO_BACK}`;
  let close = "once the game opens and the run is green";
  if (publish === "success") {
    title = `${tag} is live, but needs a look`;
    text = why || "The release was uploaded, but the run stopped after that. The run says why.";
  } else if (publish === "skipped" || deploy?.result === "skipped") {
    title = `${tag} is not live`;
    text = why || "The deploy stopped before anything was uploaded. The run says why.";
    close = "once a release is live";
    if (check?.outputs?.ci === "failure") {
      text =
        "CI has not succeeded for this release, so nothing of it is deployed. If CI failed by chance, was cancelled or did not finish, run it again for this commit (the run below links to it) and then this workflow with the same tag. Otherwise repair what failed and publish the next release.";
    }
  }
  const body = [
    text,
    `The run: ${run}`,
    `To run it again: Actions, "Deploy to AWS", "Run workflow", and the tag. What each message means is in \`infra/aws/README.md\`, "Deploy and render from GitHub". Close this issue ${close}.`,
  ].join("\n\n");
  return { title, body };
}

/**
 * Opens the issue, unless it is open already or a newer release is on its way, whose own run tells.
 * @param {Stop & { repository: string, github: Github, say: (line: string) => void }} options
 */
export async function tell({ repository, github, say, ...stop }) {
  // Without an answer it tells: better once too often.
  const latest = await github(`repos/${repository}/releases/latest`).catch(() => undefined);
  if (latest && latest.tag_name !== stop.tag) {
    return say(`Nobody is told: ${latest.tag_name} is newer than ${stop.tag}.`);
  }
  const { title, body } = note(stop);
  const open = await github(
    `repos/${repository}/issues?state=open&labels=needs-human&per_page=100`,
  ).catch(() => []);
  if (open.some((/** @type {{ title: string }} */ issue) => issue.title === title)) {
    return say(`There is an open issue "${title}" already.`);
  }
  const made = await github(`repos/${repository}/issues`, {
    ...{ title, body, labels: ["needs-human"] },
    // So that GitHub mails them, whatever they watch.
    assignees: [repository.split("/")[0]],
  });
  say(`Told the owner: ${made.html_url}`);
}

/** @type {Github} */
const gh = (path, body) =>
  new Promise((resolve, reject) => {
    const child = execFile(
      "gh",
      ["api", path, ...(body ? ["--input", "-"] : [])],
      (error, stdout) => {
        if (error) reject(error);
        else resolve(JSON.parse(stdout));
      },
    );
    child.stdin?.end(body ? JSON.stringify(body) : "");
  });

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { TAG, REPOSITORY, RUN_URL, NEEDS } = process.env;
  if (!TAG || !REPOSITORY || !RUN_URL || !NEEDS) {
    console.error("usage: TAG= REPOSITORY= RUN_URL= NEEDS= stopped.mjs");
    process.exit(2);
  }
  await tell({
    ...{ tag: TAG, run: RUN_URL, needs: JSON.parse(NEEDS), repository: REPOSITORY },
    ...{ github: gh, say: console.log },
  });
}
