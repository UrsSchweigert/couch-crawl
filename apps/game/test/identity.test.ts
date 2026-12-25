import { describe, expect, it } from "vitest";
import { chooseIdentity, identityFor } from "../src/identity";

const locks = (held: string[]) => async (token: string) => !held.includes(token);
const noLocks = async () => undefined;

describe("rejoin identity", () => {
  it("takes over after a reload or a reopened link", async () => {
    expect(await chooseIdentity("a", "a", locks([]))).toEqual({ token: "a", takeover: true });
    expect(await chooseIdentity(undefined, "a", locks([]))).toEqual({
      token: "a",
      takeover: true,
    });
  });

  it("joins as a new player beside an open tab, also when that tab was duplicated", async () => {
    const fresh = { token: undefined, takeover: false };
    expect(await chooseIdentity(undefined, "a", locks(["a"]))).toEqual(fresh);
    expect(await chooseIdentity("a", "a", locks(["a"]))).toEqual(fresh);
    expect(await chooseIdentity(undefined, undefined, locks([]))).toEqual(fresh);
  });

  it("trusts only the tab's own storage for a takeover without locks", async () => {
    expect(await chooseIdentity("a", "b", noLocks)).toEqual({ token: "a", takeover: true });
    expect(await chooseIdentity(undefined, "b", noLocks)).toEqual({
      token: "b",
      takeover: false,
    });
  });
});

describe("the identity for a link", () => {
  const nothing = { seat: undefined, own: undefined, stored: undefined, removed: undefined };
  const ask = (known: Partial<typeof nothing> | Record<string, string>) =>
    identityFor({ ...nothing, ...known }, locks([]));

  it("is the seat of a personal one, whatever this browser joined as before", async () => {
    const seat = { token: "seat", takeover: true };
    expect(await ask({ seat: "seat" })).toEqual(seat);
    expect(await ask({ seat: "seat", own: "other", stored: "other" })).toEqual(seat);
  });

  it("stays that of somebody removed here, by either link", async () => {
    const removed = { token: "gone", takeover: false };
    expect(await ask({ removed: "gone" })).toEqual(removed);
    expect(await ask({ removed: "gone", stored: "other" })).toEqual(removed);
    expect(await ask({ removed: "gone", seat: "seat" })).toEqual(removed);
    expect(await ask({ removed: "seat", seat: "seat", own: "seat" })).toMatchObject({
      token: "seat",
    });
  });

  it("is kept by a tab that is in as somebody else than the one removed", async () => {
    expect(await ask({ removed: "gone", own: "mine" })).toMatchObject({ token: "mine" });
    expect(await ask({ removed: "gone", seat: "seat", own: "seat" })).toMatchObject({
      token: "seat",
    });
  });

  it("is chosen as ever for the shared one", async () => {
    expect(await ask({ stored: "a" })).toEqual({ token: "a", takeover: true });
  });
});
