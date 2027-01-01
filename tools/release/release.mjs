/**
 * Makes the next GitHub release from `origin/main`. Publishing it deploys it to AWS
 * (.github/workflows/release.yml), so run it after `scripts/ship.sh`.
 *
 *   npm run release -- --dry-run        the version and the notes, and nothing else
 *   npm run release                     v0.MINOR.PATCH with the next PATCH
 *   npm run release -- --minor          the next MINOR
 *   npm run release -- --notes <file>   these notes instead of the generated ones
 *
 * It must be made with a person's or the session's GitHub login: what a workflow's own token
 * publishes starts no other workflow.
 */
import { execFileSync } from "node:child_process";
import console from "node:console";
import { readFileSync } from "node:fs";
import process from "node:process";
import { parseArgs } from "node:util";
import { ciRuns, verdict } from "../../infra/aws/ci-gate.mjs";
import { lastVersion, nextVersion, releaseNotes } from "./notes";

const run = (command, ...args) => execFileSync(command, args, { encoding: "utf8" }).trim();
const refuse = (why) => {
  console.error(`No release: ${why}`);
  process.exit(1);
};

const { values: options } = parseArgs({
  options: {
    "dry-run": { type: "boolean", default: false },
    minor: { type: "boolean", default: false },
    notes: { type: "string" },
  },
});

const repository = /github\.com[/:]([^/]+\/[^/]+?)(?:\.git)?$/.exec(
  run("git", "remote", "get-url", "origin"),
)?.[1];
if (!repository) refuse("origin is not a GitHub repository.");
run("git", "fetch", "-q", "--tags", "origin", "main");
const commit = run("git", "rev-parse", "origin/main");
const unshipped = Number(run("git", "rev-list", "--count", "origin/main..HEAD"));
if (unshipped) console.log(`Not in it: ${unshipped} local commits. scripts/ship.sh ships them.`);

const releases = JSON.parse(run("gh", "api", `repos/${repository}/releases?per_page=100`));
const last = lastVersion(releases.filter((r) => !r.draft).map((r) => r.tag_name));
// Also past a tag whose release is gone: GitHub would give the new release the old tag's commit.
const taken = lastVersion(
  run("git", "ls-remote", "--tags", "--refs", "origin")
    .split("\n")
    .map((line) => line.split("refs/tags/")[1] ?? ""),
);
if (last && run("git", "rev-parse", `refs/tags/${last}^{commit}`) === commit) {
  refuse(`${last} is what is on main.`);
}
const version = nextVersion(taken ?? last, options.minor);
const messages = last
  ? run("git", "log", "--no-merges", "--format=%B%x00", `refs/tags/${last}..${commit}`)
      .split("\0")
      .map((message) => message.trim())
      .filter(Boolean)
  : [];
const body = options.notes ? readFileSync(options.notes, "utf8") : releaseNotes(messages, !last);
const ci = verdict(await ciRuns(repository, commit));

console.log(`${version} from ${commit.slice(0, 7)}, CI: ${ci}\n\n${body}`);
if (ci === "failed") refuse("CI has not succeeded for this commit, so it would not be deployed.");
if (options["dry-run"]) process.exit(0);

const made = JSON.parse(
  execFileSync("gh", ["api", `repos/${repository}/releases`, "--input", "-"], {
    encoding: "utf8",
    input: JSON.stringify({ tag_name: version, target_commitish: commit, name: version, body }),
  }),
);
console.log(`Published ${made.html_url}`);
console.log(
  'It goes live once CI has succeeded and no session is running or due within two hours: see the runs of "Deploy to AWS" on GitHub. If it does not go live, an issue says why.',
);
