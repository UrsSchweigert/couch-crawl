import { describe, expect, it } from "vitest";
import { decodeInvitations, inviteAddress, inviteName, parseInvitees } from "../src";

describe("names in invitations", () => {
  it("takes names of people", () => {
    for (const name of ["Anna Berg", "Zoë O’Neill", "Dr. Li-Wei Çelik", "山田太郎", "J. R."]) {
      expect(inviteName(name)).toBe(name);
    }
    expect(inviteName("  Anna   Berg ")).toBe("Anna Berg");
  });

  it("takes no markup, line breaks, addresses or hidden characters", () => {
    const bad = [
      "",
      " ",
      "<b>Anna</b>",
      "Anna\r\nBcc: x@example.com",
      "Anna\nBerg",
      "Anna\tBerg",
      "win.example.com",
      "https://example.com",
      "a@example.com",
      "Anna\u202eBerg",
      "Anna\u0000",
      "Anna, Berg",
      '"Anna"',
      "&amp;",
      "x".repeat(41),
      undefined,
      7,
    ];
    for (const name of bad) expect(inviteName(name), String(name)).toBeUndefined();
  });
});

describe("addresses in invitations", () => {
  it("takes plain addresses", () => {
    const good = ["anna@example.com", "a.b+c@mail.example.co.uk", "o'neill@example.com"];
    for (const address of good) expect(inviteAddress(address)).toBe(address);
  });

  it("takes nothing else", () => {
    const bad = [
      "",
      "anna",
      "@example.com",
      "anna@",
      "anna@localhost",
      "anna@example.com ",
      "anna@example.com\n",
      "anna@example.com\r\nBcc: b@example.com",
      "a@example.com,b@example.com",
      "a@example.com;b@example.com",
      "Anna <anna@example.com>",
      '"a b"@example.com',
      "a@b@example.com",
      "a%b@example.com",
      ".a@example.com",
      "a..b@example.com",
      "a@-example.com",
      "a@example..com",
      "a@[127.0.0.1]",
      "a@127.0.0.1",
      "ä@example.com",
      `${"a".repeat(65)}@example.com`,
      `a@${"b".repeat(60)}.${"c.".repeat(100)}com`,
      null,
    ];
    for (const address of bad) expect(inviteAddress(address), String(address)).toBeUndefined();
  });
});

describe("a request for invitations", () => {
  const player = (i: number) => ({ name: "Anna", address: `p${i}@example.com` });
  const players = (count: number) => Array.from({ length: count }, (_, i) => player(i));

  it("is taken whole or not at all", () => {
    expect(decodeInvitations({ from: "Urs", players: players(10), more: 1 })).toEqual({
      from: "Urs",
      players: players(10),
    });
    const bad = [
      null,
      [],
      { from: "Urs" },
      { from: "", players: players(1) },
      { from: "Urs", players: [] },
      { from: "Urs", players: players(11) },
      { from: "Urs", players: [player(1), null] },
      { from: "Urs", players: [player(1), { name: "<i>", address: "b@example.com" }] },
      { from: "Urs", players: [player(1), { name: "Ben", address: "P1@example.com" }] },
    ];
    for (const value of bad) expect(decodeInvitations(value)).toBeUndefined();
  });
});

describe("the lead's lines", () => {
  it("reads the usual ways to write them", () => {
    const text = [
      "Anna Berg, anna@example.com",
      "",
      "Ben <ben@example.com>;",
      "Cleo\tcleo@example.com",
      "Dan;dan@example.com",
      "Eva eva@example.com",
    ].join("\r\n");
    const { players, problems } = parseInvitees(text);
    expect(problems).toEqual([]);
    expect(players.map((p) => p.name)).toEqual(["Anna Berg", "Ben", "Cleo", "Dan", "Eva"]);
    expect(players[1]!.address).toBe("ben@example.com");
  });

  it("says which line is wrong", () => {
    const { problems } = parseInvitees(
      "Anna, anna@example\nanna@example.com\nAnna, a@example.com\nBen, A@example.com",
    );
    expect(problems.map((p) => p.slice(0, 7))).toEqual(["Line 1:", "Line 2:", "Line 4:"]);
    const many = Array.from({ length: 11 }, (_, i) => `Anna, p${i}@example.com`).join("\n");
    expect(parseInvitees(many).problems).toEqual(["At most 10 at a time."]);
  });
});
