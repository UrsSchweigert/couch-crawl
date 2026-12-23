/** The number and the notes of the next release, from the commits since the last one. */

const VERSION = /^v?0\.(\d+)\.(\d+)$/;

/** The highest `v0.MINOR.PATCH` among the tags, or undefined. A tag typed without the `v` counts. */
export function lastVersion(tags: string[]): string | undefined {
  const known = tags.flatMap((tag) => {
    const [, minor, patch] = VERSION.exec(tag) ?? [];
    return minor === undefined ? [] : [{ tag, minor: Number(minor), patch: Number(patch) }];
  });
  known.sort((a, b) => b.minor - a.minor || b.patch - a.patch);
  return known[0]?.tag;
}

/** After `last`, or the first one. `minor`: for a step the players notice as a new version. */
export function nextVersion(last: string | undefined, minor = false): string {
  if (!last) return "v0.1.0";
  const [, a, b] = VERSION.exec(last) ?? [];
  return minor ? `v0.${Number(a) + 1}.0` : `v0.${a}.${Number(b) + 1}`;
}

const SECTIONS: Record<string, string> = {
  feat: "New",
  fix: "Fixed",
  balance: "Changed",
  style: "Changed",
};
/** Nothing of these is to be seen in the game or on the site. */
const INTERNAL = new Set(["ops", "ci", "tools", "infra", "playtest", "release", "test"]);
/** The repository is public: that something was open is not announced. */
const QUIET = /secur|vulnerab|exploit|\bCVE\b/i;

/**
 * One commit's line, or undefined for work that nobody sees. A trailer `Release-Note: <words>`
 * takes the place of the subject; `Release-Note: none` leaves the commit out.
 */
function lineOf(message: string): { section: string; text: string } | undefined {
  const [subject = ""] = message.split("\n");
  const parts = /^(\w+)(?:\(([^)]*)\))?!?: (.+)$/.exec(subject);
  if (!parts) return undefined;
  const [, type = "", scope = "", said = ""] = parts;
  const section = SECTIONS[type];
  const given = /^Release-Note: *(.+)$/im.exec(message)?.[1]?.trim();
  if (given) {
    return given.toLowerCase() === "none"
      ? undefined
      : { section: section ?? "Changed", text: given };
  }
  if (!section || INTERNAL.has(scope) || QUIET.test(message)) return undefined;
  const plain = said.replace(/\s*\((?:#\d+(?:, )?)+\)/g, "").trim();
  return { section, text: plain.charAt(0).toUpperCase() + plain.slice(1) };
}

/** `messages`: whole commit messages, newest first. */
export function releaseNotes(messages: string[], first = false): string {
  if (first) return "The first numbered release.\n";
  const lines = messages.map(lineOf);
  const shown = lines.filter((line) => line !== undefined);
  const blocks = ["New", "Changed", "Fixed"].flatMap((section) => {
    const texts = [...new Set(shown.filter((l) => l.section === section).map((l) => l.text))];
    return texts.length ? [`## ${section}\n\n${texts.map((text) => `- ${text}`).join("\n")}`] : [];
  });
  if (shown.length < lines.length) blocks.push("Also work behind the scenes.");
  return `${blocks.join("\n\n")}\n`;
}
