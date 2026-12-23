import { describe, expect, it } from "vitest";
import { lastVersion, nextVersion, releaseNotes } from "./notes";

describe("the next version", () => {
  it("counts up from the highest, by number and not by letter", () => {
    expect(lastVersion(["v0.9.0", "v0.10.2", "v0.10.0", "nightly", "v1.0.0"])).toBe("v0.10.2");
    expect(nextVersion("v0.10.9")).toBe("v0.10.10");
    expect(nextVersion("v0.10.9", true)).toBe("v0.11.0");
    expect(nextVersion(lastVersion([]))).toBe("v0.1.0");
    // As typed by hand on GitHub.
    expect(lastVersion(["0.1.0"])).toBe("0.1.0");
    expect(nextVersion("0.1.0")).toBe("v0.1.1");
  });
});

describe("release notes", () => {
  it("say in plain words what is new, changed and fixed", () => {
    const notes = releaseNotes([
      "feat(game): a little light leads the party (#65)\n\nLong text.",
      "fix: the solo shortcut waits",
      "balance(sim): pack damage for 5 players",
      "docs: the shrines",
      "fix(playtest): bots look before leaving",
    ]);
    expect(notes).toBe(
      "## New\n\n- A little light leads the party\n\n" +
        "## Changed\n\n- Pack damage for 5 players\n\n" +
        "## Fixed\n\n- The solo shortcut waits\n\nAlso work behind the scenes.\n",
    );
  });

  it("name nothing about security, and take a commit's own words for it", () => {
    const notes = releaseNotes([
      "fix(account): close a security hole\n\nDetails.",
      "fix(game): one thing\n\nThe security of tokens.",
      "feat(account): codes in two lengths\n\nRelease-Note: Signing in is more reliable.",
      "feat(game): not yet to be told\n\nRelease-Note: none",
    ]);
    expect(notes).toBe(
      "## New\n\n- Signing in is more reliable.\n\nAlso work behind the scenes.\n",
    );
  });

  it("do not list the whole history for the first release", () => {
    expect(releaseNotes(["feat: x"], true)).toBe("The first numbered release.\n");
  });
});
